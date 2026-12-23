import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { api } from '@/services/api';
import { useAuthStore, type PartnerGeoPoint } from '@/store/useAuthStore';

export interface GeolocationSyncState {
  coords: PartnerGeoPoint | null;
  gpsStatus: 'checking' | 'tracking' | 'denied' | 'unsupported';
  isGpsReady: boolean;
  lastSyncedAt: string | null;
  permissionError: string | null;
  pingNow: () => Promise<PartnerGeoPoint | null>;
}

const GPS_CACHE_MAX_AGE_MS = 15 * 60 * 1000;

export function isFreshGeoPoint(point?: PartnerGeoPoint | null): point is PartnerGeoPoint {
  if (!point || typeof point.lat !== 'number' || typeof point.lng !== 'number') {
    return false;
  }
  if (!point.updatedAt) return true;
  const parsed = Date.parse(point.updatedAt);
  if (Number.isNaN(parsed)) return true;
  return Date.now() - parsed <= GPS_CACHE_MAX_AGE_MS;
}

export function useGeolocationSync(activeAssignmentId?: string | null): GeolocationSyncState {
  const { role, partner, updatePartner } = useAuthStore();
  const initialCoords = isFreshGeoPoint(partner?.currentLocation) ? partner!.currentLocation : null;
  const [coords, setCoords] = useState<PartnerGeoPoint | null>(initialCoords);
  const [gpsStatus, setGpsStatus] = useState<GeolocationSyncState['gpsStatus']>(
    initialCoords ? 'tracking' : 'checking',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialCoords?.updatedAt || null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const coordsRef = useRef<PartnerGeoPoint | null>(initialCoords);
  const lastSentRef = useRef<number>(0);

  coordsRef.current = coords;
  const isNative = (() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  const isAuthenticatedPartner = role === 'partner' && Boolean(partner?.partnerId);
  const isAccountActive = Boolean(partner && partner.status === 'active' && partner.isActive);

  const syncLocationToBackend = useCallback(
    async (lat: number, lng: number, force = false) => {
      const point: PartnerGeoPoint = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        updatedAt: new Date().toISOString(),
      };
      coordsRef.current = point;
      setCoords(point);
      setGpsStatus('tracking');
      setPermissionError(null);
      updatePartner({ currentLocation: point });

      const now = Date.now();
      const minIntervalMs = activeAssignmentId ? 5_000 : 15_000;
      if (!force && now - lastSentRef.current < minIntervalMs) {
        return point;
      }
      lastSentRef.current = now;

      if (isAccountActive) {
        try {
          await api.post('/delivery/me/location', { lat: point.lat, lng: point.lng });
          if (activeAssignmentId) {
            await api
              .post(`/carrier/partner/assignments/${activeAssignmentId}/location`, {
                lat: point.lat,
                lng: point.lng,
              })
              .catch(() => undefined);
          }
          setLastSyncedAt(point.updatedAt || new Date().toISOString());
        } catch {
          // Non-blocking telemetry
        }
      }
      return point;
    },
    [activeAssignmentId, isAccountActive, updatePartner],
  );

  const pingNow = useCallback(async (): Promise<PartnerGeoPoint | null> => {
    if (!isFreshGeoPoint(coordsRef.current)) {
      setGpsStatus('checking');
    }

    if (isNative) {
      try {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          const reqPerm = await Geolocation.requestPermissions();
          if (reqPerm.location !== 'granted' && reqPerm.coarseLocation !== 'granted') {
            coordsRef.current = null;
            setCoords(null);
            setGpsStatus('denied');
            setPermissionError('Location permission denied. Enable GPS in Android settings.');
            return null;
          }
        }
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          maximumAge: 5_000,
          timeout: 10_000,
        });
        return await syncLocationToBackend(pos.coords.latitude, pos.coords.longitude, true);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch GPS location.';
        if (/denied|permission/i.test(msg) || !isFreshGeoPoint(coordsRef.current)) {
          setGpsStatus('denied');
          setPermissionError(msg);
          return null;
        }
        return coordsRef.current;
      }
    }

    if (!navigator.geolocation) {
      setGpsStatus('unsupported');
      setPermissionError('Geolocation is not supported on this browser.');
      return null;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const point = await syncLocationToBackend(
            position.coords.latitude,
            position.coords.longitude,
            true,
          );
          resolve(point);
        },
        (err) => {
          const isPermDenied = err.code === err.PERMISSION_DENIED;
          if (!isPermDenied && isFreshGeoPoint(coordsRef.current)) {
            setGpsStatus('tracking');
            resolve(coordsRef.current);
            return;
          }
          setGpsStatus('denied');
          setCoords(null);
          setPermissionError(
            isPermDenied
              ? 'Location permission blocked. Allow GPS in browser settings.'
              : err.message || 'GPS signal unavailable. Enable location services.',
          );
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5_000 },
      );
    });
  }, [isNative, syncLocationToBackend]);

  useEffect(() => {
    if (!isAuthenticatedPartner) return;

    let cancelled = false;
    let nativeWatchId: string | null = null;
    let webWatchId: number | null = null;

    const startWatch = async () => {
      if (isNative) {
        try {
          const perm = await Geolocation.checkPermissions();
          if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
            return;
          }
          Geolocation.getCurrentPosition({
            enableHighAccuracy: false,
            maximumAge: 60_000,
            timeout: 4_000,
          })
            .then((quickPos) => {
              if (!cancelled && quickPos?.coords) {
                void syncLocationToBackend(quickPos.coords.latitude, quickPos.coords.longitude);
              }
            })
            .catch(() => undefined);

          nativeWatchId = await Geolocation.watchPosition(
            { enableHighAccuracy: true, timeout: 15_000 },
            (position, err) => {
              if (cancelled) return;
              if (err || !position) {
                const msg = err?.message || 'GPS signal lost.';
                const isFatal = /denied|disabled|off/i.test(msg);
                if (!isFatal && isFreshGeoPoint(coordsRef.current)) return;
                setGpsStatus('denied');
                setPermissionError(msg);
                return;
              }
              void syncLocationToBackend(position.coords.latitude, position.coords.longitude);
            },
          );
        } catch (err: unknown) {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : 'GPS unavailable.';
            if (isFreshGeoPoint(coordsRef.current) && !/denied|permission/i.test(msg)) return;
            setGpsStatus('denied');
            setPermissionError(msg);
          }
        }
        return;
      }

      if (!navigator.geolocation) {
        if (!cancelled) {
          setGpsStatus('unsupported');
          setPermissionError('Geolocation is not supported.');
        }
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!cancelled) void syncLocationToBackend(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
          if (!cancelled) {
            const isPermDenied = err.code === err.PERMISSION_DENIED;
            if (!isPermDenied && isFreshGeoPoint(coordsRef.current)) {
              setGpsStatus('tracking');
              return;
            }
            setGpsStatus('denied');
            setCoords(null);
            setPermissionError(
              isPermDenied
                ? 'Location permission blocked.'
                : 'GPS is off or unavailable. Turn on location services.',
            );
          }
        },
        { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 },
      );

      webWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!cancelled) void syncLocationToBackend(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
          if (!cancelled) {
            const isPermDenied = err.code === err.PERMISSION_DENIED;
            if (!isPermDenied && isFreshGeoPoint(coordsRef.current)) return;
            setGpsStatus('denied');
            setCoords(null);
            setPermissionError(isPermDenied ? 'Location permission blocked.' : err.message || 'GPS signal lost.');
          }
        },
        { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
      );
    };

    void startWatch();

    return () => {
      cancelled = true;
      if (nativeWatchId !== null) {
        Geolocation.clearWatch({ id: nativeWatchId }).catch(() => undefined);
      }
      if (webWatchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(webWatchId);
      }
    };
  }, [isAuthenticatedPartner, isNative, syncLocationToBackend]);

  return {
    coords,
    gpsStatus,
    isGpsReady: gpsStatus === 'tracking' && isFreshGeoPoint(coords),
    lastSyncedAt,
    permissionError,
    pingNow,
  };
}
