import type { DeliveryStopLocation } from '@ornate/types';

const NEGATIVE_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

interface CacheEntry {
  point: { lat: number; lng: number } | null;
  expiresAt?: number;
}

const geocodeCache = new Map<string, CacheEntry>();

function setGeocodeCache(key: string, entry: CacheEntry): void {
  if (geocodeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey) geocodeCache.delete(oldestKey);
  }
  geocodeCache.set(key, entry);
}

/**
 * Best-effort geocoding for stop addresses when store/shipping coordinates are absent.
 * Bounded by total time budget and backed by positive + short-lived negative cache.
 */
export async function geocodeStopLocation(
  stop: Partial<DeliveryStopLocation>,
  options: { timeoutMs?: number; maxQueries?: number } = {},
): Promise<{ lat: number; lng: number } | null> {
  if (typeof stop.lat === 'number' && typeof stop.lng === 'number') {
    return { lat: stop.lat, lng: stop.lng };
  }

  const totalBudgetMs = Math.max(250, options.timeoutMs ?? 1000);
  const maxQueries = Math.max(1, options.maxQueries ?? 2);
  const now = Date.now();

  const rawQueries = [
    [stop.line1, stop.city, stop.state, stop.pincode, 'India'].filter(Boolean).join(', '),
    [stop.city, stop.pincode, 'India'].filter(Boolean).join(', '),
    [stop.pincode, 'India'].filter(Boolean).join(', '),
  ].filter(Boolean);

  // Deduplicate and prefer city+pincode fallback as 2nd attempt if 3 candidates exist
  const uniqueQueries = Array.from(new Set(rawQueries));
  const queries =
    uniqueQueries.length > maxQueries && maxQueries === 2
      ? [uniqueQueries[0], uniqueQueries[uniqueQueries.length - 1]]
      : uniqueQueries.slice(0, maxQueries);

  const deadline = now + totalBudgetMs;

  for (const query of queries) {
    const cached = geocodeCache.get(query);
    if (cached) {
      if (cached.point) return cached.point;
      if (cached.expiresAt && cached.expiresAt > Date.now()) continue;
      geocodeCache.delete(query);
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 120) break;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.min(remainingMs, 750));
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'E-Shopy-Delivery-Service/1.0' },
        signal: controller.signal,
      });

      if (!resp.ok) {
        setGeocodeCache(query, { point: null, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
        continue;
      }
      const results = (await resp.json()) as Array<{ lat?: string; lon?: string }>;
      const first = results?.[0];
      if (first?.lat && first?.lon) {
        const lat = Number(first.lat);
        const lng = Number(first.lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          const point = { lat, lng };
          setGeocodeCache(query, { point });
          return point;
        }
      }
      setGeocodeCache(query, { point: null, expiresAt: Date.now() + NEGATIVE_CACHE_TTL_MS });
    } catch {
      // Negative-cache transient timeouts briefly to prevent repeated multi-second stalls
      setGeocodeCache(query, { point: null, expiresAt: Date.now() + 60 * 1000 });
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}
