import { describe, it, expect } from 'vitest';
import { calcOrderTotals, computeCouponDiscount, formatPriceInr } from '../cart.store';

describe('Web Cart & Checkout Totals (GST-Inclusive Pricing)', () => {
  it('does not add extra GST on top of GST-inclusive subtotal', () => {
    // Product final selling price is ₹1,180 (₹1,000 base + ₹180 GST)
    const totals = calcOrderTotals(118000, null);
    expect(totals.subtotal).toBe(118000);
    expect(totals.shippingCharge).toBe(0); // >= ₹500 free shipping
    expect(totals.tax).toBe(18000); // extracted included GST for invoice metadata
    expect(totals.grandTotal).toBe(118000); // NOT 118000 + 21240
  });

  it('adds shipping below ₹500 without double-charging GST', () => {
    const totals = calcOrderTotals(23600, null); // ₹236 (₹200 + ₹36 GST)
    expect(totals.shippingCharge).toBe(5000); // ₹50 shipping
    expect(totals.tax).toBe(3600);
    expect(totals.grandTotal).toBe(28600); // ₹236 + ₹50 = ₹286
  });

  it('applies percentage coupon discount and extracts included GST from discounted total', () => {
    const totals = calcOrderTotals(118000, 'WELCOME10');
    expect(totals.couponDiscount).toBe(11800);
    expect(totals.grandTotal).toBe(106200);
    expect(totals.tax).toBe(16200);
  });

  it('computes CASHTEST coupon so grandTotal equals ₹1 (100 paise)', () => {
    const discount = computeCouponDiscount('CASHTEST', 118000);
    expect(discount).toBe(117900);
    const totals = calcOrderTotals(118000, 'CASHTEST');
    expect(totals.grandTotal).toBe(100);
  });

  it('formats INR prices cleanly with decimals only when non-zero', () => {
    expect(formatPriceInr(118000)).toBe('1,180');
    expect(formatPriceInr(271282)).toBe('2,712.82');
  });
});
