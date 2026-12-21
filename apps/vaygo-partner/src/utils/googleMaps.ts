import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';

export function buildGoogleMapsNavigateUrl(params: {
  lat?: number;
  lng?: number;
  address?: string;
}): string {
  if (
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${params.lat},${params.lng}&travelmode=driving`;
  }
  const q = encodeURIComponent(params.address || '');
  return `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving`;
}

export function openGoogleMapsNavigation(params: {
  lat?: number;
  lng?: number;
  address?: string;
}): void {
  const url = buildGoogleMapsNavigateUrl(params);
  if (Capacitor.isNativePlatform()) {
    void Browser.open({ url }).catch(() => window.open(url, '_blank', 'noopener,noreferrer'));
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
