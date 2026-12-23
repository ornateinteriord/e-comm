import type { PartnerGeoPoint } from '@/store/useAuthStore';

export const STOP_GEOFENCE_RADIUS_METERS = 300;

export interface StopLocationLike {
  name?: string;
  phone?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
}

export function formatRupeesFromPaise(paise?: number | null): string {
  return `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;
}

export function calculateStopDistanceMeters(
  fromLat?: number | null,
  fromLng?: number | null,
  toLat?: number | null,
  toLng?: number | null,
): number | null {
  if (
    typeof fromLat !== 'number' ||
    typeof fromLng !== 'number' ||
    typeof toLat !== 'number' ||
    typeof toLng !== 'number' ||
    Number.isNaN(fromLat) ||
    Number.isNaN(fromLng) ||
    Number.isNaN(toLat) ||
    Number.isNaN(toLng)
  ) {
    return null;
  }
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(toLat - fromLat);
  const dLng = toRad(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistanceMetersLabel(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function evaluateStopGeofence(params: {
  milestone: 'pickup' | 'customer';
  liveCoords?: PartnerGeoPoint | null;
  pickupLocation?: StopLocationLike | null;
  dropLocation?: StopLocationLike | null;
  maxRadiusMeters?: number;
}): string | null {
  const maxRadius = params.maxRadiusMeters ?? STOP_GEOFENCE_RADIUS_METERS;
  const { liveCoords, pickupLocation, dropLocation } = params;

  if (!liveCoords || typeof liveCoords.lat !== 'number' || typeof liveCoords.lng !== 'number') {
    return params.milestone === 'pickup'
      ? 'Live GPS is off. Turn on location access to verify you are at pickup.'
      : 'Live GPS is off. Turn on location access to verify you reached the drop point.';
  }

  if (params.milestone === 'pickup') {
    const dist = calculateStopDistanceMeters(
      liveCoords.lat,
      liveCoords.lng,
      pickupLocation?.lat,
      pickupLocation?.lng,
    );
    if (dist === null) {
      return 'Pickup GPS coordinates are unavailable. Refresh or wait for coordinates before marking arrived.';
    }
    if (dist > maxRadius) {
      return `Move within ${maxRadius} m of pickup to update status (${formatDistanceMetersLabel(dist)} away).`;
    }
    return null;
  }

  const dropDist = calculateStopDistanceMeters(
    liveCoords.lat,
    liveCoords.lng,
    dropLocation?.lat,
    dropLocation?.lng,
  );
  if (dropDist !== null && dropDist > maxRadius) {
    return `Move within ${maxRadius} m of drop destination to update status (${formatDistanceMetersLabel(dropDist)} away).`;
  }

  if (dropDist === null) {
    const pickupDist = calculateStopDistanceMeters(
      liveCoords.lat,
      liveCoords.lng,
      pickupLocation?.lat,
      pickupLocation?.lng,
    );
    const sameStreet =
      Boolean(pickupLocation?.line1 && dropLocation?.line1) &&
      pickupLocation!.line1!.trim().toLowerCase() === dropLocation!.line1!.trim().toLowerCase();
    if (!sameStreet && pickupDist !== null && pickupDist <= maxRadius) {
      return 'You are still at the pickup location. Travel to the drop destination before marking arrived.';
    }
  }

  return null;
}

export function isAssignmentDropUnlocked(assignment: {
  status?: string;
  isDropLocked?: boolean;
  pickedUpAt?: string;
}): boolean {
  if (assignment.isDropLocked === false) return true;
  if (assignment.isDropLocked === true) return false;
  if (['picked_up', 'in_transit', 'arrived_customer', 'delivered'].includes(assignment.status || '')) {
    return true;
  }
  return Boolean(assignment.pickedUpAt);
}

export function formatStopAddress(stop?: StopLocationLike | null): string {
  if (!stop) return '';
  const street = [stop.line1, stop.line2]
    .map((v) => String(v || '').trim().replace(/,+$/, ''))
    .filter(Boolean)
    .join(', ');
  const region = [stop.city, stop.state].filter(Boolean).join(', ');
  const tail = stop.pincode ? `${region ? `${region} - ` : ''}${stop.pincode}` : region;
  return [street, tail].filter(Boolean).join(', ');
}

export function formatDestinationZone(
  dropLocation?: StopLocationLike | null,
  dropAreaLabel?: string | null,
): string {
  const fromParts = [dropLocation?.city, dropLocation?.pincode]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(', ');
  if (fromParts) return fromParts;
  if (dropAreaLabel) return dropAreaLabel;
  return 'Receiver Delivery Zone';
}
