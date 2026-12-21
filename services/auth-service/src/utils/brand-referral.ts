import {
  BrandName,
  BrandReferralType,
  getAuthDb,
  getBrandCustomersCollection,
  getEcashDb,
} from './brand-db.js';
import { buildCustomerQuery, buildVendorQuery } from './referral.js';

export type BrandTargetRole = 'customer' | 'partner';

export interface BrandReferralResult {
  valid: boolean;
  code?: string;
  referralCode?: string;
  referralName?: string;
  referralType?: BrandReferralType;
  label?: string;
  errorCode?: 'REFERRAL_REQUIRED' | 'INVALID_REFERRAL_CODE' | 'REFERRER_NOT_ELIGIBLE' | 'REFERRER_INACTIVE';
  message?: string;
}

const REFERRAL_TYPE_LABELS: Record<BrandReferralType, string> = {
  vendor: 'E-Shopy Vendor',
  eshopy_customer: 'E-Shopy User',
  vaygo_user: 'VayGo User',
  vaygo_partner: 'VayGo Partner',
  odotaxi_user: 'ODOO Taxi User',
  odotaxi_partner: 'ODOO Taxi Partner',
};

/**
 * Pure eligibility matrix checker (easy to unit test without DB).
 *
 * Matrix:
 * - E-Shopy Vendor & E-Shopy User -> can refer ODOO (User & Partner) and VayGo (User & Partner)
 * - VayGo User    -> can refer VayGo User ONLY
 * - VayGo Partner -> can refer VayGo User & VayGo Partner
 * - ODOO User     -> can refer ODOO User ONLY
 * - ODOO Partner  -> can refer ODOO User & ODOO Partner
 */
export function isReferrerEligibleForTarget(
  referrerType: BrandReferralType,
  targetBrand: BrandName,
  targetRole: BrandTargetRole,
): { allowed: boolean; reason?: string } {
  if (referrerType === 'vendor' || referrerType === 'eshopy_customer') {
    return { allowed: true };
  }

  if (targetBrand === 'vaygo') {
    if (referrerType === 'vaygo_partner') return { allowed: true };
    if (referrerType === 'vaygo_user') {
      if (targetRole === 'customer') return { allowed: true };
      return {
        allowed: false,
        reason: 'VayGo Users can only refer VayGo Customers, not VayGo Partners.',
      };
    }
    return {
      allowed: false,
      reason: 'ODOO Taxi accounts cannot refer VayGo registrations.',
    };
  }

  // targetBrand === 'odotaxi'
  if (referrerType === 'odotaxi_partner') return { allowed: true };
  if (referrerType === 'odotaxi_user') {
    if (targetRole === 'customer') return { allowed: true };
    return {
      allowed: false,
      reason: 'ODOO Taxi Users can only refer ODOO Taxi Passengers, not Driver Partners.',
    };
  }
  return {
    allowed: false,
    reason: 'VayGo accounts cannot refer ODOO Taxi registrations.',
  };
}

function buildPartnerLookupQuery(raw: string): { $or: Record<string, unknown>[] } {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  const ten = digits.length >= 10 ? digits.slice(-10) : '';
  const esc = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const or: Record<string, unknown>[] = [
    { partnerId: new RegExp(`^${esc}$`, 'i') },
    { email: trimmed.toLowerCase() },
    { mobileNumber: trimmed },
  ];
  if (ten) {
    or.push({ mobileNumber: ten });
    or.push({ mobileNumber: `+91${ten}` });
    or.push({ mobileNumber: `91${ten}` });
  }
  return { $or: or };
}

function buildBrandUserLookupQuery(raw: string): { $or: Record<string, unknown>[] } {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  const ten = digits.length >= 10 ? digits.slice(-10) : '';
  const esc = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const or: Record<string, unknown>[] = [
    { customerId: new RegExp(`^${esc}$`, 'i') },
    { linkedEshopyCustomerId: new RegExp(`^${esc}$`, 'i') },
    { email: trimmed.toLowerCase() },
    { mobileNumber: trimmed },
    { phone: trimmed },
  ];
  if (ten) {
    or.push({ mobileNumber: ten }, { phone: ten }, { mobileNumber: `+91${ten}` }, { phone: `+91${ten}` });
  }
  return { $or: or };
}

function makeSuccess(
  referralCode: string,
  referralName: string,
  referralType: BrandReferralType,
  targetBrand: BrandName,
  targetRole: BrandTargetRole,
): BrandReferralResult {
  const check = isReferrerEligibleForTarget(referralType, targetBrand, targetRole);
  if (!check.allowed) {
    return {
      valid: false,
      errorCode: 'REFERRER_NOT_ELIGIBLE',
      referralType,
      label: REFERRAL_TYPE_LABELS[referralType],
      message: check.reason || 'This referral code is not eligible for this signup.',
    };
  }
  return {
    valid: true,
    code: referralCode,
    referralCode,
    referralName,
    referralType,
    label: REFERRAL_TYPE_LABELS[referralType],
  };
}

/**
 * Verifies a Sponsor / Referral Code (or 10-digit mobile number) for VayGo or ODOO Taxi signup.
 * Sponsor-only attribution: does NOT return/propagate vendor_id/vendor_name.
 */
export async function lookupBrandReferral(params: {
  code: string;
  brand: BrandName;
  targetRole: BrandTargetRole;
}): Promise<BrandReferralResult> {
  const code = String(params.code || '').trim();
  if (!code) {
    return {
      valid: false,
      errorCode: 'REFERRAL_REQUIRED',
      message: 'Sponsor / Referral code or mobile number is required.',
    };
  }

  const { brand, targetRole } = params;
  const authDb = getAuthDb();

  // 1. Check same-brand Partner first (VayGo Partner or ODOO Taxi Partner)
  if (brand === 'vaygo') {
    const vp = await authDb
      .collection('delivery_partners')
      .findOne({ ...buildPartnerLookupQuery(code), partnerProgram: 'vaygo' });
    if (vp) {
      if (vp.status === 'suspended') {
        return { valid: false, errorCode: 'REFERRER_INACTIVE', message: 'This VayGo Partner account is inactive.' };
      }
      return makeSuccess(String(vp.partnerId), String(vp.name || 'VayGo Partner'), 'vaygo_partner', brand, targetRole);
    }
  } else {
    const tp = await authDb.collection('taxi_partners').findOne(buildPartnerLookupQuery(code));
    if (tp) {
      if (tp.status === 'suspended') {
        return { valid: false, errorCode: 'REFERRER_INACTIVE', message: 'This ODOO Taxi Partner account is inactive.' };
      }
      return makeSuccess(String(tp.partnerId), String(tp.name || 'ODOO Taxi Partner'), 'odotaxi_partner', brand, targetRole);
    }
  }

  // 2. Check same-brand User (vaygo_db.customers or odotaxi_db.customers)
  const ownUser = await getBrandCustomersCollection(brand).findOne(buildBrandUserLookupQuery(code));
  if (ownUser) {
    if (ownUser.isActive === false) {
      return { valid: false, errorCode: 'REFERRER_INACTIVE', message: 'This user account is inactive.' };
    }
    const ownType: BrandReferralType = brand === 'vaygo' ? 'vaygo_user' : 'odotaxi_user';
    const refCode = ownUser.linkedEshopyCustomerId || ownUser.customerId || ownUser.mobileNumber;
    return makeSuccess(String(refCode), String(ownUser.name || ownUser.fullName || 'User'), ownType, brand, targetRole);
  }

  // 3. Check E-Shopy Vendor (e-cash.vendor_tbl)
  try {
    const ecashDb = getEcashDb();
    const vendor = await ecashDb.collection('vendor_tbl').findOne(buildVendorQuery(code));
    if (vendor) {
      const rawStatus = vendor.status !== undefined && vendor.status !== null ? String(vendor.status).trim().toLowerCase() : '';
      if (['inactive', 'blocked', 'suspended', 'deleted', 'disabled', '0', 'false'].includes(rawStatus)) {
        return { valid: false, errorCode: 'REFERRER_INACTIVE', message: 'This vendor account is no longer active.' };
      }
      const vendorCode = String(
        vendor.member_code ||
          vendor.Member_Code ||
          vendor.Member_code ||
          vendor.member_Code ||
          vendor.Member_id ||
          vendor.member_id ||
          vendor.mobileno ||
          code,
      ).trim();
      const vendorName = String(
        vendor.Name || vendor.name || vendor.firm_name || vendor.Firm_name || vendor.shop_name || 'E-Shopy Vendor',
      ).trim();
      return makeSuccess(vendorCode, vendorName, 'vendor', brand, targetRole);
    }
  } catch {
    // e-cash DB unreachable — continue checking other sources
  }

  // 4. Check E-Shopy User (ornate_auth.customers)
  const eshopyCustomer = await authDb.collection('customers').findOne(buildCustomerQuery(code));
  if (eshopyCustomer) {
    if (eshopyCustomer.isActive === false) {
      return { valid: false, errorCode: 'REFERRER_INACTIVE', message: 'This E-Shopy user account is inactive.' };
    }
    const custCode = String(
      eshopyCustomer.customerId || eshopyCustomer.customer_id || eshopyCustomer.mobileNumber || code,
    ).trim();
    const custName = String(eshopyCustomer.fullName || eshopyCustomer.name || 'E-Shopy User').trim();
    return makeSuccess(custCode, custName, 'eshopy_customer', brand, targetRole);
  }

  // 5. Check opposite-brand accounts solely to give a clear "not eligible" error message
  const otherBrand: BrandName = brand === 'vaygo' ? 'odotaxi' : 'vaygo';
  const otherPartnerCol = otherBrand === 'vaygo' ? 'delivery_partners' : 'taxi_partners';
  const otherPartnerFilter =
    otherBrand === 'vaygo'
      ? { ...buildPartnerLookupQuery(code), partnerProgram: 'vaygo' }
      : buildPartnerLookupQuery(code);
  const otherPartner = await authDb.collection(otherPartnerCol).findOne(otherPartnerFilter);
  if (otherPartner) {
    return makeSuccess(
      String(otherPartner.partnerId),
      String(otherPartner.name || 'Partner'),
      otherBrand === 'vaygo' ? 'vaygo_partner' : 'odotaxi_partner',
      brand,
      targetRole,
    );
  }
  const otherUser = await getBrandCustomersCollection(otherBrand).findOne(buildBrandUserLookupQuery(code));
  if (otherUser) {
    return makeSuccess(
      String(otherUser.customerId),
      String(otherUser.name || 'User'),
      otherBrand === 'vaygo' ? 'vaygo_user' : 'odotaxi_user',
      brand,
      targetRole,
    );
  }

  return {
    valid: false,
    errorCode: 'INVALID_REFERRAL_CODE',
    message: 'No matching Sponsor / Referral code or mobile number found.',
  };
}
