import { describe, it, expect, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
    watchPosition: vi.fn(),
    clearWatch: vi.fn(),
  },
}));

vi.mock('../api/client', () => ({
  default: { post: vi.fn() },
}));

vi.mock('../store/auth.store', () => ({
  useDeliveryAuthStore: () => ({
    partner: null,
    isAuthenticated: false,
    updatePartnerProfile: vi.fn(),
  }),
}));

import { isFreshGeoPoint } from '../hooks/useGeolocationSync';

describe('Delivery GPS Freshness Cache', () => {
  it('treats recent valid coordinates within 15 minutes as fresh', () => {
    const recentIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    expect(isFreshGeoPoint({ lat: 12.9716, lng: 77.5946, updatedAt: recentIso })).toBe(true);
  });

  it('rejects missing, invalid, or stale (>15 min) coordinates', () => {
    const staleIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    expect(isFreshGeoPoint(null)).toBe(false);
    expect(isFreshGeoPoint(undefined)).toBe(false);
    expect(isFreshGeoPoint({ lat: 12.9716, lng: 77.5946, updatedAt: staleIso })).toBe(false);
  });
});
