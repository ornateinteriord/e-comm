import mongoose, { Schema, Document } from 'mongoose';
import type {
  DeliveryAvailabilityStatus,
  DeliveryBankDetails,
  DeliveryGeoPoint,
  DeliveryKycDocuments,
  DeliveryKycStatus,
  DeliveryPartnerStatus,
  DeliveryVehicleType,
  VayGoPartnerPreferences,
} from '@ornate/types';

export const RIDER_VEHICLE_TYPES = ['two_wheeler_gear', 'two_wheeler_non_gear'] as const;
export const VAYGO_VEHICLE_TYPES = ['mini_3w', 'auto', 'tata_ace', 'truck'] as const;
export const VAYGO_TRUCK_SUB_TYPES = [
  'pickup_8ft',
  'pickup_9ft',
  'tata_407',
  'truck_14ft',
  'truck_17ft',
  'truck_19ft',
  'truck_22ft',
] as const;
export const LEGACY_VEHICLE_TYPES = [
  'bike',
  'scooter',
  'bicycle',
  'three_wheeler',
  'car',
  'van',
  'mini_truck',
] as const;
export const ALL_DB_VEHICLE_TYPES = [
  ...RIDER_VEHICLE_TYPES,
  ...VAYGO_VEHICLE_TYPES,
  ...VAYGO_TRUCK_SUB_TYPES,
  ...LEGACY_VEHICLE_TYPES,
] as const;

export interface IDeliveryPartner extends Document {
  partnerId: string;
  partnerProgram?: 'rider' | 'vaygo' | 'taxi';
  name: string;
  email: string;
  mobileNumber: string;
  passwordHash: string;
  role: 'delivery_partner' | 'taxi_partner';
  vehicleType: string;
  vehicleModel?: string;
  vehicleNumber: string;
  commercialPermitNumber?: string;
  vaygoPreferences?: VayGoPartnerPreferences;
  city: string;
  state: string;
  pincode: string;
  servicePincodes: string[];
  serviceAreas?: string[];
  status: DeliveryPartnerStatus;
  isActive: boolean;
  kycStatus: DeliveryKycStatus;
  kycRejectionReason?: string;
  kycVerifiedAt?: Date;
  availabilityStatus: DeliveryAvailabilityStatus | 'on_ride';
  currentLocation?: DeliveryGeoPoint;
  kycDocuments?: DeliveryKycDocuments & { permitUrl?: string };
  bankDetails?: DeliveryBankDetails;
  rating: number;
  totalDeliveries: number;
  totalTrips?: number;
  totalEarningsPaise: number;
  cashInHandPaise: number;
  referralCode?: string;
  referralName?: string;
  referralType?: string;
  activeSessionId?: string;
  activeDeviceId?: string;
  activeDeviceLabel?: string;
  activeSessionPlatform?: 'native' | 'web';
  activeSessionAt?: Date;
  lastActiveAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const geoPointSchema = new Schema<DeliveryGeoPoint>(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    formattedAddress: { type: String, trim: true },
    updatedAt: { type: String },
  },
  { _id: false },
);

const kycSchema = new Schema<DeliveryKycDocuments & { permitUrl?: string }>(
  {
    drivingLicenseNumber: { type: String, trim: true },
    drivingLicenseUrl: { type: String, trim: true },
    vehicleRcUrl: { type: String, trim: true },
    idProofUrl: { type: String, trim: true },
    profilePhotoUrl: { type: String, trim: true },
    permitUrl: { type: String, trim: true },
  },
  { _id: false },
);

const bankSchema = new Schema<DeliveryBankDetails>(
  {
    accountHolderName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifscCode: { type: String, trim: true, uppercase: true },
    upiId: { type: String, trim: true },
  },
  { _id: false },
);

const deliveryPartnerSchema = new Schema<IDeliveryPartner>(
  {
    partnerId: { type: String, required: true, unique: true, index: true },
    partnerProgram: {
      type: String,
      enum: ['rider', 'vaygo', 'taxi'],
      default: 'rider',
      index: true,
    },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    mobileNumber: { type: String, required: true, trim: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['delivery_partner', 'taxi_partner'],
      default: 'delivery_partner',
      index: true,
    },
    vehicleType: {
      type: String,
      enum: [...ALL_DB_VEHICLE_TYPES, 'bike_taxi', 'hatchback', 'sedan', 'suv', 'luxury'],
      default: 'two_wheeler_gear',
    },
    vehicleModel: { type: String, trim: true },
    vehicleNumber: { type: String, required: true, trim: true, uppercase: true },
    commercialPermitNumber: { type: String, trim: true, uppercase: true },
    vaygoPreferences: {
      type: new Schema(
        {
          truckSubType: { type: String, enum: [...VAYGO_TRUCK_SUB_TYPES], default: undefined },
          serviceScope: {
            type: String,
            enum: ['within_city', 'outstation', 'both'],
            default: 'within_city',
          },
          helperConfig: {
            type: new Schema(
              {
                withHelper: { type: Boolean, default: false },
                maxHelpers: { type: Number, default: 0, min: 0, max: 5 },
                serviceType: {
                  type: String,
                  enum: ['loading', 'unloading', 'both'],
                  default: undefined,
                },
              },
              { _id: false },
            ),
            default: undefined,
          },
          packersMoversEnabled: { type: Boolean, default: false },
          packersMoversScope: {
            type: String,
            enum: ['within_city', 'between_city', 'both'],
            default: undefined,
          },
        },
        { _id: false },
      ),
      default: undefined,
    },
    city: { type: String, required: true, trim: true, index: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true, index: true },
    servicePincodes: { type: [String], default: [], index: true },
    serviceAreas: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['pending_approval', 'active', 'suspended'],
      default: 'pending_approval',
      index: true,
    },
    isActive: { type: Boolean, default: false, index: true },
    kycStatus: {
      type: String,
      enum: ['unverified', 'submitted', 'verified', 'rejected'],
      default: 'unverified',
      index: true,
    },
    kycRejectionReason: { type: String, trim: true },
    kycVerifiedAt: { type: Date },
    availabilityStatus: {
      type: String,
      enum: ['offline', 'online', 'on_delivery', 'on_ride'],
      default: 'offline',
      index: true,
    },
    currentLocation: { type: geoPointSchema, default: undefined },
    kycDocuments: { type: kycSchema, default: {} },
    bankDetails: { type: bankSchema, default: {} },
    rating: { type: Number, default: 5.0, min: 0, max: 5 },
    totalDeliveries: { type: Number, default: 0, min: 0 },
    totalTrips: { type: Number, default: 0, min: 0 },
    totalEarningsPaise: { type: Number, default: 0, min: 0 },
    cashInHandPaise: { type: Number, default: 0, min: 0 },
    referralCode: { type: String, trim: true, index: true },
    referralName: { type: String, trim: true },
    referralType: { type: String, trim: true },
    activeSessionId: { type: String, trim: true, default: undefined },
    activeDeviceId: { type: String, trim: true, default: undefined },
    activeDeviceLabel: { type: String, trim: true, default: undefined },
    activeSessionPlatform: { type: String, enum: ['native', 'web'], default: undefined },
    activeSessionAt: { type: Date, default: null },
    lastActiveAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'delivery_partners',
    toJSON: {
      virtuals: true,
      transform: (doc, ret: Record<string, unknown>) => {
        ret.id = ret._id ? String(ret._id) : ret.id;
        ret.isKycComplete = isPartnerKycComplete(doc as unknown as IDeliveryPartner);
        ret.hasActiveSession = Boolean(ret.activeSessionId);
        delete ret.activeSessionId;
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

deliveryPartnerSchema.index({ status: 1, isActive: 1, kycStatus: 1, availabilityStatus: 1 });
deliveryPartnerSchema.index({ createdAt: -1 });
deliveryPartnerSchema.index({ vehicleType: 1 });
deliveryPartnerSchema.index({ status: 1, createdAt: -1 });
deliveryPartnerSchema.index({ kycStatus: 1, createdAt: -1 });
deliveryPartnerSchema.index({ availabilityStatus: 1, createdAt: -1 });
deliveryPartnerSchema.index({ vehicleType: 1, createdAt: -1 });
deliveryPartnerSchema.index({ partnerProgram: 1, vehicleType: 1, status: 1, isActive: 1 });
deliveryPartnerSchema.index({ partnerProgram: 1, 'vaygoPreferences.serviceScope': 1 });
deliveryPartnerSchema.index({ partnerProgram: 1, 'vaygoPreferences.packersMoversEnabled': 1 });

export function isPartnerKycComplete(partner: {
  vehicleType?: string;
  kycDocuments?: DeliveryKycDocuments;
}): boolean {
  const docs = partner.kycDocuments || {};
  const hasIdProof = Boolean(docs.idProofUrl && docs.idProofUrl.trim());
  // All Rider (two-wheeler gear/non-gear) and VayGo commercial vehicles require DL + RC + ID Proof.
  // Legacy bicycle exemption retained only so old records remain readable.
  if (partner.vehicleType === 'bicycle') {
    return hasIdProof;
  }
  return Boolean(
    hasIdProof &&
      docs.drivingLicenseNumber &&
      docs.drivingLicenseNumber.trim() &&
      docs.drivingLicenseUrl &&
      docs.drivingLicenseUrl.trim() &&
      docs.vehicleRcUrl &&
      docs.vehicleRcUrl.trim(),
  );
}

export const DeliveryPartner = mongoose.model<IDeliveryPartner>(
  'DeliveryPartner',
  deliveryPartnerSchema,
  'delivery_partners',
);

export async function generateNextPartnerId(): Promise<string> {
  const lastPartner = await DeliveryPartner.findOne({ partnerId: /^DLV\d+$/ })
    .sort({ createdAt: -1 })
    .select('partnerId');

  let maxNum = 0;
  if (lastPartner?.partnerId) {
    const match = lastPartner.partnerId.match(/^DLV(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
  }

  return `DLV${String(maxNum + 1).padStart(5, '0')}`;
}
