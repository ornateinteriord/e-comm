import { describe, expect, it } from 'vitest';
import { isReferrerEligibleForTarget } from '../src/utils/brand-referral.js';

describe('Brand Referral Eligibility Matrix', () => {
  it('allows E-Shopy Vendors to refer all VayGo and ODOO accounts', () => {
    expect(isReferrerEligibleForTarget('vendor', 'vaygo', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vendor', 'vaygo', 'partner').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vendor', 'odotaxi', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vendor', 'odotaxi', 'partner').allowed).toBe(true);
  });

  it('allows E-Shopy Users to refer all VayGo and ODOO accounts', () => {
    expect(isReferrerEligibleForTarget('eshopy_customer', 'vaygo', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('eshopy_customer', 'vaygo', 'partner').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('eshopy_customer', 'odotaxi', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('eshopy_customer', 'odotaxi', 'partner').allowed).toBe(true);
  });

  it('allows VayGo Users to refer ONLY VayGo Customers', () => {
    expect(isReferrerEligibleForTarget('vaygo_user', 'vaygo', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vaygo_user', 'vaygo', 'partner').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('vaygo_user', 'odotaxi', 'customer').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('vaygo_user', 'odotaxi', 'partner').allowed).toBe(false);
  });

  it('allows VayGo Partners to refer VayGo Customers & Partners only', () => {
    expect(isReferrerEligibleForTarget('vaygo_partner', 'vaygo', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vaygo_partner', 'vaygo', 'partner').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('vaygo_partner', 'odotaxi', 'customer').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('vaygo_partner', 'odotaxi', 'partner').allowed).toBe(false);
  });

  it('allows ODOO Users to refer ONLY ODOO Passengers', () => {
    expect(isReferrerEligibleForTarget('odotaxi_user', 'odotaxi', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('odotaxi_user', 'odotaxi', 'partner').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('odotaxi_user', 'vaygo', 'customer').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('odotaxi_user', 'vaygo', 'partner').allowed).toBe(false);
  });

  it('allows ODOO Partners to refer ODOO Passengers & Drivers only', () => {
    expect(isReferrerEligibleForTarget('odotaxi_partner', 'odotaxi', 'customer').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('odotaxi_partner', 'odotaxi', 'partner').allowed).toBe(true);
    expect(isReferrerEligibleForTarget('odotaxi_partner', 'vaygo', 'customer').allowed).toBe(false);
    expect(isReferrerEligibleForTarget('odotaxi_partner', 'vaygo', 'partner').allowed).toBe(false);
  });
});
