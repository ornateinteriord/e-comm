import { describe, expect, it } from 'vitest';
import type { CarrierVehicleOptionKey, CarrierVehicleRateConfig, TataAceHelperFareConfig } from '@ornate/types';
import {
  CARRIER_VEHICLE_KEYS,
  CARRIER_VEHICLE_METADATA,
  calculateCarrierFare,
  canTransitionCarrier,
  mapAssignmentStatusToCarrierStatus,
  normalizeIndianPhoneDigits,
  resolveTripScopeFromCities,
} from './carrier-lifecycle.js';

const TEST_HELPER_FARES: TataAceHelperFareConfig = {
  enabled: true,
  maxHelpers: 5,
  loadingOrUnloadingFarePaise: 25000,
  bothFarePaise: 40000,
  chargeMode: 'per_helper',
  riderSharePercent: 100,
};

function makeTestRate(key: CarrierVehicleOptionKey, idx: number): CarrierVehicleRateConfig {
  return {
    ...CARRIER_VEHICLE_METADATA[key],
    enabled: true,
    baseFarePaise: 15000 + idx * 5000,
    baseDistanceKm: 2,
    perKmPaise: 2000 + idx * 500,
    minFarePaise: 15000 + idx * 5000,
    gstPercent: 5,
    riderSharePercent: 80,
  };
}

describe('carrier-lifecycle', () => {
  it('enforces valid forward state transitions', () => {
    expect(canTransitionCarrier('payment_pending', 'searching_rider')).toBe(true);
    expect(canTransitionCarrier('searching_rider', 'rider_assigned')).toBe(true);
    expect(canTransitionCarrier('rider_assigned', 'rider_accepted')).toBe(true);
    expect(canTransitionCarrier('picked_up', 'in_transit')).toBe(true);
    expect(canTransitionCarrier('arrived_drop', 'delivered')).toBe(true);

    expect(canTransitionCarrier('delivered', 'cancelled')).toBe(false);
    expect(canTransitionCarrier('cancelled', 'searching_rider')).toBe(false);
    expect(canTransitionCarrier('searching_rider', 'delivered')).toBe(false);
  });

  it('maps DeliveryAssignment statuses to CarrierOrder statuses', () => {
    expect(mapAssignmentStatusToCarrierStatus('assigned')).toBe('rider_assigned');
    expect(mapAssignmentStatusToCarrierStatus('accepted')).toBe('rider_accepted');
    expect(mapAssignmentStatusToCarrierStatus('arrived_pickup')).toBe('arrived_pickup');
    expect(mapAssignmentStatusToCarrierStatus('picked_up')).toBe('picked_up');
    expect(mapAssignmentStatusToCarrierStatus('in_transit')).toBe('in_transit');
    expect(mapAssignmentStatusToCarrierStatus('arrived_customer')).toBe('arrived_drop');
    expect(mapAssignmentStatusToCarrierStatus('delivered')).toBe('delivered');
    expect(mapAssignmentStatusToCarrierStatus('cancelled')).toBe('searching_rider');
  });

  it('calculates fares across all 10 VayGo vehicle types (Mini 3W to 22ft truck)', () => {
    expect(CARRIER_VEHICLE_KEYS.length).toBe(10);
    CARRIER_VEHICLE_KEYS.forEach((key, idx) => {
      const rate = makeTestRate(key, idx);
      const shortTrip = calculateCarrierFare({ rate, distanceKm: 1.5 });
      const longTrip = calculateCarrierFare({ rate, distanceKm: 12 });
      expect(shortTrip.totalFarePaise).toBeGreaterThanOrEqual(rate.minFarePaise);
      expect(longTrip.totalFarePaise).toBeGreaterThan(shortTrip.totalFarePaise);
      expect(longTrip.riderPayoutPaise).toBeGreaterThan(0);
      expect(longTrip.riderPayoutPaise).toBeLessThan(longTrip.totalFarePaise);
    });
  });

  it('applies helper fares only for Tata Ace and resolves outstation by city mismatch', () => {
    expect(resolveTripScopeFromCities('Bengaluru', 'bengaluru')).toBe('within_city');
    expect(resolveTripScopeFromCities('Bengaluru', 'Mysuru')).toBe('outstation');

    const tataAceRate = makeTestRate('tata_ace', 2);
    const autoRate = makeTestRate('auto', 1);

    const loading = calculateCarrierFare({
      rate: tataAceRate,
      distanceKm: 5,
      helperConfig: TEST_HELPER_FARES,
      helperBooking: { withHelper: true, helperCount: 2, serviceType: 'loading' },
    });
    const unloading = calculateCarrierFare({
      rate: tataAceRate,
      distanceKm: 5,
      helperConfig: TEST_HELPER_FARES,
      helperBooking: { withHelper: true, helperCount: 2, serviceType: 'unloading' },
    });
    const both = calculateCarrierFare({
      rate: tataAceRate,
      distanceKm: 5,
      helperConfig: TEST_HELPER_FARES,
      helperBooking: { withHelper: true, helperCount: 2, serviceType: 'both' },
    });
    expect(loading.helperFarePaise).toBe(unloading.helperFarePaise);
    expect(both.helperFarePaise).toBeGreaterThan(loading.helperFarePaise);

    // Non-Tata Ace must NOT add helper charges
    const autoAttempt = calculateCarrierFare({
      rate: autoRate,
      distanceKm: 5,
      helperConfig: TEST_HELPER_FARES,
      helperBooking: { withHelper: true, helperCount: 2, serviceType: 'both' },
    });
    expect(autoAttempt.helperFarePaise).toBe(0);
  });

  it('normalizes Indian phone digits cleanly', () => {
    expect(normalizeIndianPhoneDigits('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianPhoneDigits('919876543210')).toBe('9876543210');
    expect(normalizeIndianPhoneDigits('9876543210')).toBe('9876543210');
  });
});
