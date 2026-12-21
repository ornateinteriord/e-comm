import mongoose, { Schema, Document } from 'mongoose';
import type {
  CarrierVehicleOptionKey,
  CarrierVehicleRateConfig,
  DeliveryPayoutRulesConfig,
  EcommerceShippingConfig,
  PackersMoversFareConfig,
  TataAceHelperFareConfig,
  TaxiVehicleRateConfig,
  TaxiVehicleType,
  VayGoOutstationFareConfig,
} from '@ornate/types';
import { mergeDeliveryPayoutRules } from '../domain/delivery-lifecycle.js';
import { mergeTaxiRates } from './taxi-ride.model.js';
import {
  mergeCarrierRates,
  mergeEcommerceShipping,
  mergePackersMoversFares,
  mergeTataAceHelperFares,
  mergeVayGoOutstationFares,
} from '../domain/carrier-lifecycle.js';

export interface IDeliverySettings extends Document {
  key: string;
  autoAssignEnabled: boolean;
  maxAutoAssignRadiusKm: number;
  payoutRules?: DeliveryPayoutRulesConfig;
  carrierRates?: Partial<Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig>>;
  tataAceHelperFares?: TataAceHelperFareConfig;
  vaygoOutstation?: VayGoOutstationFareConfig;
  packersMovers?: PackersMoversFareConfig;
  ecommerceShipping?: EcommerceShippingConfig;
  taxiRates?: Partial<Record<TaxiVehicleType, TaxiVehicleRateConfig>>;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const deliverySettingsSchema = new Schema<IDeliverySettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    autoAssignEnabled: { type: Boolean, default: false },
    maxAutoAssignRadiusKm: { type: Number, default: 25, min: 1, max: 500 },
    payoutRules: { type: Schema.Types.Mixed, default: undefined },
    carrierRates: { type: Schema.Types.Mixed, default: undefined },
    tataAceHelperFares: { type: Schema.Types.Mixed, default: undefined },
    vaygoOutstation: { type: Schema.Types.Mixed, default: undefined },
    packersMovers: { type: Schema.Types.Mixed, default: undefined },
    ecommerceShipping: { type: Schema.Types.Mixed, default: undefined },
    taxiRates: { type: Schema.Types.Mixed, default: undefined },
    updatedBy: { type: String },
  },
  {
    timestamps: true,
    collection: 'delivery_settings',
  },
);

export const DeliverySettings = mongoose.model<IDeliverySettings>(
  'DeliverySettings',
  deliverySettingsSchema,
  'delivery_settings',
);

export async function getDeliverySettings(): Promise<{
  autoAssignEnabled: boolean;
  maxAutoAssignRadiusKm: number;
  payoutRules: DeliveryPayoutRulesConfig;
  carrierRates: Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig>;
  tataAceHelperFares: TataAceHelperFareConfig;
  vaygoOutstation: VayGoOutstationFareConfig;
  packersMovers: PackersMoversFareConfig;
  ecommerceShipping: EcommerceShippingConfig;
  taxiRates: Record<TaxiVehicleType, TaxiVehicleRateConfig>;
  updatedBy?: string;
  updatedAt?: string;
}> {
  const doc = await DeliverySettings.findOne({ key: 'global' }).lean();
  if (!doc) {
    return {
      autoAssignEnabled: false,
      maxAutoAssignRadiusKm: 25,
      payoutRules: mergeDeliveryPayoutRules(null),
      carrierRates: mergeCarrierRates(null),
      tataAceHelperFares: mergeTataAceHelperFares(null),
      vaygoOutstation: mergeVayGoOutstationFares(null),
      packersMovers: mergePackersMoversFares(null),
      ecommerceShipping: mergeEcommerceShipping(null),
      taxiRates: mergeTaxiRates(null),
    };
  }
  return {
    autoAssignEnabled: Boolean(doc.autoAssignEnabled),
    maxAutoAssignRadiusKm: Number(doc.maxAutoAssignRadiusKm || 25),
    payoutRules: mergeDeliveryPayoutRules(doc.payoutRules),
    carrierRates: mergeCarrierRates(doc.carrierRates),
    tataAceHelperFares: mergeTataAceHelperFares(doc.tataAceHelperFares),
    vaygoOutstation: mergeVayGoOutstationFares(doc.vaygoOutstation),
    packersMovers: mergePackersMoversFares(doc.packersMovers),
    ecommerceShipping: mergeEcommerceShipping(doc.ecommerceShipping),
    taxiRates: mergeTaxiRates(doc.taxiRates),
    updatedBy: doc.updatedBy,
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : undefined,
  };
}

export async function updateDeliverySettings(updates: {
  autoAssignEnabled?: boolean;
  maxAutoAssignRadiusKm?: number;
  payoutRules?: Partial<DeliveryPayoutRulesConfig>;
  carrierRates?: Partial<Record<CarrierVehicleOptionKey, Partial<CarrierVehicleRateConfig>>>;
  tataAceHelperFares?: Partial<TataAceHelperFareConfig>;
  vaygoOutstation?: Partial<VayGoOutstationFareConfig>;
  packersMovers?: Partial<PackersMoversFareConfig>;
  ecommerceShipping?: Partial<EcommerceShippingConfig>;
  taxiRates?: Partial<Record<TaxiVehicleType, Partial<TaxiVehicleRateConfig>>>;
  updatedBy?: string;
}) {
  const setFields: Record<string, unknown> = {};
  if (typeof updates.autoAssignEnabled === 'boolean') {
    setFields.autoAssignEnabled = updates.autoAssignEnabled;
  }
  if (
    typeof updates.maxAutoAssignRadiusKm === 'number' &&
    Number.isFinite(updates.maxAutoAssignRadiusKm) &&
    updates.maxAutoAssignRadiusKm >= 1
  ) {
    setFields.maxAutoAssignRadiusKm = Math.min(500, Math.round(updates.maxAutoAssignRadiusKm));
  }
  if (updates.payoutRules && typeof updates.payoutRules === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('payoutRules').lean();
    const base = mergeDeliveryPayoutRules(existing?.payoutRules);
    setFields.payoutRules = mergeDeliveryPayoutRules({
      ...base,
      ...updates.payoutRules,
      vehicleRates: {
        ...base.vehicleRates,
        ...(updates.payoutRules.vehicleRates || {}),
      },
      surge: {
        ...base.surge,
        ...(updates.payoutRules.surge || {}),
      },
      festivalOffer: {
        ...base.festivalOffer,
        ...(updates.payoutRules.festivalOffer || {}),
      },
    });
  }
  if (updates.carrierRates && typeof updates.carrierRates === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('carrierRates').lean();
    const baseCarrier = mergeCarrierRates(existing?.carrierRates);
    const nextCarrier: Partial<Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig>> = {
      ...baseCarrier,
    };
    for (const [k, v] of Object.entries(updates.carrierRates)) {
      const key = k as CarrierVehicleOptionKey;
      if (baseCarrier[key] && v && typeof v === 'object') {
        nextCarrier[key] = { ...baseCarrier[key], ...v };
      }
    }
    setFields.carrierRates = mergeCarrierRates(nextCarrier);
  }
  if (updates.tataAceHelperFares && typeof updates.tataAceHelperFares === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('tataAceHelperFares').lean();
    setFields.tataAceHelperFares = mergeTataAceHelperFares({
      ...mergeTataAceHelperFares(existing?.tataAceHelperFares),
      ...updates.tataAceHelperFares,
    });
  }
  if (updates.vaygoOutstation && typeof updates.vaygoOutstation === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('vaygoOutstation').lean();
    setFields.vaygoOutstation = mergeVayGoOutstationFares({
      ...mergeVayGoOutstationFares(existing?.vaygoOutstation),
      ...updates.vaygoOutstation,
    });
  }
  if (updates.packersMovers && typeof updates.packersMovers === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('packersMovers').lean();
    setFields.packersMovers = mergePackersMoversFares({
      ...mergePackersMoversFares(existing?.packersMovers),
      ...updates.packersMovers,
    });
  }
  if (updates.ecommerceShipping && typeof updates.ecommerceShipping === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('ecommerceShipping').lean();
    setFields.ecommerceShipping = mergeEcommerceShipping({
      ...mergeEcommerceShipping(existing?.ecommerceShipping),
      ...updates.ecommerceShipping,
    });
  }
  if (updates.taxiRates && typeof updates.taxiRates === 'object') {
    const existing = await DeliverySettings.findOne({ key: 'global' }).select('taxiRates').lean();
    const baseTaxi = mergeTaxiRates(existing?.taxiRates);
    const nextTaxi: Partial<Record<TaxiVehicleType, TaxiVehicleRateConfig>> = { ...baseTaxi };
    for (const [k, v] of Object.entries(updates.taxiRates)) {
      const key = k as TaxiVehicleType;
      if (baseTaxi[key] && v && typeof v === 'object') {
        nextTaxi[key] = { ...baseTaxi[key], ...v };
      }
    }
    setFields.taxiRates = mergeTaxiRates(nextTaxi);
  }
  if (updates.updatedBy) {
    setFields.updatedBy = updates.updatedBy;
  }

  const doc = await DeliverySettings.findOneAndUpdate(
    { key: 'global' },
    { $set: setFields, $setOnInsert: { key: 'global' } },
    { new: true, upsert: true },
  ).lean();

  return {
    autoAssignEnabled: Boolean(doc?.autoAssignEnabled),
    maxAutoAssignRadiusKm: Number(doc?.maxAutoAssignRadiusKm || 25),
    payoutRules: mergeDeliveryPayoutRules(doc?.payoutRules),
    carrierRates: mergeCarrierRates(doc?.carrierRates),
    tataAceHelperFares: mergeTataAceHelperFares(doc?.tataAceHelperFares),
    vaygoOutstation: mergeVayGoOutstationFares(doc?.vaygoOutstation),
    packersMovers: mergePackersMoversFares(doc?.packersMovers),
    ecommerceShipping: mergeEcommerceShipping(doc?.ecommerceShipping),
    taxiRates: mergeTaxiRates(doc?.taxiRates),
    updatedBy: doc?.updatedBy,
    updatedAt: doc?.updatedAt instanceof Date ? doc.updatedAt.toISOString() : undefined,
  };
}
