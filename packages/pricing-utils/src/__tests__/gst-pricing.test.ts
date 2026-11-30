import { describe, it, expect } from 'vitest';
import { computeGstPricing, extractIncludedGst, getApplicablePrice } from '../index';

describe('GST Pricing Calculations (Admin vs Web)', () => {
  it('computes 18% GST and final selling price from base selling price', () => {
    const res = computeGstPricing(229900, 18);
    expect(res.basePrice).toBe(229900);
    expect(res.gstRate).toBe(18);
    expect(res.gstAmount).toBe(41382);
    expect(res.finalPrice).toBe(271282);
  });

  it('computes exact integer rupee totals when base is divisible by 100', () => {
    const res = computeGstPricing(100000, 18); // ₹1,000
    expect(res.gstAmount).toBe(18000); // ₹180
    expect(res.finalPrice).toBe(118000); // ₹1,180
  });

  it('extracts included GST portion from GST-inclusive final selling price', () => {
    expect(extractIncludedGst(118000, 18)).toBe(18000);
    expect(extractIncludedGst(271282, 18)).toBe(41382);
    expect(extractIncludedGst(0, 18)).toBe(0);
  });

  it('returns final selling price as applicablePrice for public product display', () => {
    const applicable = getApplicablePrice({
      mrp: 299900,
      sellingPrice: 271282,
      dealPrice: null,
      deal: null,
    });
    expect(applicable.applicablePrice).toBe(271282);
    expect(applicable.savingsAmount).toBe(299900 - 271282);
  });
});
