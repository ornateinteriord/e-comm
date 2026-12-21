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
  window.open(url, '_blank', 'noopener,noreferrer');
}
