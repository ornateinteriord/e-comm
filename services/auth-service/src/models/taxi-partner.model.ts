import type { DeliveryKycDocuments } from '@ornate/types';
import {
  DeliveryPartner,
  type IDeliveryPartner,
} from './delivery-partner.model.js';

export const TAXI_VEHICLE_TYPES = ['bike_taxi', 'auto', 'hatchback', 'sedan', 'suv', 'luxury'] as const;
export type TaxiVehicleType = (typeof TAXI_VEHICLE_TYPES)[number];

export type TaxiPartnerKycDocuments = DeliveryKycDocuments & {
  permitUrl?: string;
};

export type ITaxiPartner = IDeliveryPartner;

export function isTaxiPartnerKycComplete(partner: {
  kycDocuments?: TaxiPartnerKycDocuments;
}): boolean {
  const docs = partner?.kycDocuments;
  if (!docs) return false;
  return Boolean(
    docs.drivingLicenseNumber?.trim() &&
      docs.drivingLicenseUrl?.trim() &&
      docs.vehicleRcUrl?.trim() &&
      docs.idProofUrl?.trim(),
  );
}

/**
 * Unified partner store: ODOO Taxi drivers share the `delivery_partners`
 * collection distinguished by `partnerProgram: 'taxi'` and `TXI*` IDs.
 */
export const TaxiPartner = DeliveryPartner;

export async function generateNextTaxiPartnerId(): Promise<string> {
  const lastPartner = await DeliveryPartner.findOne({ partnerId: /^TXI\d+$/ })
    .sort({ partnerId: -1 })
    .select('partnerId')
    .lean();

  let maxNum = 0;
  if (lastPartner?.partnerId) {
    const match = lastPartner.partnerId.match(/^TXI(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }

  return `TXI${String(maxNum + 1).padStart(5, '0')}`;
}
