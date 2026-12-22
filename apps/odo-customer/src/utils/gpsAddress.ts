import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { PickedMapAddress } from '@/components/map/MapLibreRouteMap';

export async function fetchCurrentGpsAddress(): Promise<PickedMapAddress> {
  let lat: number | undefined;
  let lng: number | undefined;

  const isNative = (() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  if (isNative) {
    const perm = await Geolocation.checkPermissions().catch(() => null);
    if (perm && perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
      await Geolocation.requestPermissions();
    }
    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 20000,
    });
    lat = pos.coords.latitude;
    lng = pos.coords.longitude;
  } else if (navigator.geolocation) {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 20000,
      });
    });
    lat = pos.coords.latitude;
    lng = pos.coords.longitude;
  }

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    throw new Error('Location services unavailable. Pick your stop on the map instead.');
  }

  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`,
    );
    if (resp.ok) {
      const json = await resp.json();
      const a = json?.address || {};
      const city = a.city || a.town || a.village || a.state_district || '';
      const state = a.state || '';
      const pincode = String(a.postcode || '').replace(/\D/g, '').slice(0, 6) || '560001';
      const roadParts = [a.house_number, a.road, a.suburb || a.neighbourhood].filter(Boolean);
      const line1 =
        roadParts.join(', ') ||
        String(json?.display_name || '').split(',').slice(0, 2).join(', ') ||
        `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
      return {
        lat,
        lng,
        line1,
        city,
        state,
        pincode,
        formattedAddress: json?.display_name || line1,
      };
    }
  } catch {
    // fallback coords only
  }

  return {
    lat,
    lng,
    line1: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    city: '',
    state: '',
    pincode: '560001',
    formattedAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
  };
}
