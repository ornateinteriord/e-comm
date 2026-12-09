import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DeliveryPartnerProfile } from '@ornate/types';

const memoryStorage = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => memoryStorage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStorage.set(key, String(value));
  },
  removeItem: (key: string) => {
    memoryStorage.delete(key);
  },
  clear: () => {
    memoryStorage.clear();
  },
};

function makePartner(overrides: Partial<DeliveryPartnerProfile> = {}): DeliveryPartnerProfile {
  return {
    id: 'mongo-1',
    partnerId: 'DLV00001',
    name: 'Test Rider',
    email: 'test@delivery.eshopy.biz',
    mobileNumber: '9876543210',
    role: 'delivery_partner',
    vehicleType: 'bike',
    vehicleNumber: 'KA05LX7159',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560061',
    servicePincodes: ['560061'],
    status: 'active',
    isActive: true,
    kycStatus: 'verified',
    availabilityStatus: 'offline',
    rating: 5,
    totalDeliveries: 0,
    totalEarningsPaise: 0,
    cashInHandPaise: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Delivery auth store & cache isolation', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  beforeEach(() => {
    memoryStorage.clear();
  });

  it('clears cached queries and replaces previous session on setAuth and clearAuth', async () => {
    const { queryClient } = await import('../api/queryClient');
    const { useDeliveryAuthStore } = await import('../store/auth.store');

    const rider1 = makePartner({
      id: 'id-1',
      partnerId: 'DLV00001',
      name: 'Test Rider',
      bankDetails: {
        accountHolderName: 'Test Rider',
        accountNumber: '123456789012',
        ifscCode: 'SBIN0001234',
        upiId: 'test@upi',
      },
    });
    const rider2 = makePartner({
      id: 'id-2',
      partnerId: 'DLV00002',
      name: 'Suresh Reddy',
      status: 'pending_approval',
      isActive: false,
      kycStatus: 'unverified',
      bankDetails: undefined,
    });

    useDeliveryAuthStore.getState().setAuth('tok-1', rider1, 'ref-1');
    queryClient.setQueryData(['delivery-me', 'DLV00001'], rider1);
    queryClient.setQueryData(['delivery-earnings', 'DLV00001'], { availableBalancePaise: 5000 });
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    // Clear auth removes tokens & query cache
    useDeliveryAuthStore.getState().clearAuth();
    expect(useDeliveryAuthStore.getState().isAuthenticated).toBe(false);
    expect(useDeliveryAuthStore.getState().partner).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);

    // Registering/logging in as Rider 2 never inherits Rider 1 cache or refresh token
    queryClient.setQueryData(['delivery-me', 'DLV00001'], rider1);
    useDeliveryAuthStore.getState().setAuth('tok-2', rider2);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(useDeliveryAuthStore.getState().partner?.partnerId).toBe('DLV00002');
    expect(useDeliveryAuthStore.getState().partner?.status).toBe('pending_approval');
    expect(useDeliveryAuthStore.getState().partner?.bankDetails).toBeUndefined();
    expect(useDeliveryAuthStore.getState().refreshToken).toBeNull();
    expect(localStorage.getItem('eshopy_delivery_refresh_token')).toBeNull();
  });

  it('rejects cross-partner updatePartnerProfile calls', async () => {
    const { useDeliveryAuthStore } = await import('../store/auth.store');

    const rider1 = makePartner({
      id: 'id-1',
      partnerId: 'DLV00001',
      bankDetails: {
        accountHolderName: 'Test Rider',
        accountNumber: '123456789012',
        ifscCode: 'SBIN0001234',
      },
    });
    const rider2 = makePartner({
      id: 'id-2',
      partnerId: 'DLV00002',
      name: 'Suresh Reddy',
      bankDetails: undefined,
    });

    useDeliveryAuthStore.getState().setAuth('tok-2', rider2, 'ref-2');
    useDeliveryAuthStore.getState().updatePartnerProfile(rider1);

    const active = useDeliveryAuthStore.getState().partner;
    expect(active?.partnerId).toBe('DLV00002');
    expect(active?.name).toBe('Suresh Reddy');
    expect(active?.bankDetails).toBeUndefined();
  });

  it('blocks sign out whenever rider is on_delivery, has active assignments, or is online', async () => {
    const { getSignOutBlockReason } = await import('../hooks/useDeliverySignOut');

    expect(getSignOutBlockReason({ availabilityStatus: 'on_delivery' }, false)).toMatch(/active/i);
    expect(getSignOutBlockReason({ availabilityStatus: 'offline' }, true)).toMatch(/active/i);
    expect(getSignOutBlockReason({ availabilityStatus: 'online' }, false)).toMatch(/Offline/i);
    expect(getSignOutBlockReason({ availabilityStatus: 'offline' }, false)).toBeNull();
  });
});
