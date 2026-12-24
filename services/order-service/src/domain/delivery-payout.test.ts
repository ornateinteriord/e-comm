import { describe, expect, it } from 'vitest';
import {
  calculatePartnerPayout,
  calculatePartnerPayoutPaise,
  mergeDeliveryPayoutRules,
} from './delivery-lifecycle.js';

const TEST_BASE_RULES = mergeDeliveryPayoutRules({
  defaultBasePayPaise: 4000,
  defaultBaseDistanceKm: 2,
  defaultPerKmPaise: 800,
  highValueThresholdPaise: 200000,
  highValueBonusPaise: 1000,
  vehicleRates: {
    two_wheeler_gear: {
      vehicleType: 'two_wheeler_gear',
      enabled: true,
      basePayPaise: 4000,
      baseDistanceKm: 2,
      perKmPaise: 800,
    },
    two_wheeler_non_gear: {
      vehicleType: 'two_wheeler_non_gear',
      enabled: true,
      basePayPaise: 4000,
      baseDistanceKm: 2,
      perKmPaise: 800,
    },
  },
});

describe('calculatePartnerPayout', () => {
  it('computes bike payout with rules fixture (40 INR base + 8 INR/km after 2 km + 10 INR high value)', () => {
    expect(calculatePartnerPayoutPaise({ grandTotal: 50000 }, 2, TEST_BASE_RULES)).toBe(4000);
    expect(calculatePartnerPayoutPaise({ grandTotal: 50000 }, 5, TEST_BASE_RULES)).toBe(6400);
    expect(calculatePartnerPayoutPaise({ grandTotal: 250000 }, 5, TEST_BASE_RULES)).toBe(7400);
  });

  it('applies vehicle-specific rate cards for two-wheeler gear and non-gear', () => {
    const rules = mergeDeliveryPayoutRules({
      vehicleRates: {
        two_wheeler_gear: {
          vehicleType: 'two_wheeler_gear',
          enabled: true,
          basePayPaise: 4500,
          baseDistanceKm: 2,
          perKmPaise: 900,
        },
        two_wheeler_non_gear: {
          vehicleType: 'two_wheeler_non_gear',
          enabled: true,
          basePayPaise: 4000,
          baseDistanceKm: 2,
          perKmPaise: 800,
        },
      },
    });
    const gear = calculatePartnerPayout({
      vehicleType: 'two_wheeler_gear',
      dropDistanceKm: 4,
      rules,
    });
    expect(gear.payoutPaise).toBe(6300);
    expect(gear.breakdown.basePayPaise).toBe(4500);
    expect(gear.breakdown.distancePayPaise).toBe(1800);

    const nonGear = calculatePartnerPayout({
      vehicleType: 'two_wheeler_non_gear',
      dropDistanceKm: 5,
      rules,
    });
    expect(nonGear.payoutPaise).toBe(6400);
  });

  it('computes progressive distance slabs accurately', () => {
    const rules = mergeDeliveryPayoutRules({
      vehicleRates: {
        two_wheeler_gear: {
          vehicleType: 'two_wheeler_gear',
          enabled: true,
          basePayPaise: 4000,
          baseDistanceKm: 2,
          perKmPaise: 800,
          slabs: [
            { upToKm: 5, ratePerKmPaise: 1000 },
            { upToKm: null, ratePerKmPaise: 1500 },
          ],
        },
      },
    });

    // 8 km total: 2km base (4000) + 3km (2->5) * 1000 (3000) + 3km (5->8) * 1500 (4500) = 11500
    const res = calculatePartnerPayout({
      vehicleType: 'two_wheeler_gear',
      dropDistanceKm: 8,
      rules,
    });
    expect(res.breakdown.basePayPaise).toBe(4000);
    expect(res.breakdown.distancePayPaise).toBe(7500);
    expect(res.payoutPaise).toBe(11500);
  });

  it('supports total_route distance basis (pickup + drop)', () => {
    const rules = mergeDeliveryPayoutRules({
      ...TEST_BASE_RULES,
      distanceBasis: 'total_route',
    });
    const res = calculatePartnerPayout({
      vehicleType: 'bike',
      pickupDistanceKm: 1.5,
      dropDistanceKm: 3.5,
      rules,
    });
    // billable = 5.0 km -> ₹40 + 3 * ₹8 = ₹64 (6400 paise)
    expect(res.breakdown.billableDistanceKm).toBe(5);
    expect(res.payoutPaise).toBe(6400);
  });

  it('applies festival offer flat extra and respects minOrderAmountPaise and expiry window', () => {
    const rules = mergeDeliveryPayoutRules({
      ...TEST_BASE_RULES,
      festivalOffer: {
        enabled: true,
        title: 'Diwali Dhamaka',
        bonusType: 'flat',
        flatBonusPaise: 2500,
        percentageBonus: 15,
        minOrderAmountPaise: 50000,
        startAt: '2026-10-01T00:00:00.000Z',
        endAt: '2026-12-31T23:59:59.000Z',
      },
    });

    const eligible = calculatePartnerPayout({
      vehicleType: 'bike',
      dropDistanceKm: 2,
      pricing: { grandTotal: 60000 },
      rules,
      now: new Date('2026-11-01T10:00:00.000Z'),
    });
    expect(eligible.breakdown.festivalBonusPaise).toBe(2500);
    expect(eligible.breakdown.festivalLabel).toBe('Diwali Dhamaka');
    expect(eligible.payoutPaise).toBe(6500);

    const belowMin = calculatePartnerPayout({
      vehicleType: 'bike',
      dropDistanceKm: 2,
      pricing: { grandTotal: 30000 },
      rules,
      now: new Date('2026-11-01T10:00:00.000Z'),
    });
    expect(belowMin.breakdown.festivalBonusPaise).toBe(0);

    const expired = calculatePartnerPayout({
      vehicleType: 'bike',
      dropDistanceKm: 2,
      pricing: { grandTotal: 60000 },
      rules,
      now: new Date('2027-01-05T10:00:00.000Z'),
    });
    expect(expired.breakdown.festivalBonusPaise).toBe(0);
  });

  it('applies manual surge multiplier and scheduled IST peak window', () => {
    const rules = mergeDeliveryPayoutRules({
      ...TEST_BASE_RULES,
      surge: {
        manualActive: false,
        manualBonusType: 'flat',
        manualFlatBonusPaise: 1500,
        manualMultiplier: 1.25,
        scheduledWindows: [
          {
            id: 'evening',
            label: 'Evening Rush',
            startTime: '18:00',
            endTime: '22:00',
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            bonusType: 'multiplier',
            flatBonusPaise: 0,
            multiplier: 1.5,
            enabled: true,
          },
        ],
      },
    });

    // 13:30 UTC == 19:00 IST (inside 18:00-22:00 IST)
    const peak = calculatePartnerPayout({
      vehicleType: 'bike',
      dropDistanceKm: 2,
      rules,
      now: new Date('2026-12-15T13:30:00.000Z'),
    });
    // core 4000 * 1.5 => +2000 surge => 6000 total
    expect(peak.breakdown.surgeBonusPaise).toBe(2000);
    expect(peak.breakdown.surgeLabel).toBe('Evening Rush');
    expect(peak.payoutPaise).toBe(6000);
  });
});
