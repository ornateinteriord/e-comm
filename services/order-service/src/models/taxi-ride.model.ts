import mongoose, { Schema, Document } from 'mongoose';
import type {
  DeliveryGeoPoint,
  DeliveryStopLocation,
  PaymentStatus,
  TaxiRideStatus,
  TaxiVehicleRateConfig,
  TaxiVehicleType,
} from '@ornate/types';

export const TAXI_VEHICLE_KEYS: readonly TaxiVehicleType[] = [
  'auto',
  'bike_taxi',
  'hatchback',
  'sedan',
  'suv',
  'luxury',
] as const;

export const DEFAULT_TAXI_RATES: Record<TaxiVehicleType, TaxiVehicleRateConfig> = {
  bike_taxi: {
    vehicleType: 'bike_taxi',
    label: 'Bike Taxi',
    subtitle: 'Solo quick city ride',
    seats: 1,
    enabled: true,
    baseFarePaise: 2500,
    baseDistanceKm: 1.5,
    perKmPaise: 800,
    minFarePaise: 2500,
    gstPercent: 5,
    driverSharePercent: 80,
  },
  auto: {
    vehicleType: 'auto',
    label: 'Auto',
    subtitle: '3-seater everyday auto',
    seats: 3,
    enabled: true,
    baseFarePaise: 3500,
    baseDistanceKm: 1.5,
    perKmPaise: 1400,
    minFarePaise: 3500,
    gstPercent: 5,
    driverSharePercent: 82,
  },
  hatchback: {
    vehicleType: 'hatchback',
    label: 'Mini (Hatchback)',
    subtitle: 'Compact AC cab',
    seats: 4,
    enabled: true,
    baseFarePaise: 5900,
    baseDistanceKm: 2,
    perKmPaise: 1600,
    minFarePaise: 5900,
    gstPercent: 5,
    driverSharePercent: 80,
  },
  sedan: {
    vehicleType: 'sedan',
    label: 'Prime Sedan',
    subtitle: 'Spacious comfort sedan',
    seats: 4,
    enabled: true,
    baseFarePaise: 7900,
    baseDistanceKm: 2,
    perKmPaise: 1900,
    minFarePaise: 7900,
    gstPercent: 5,
    driverSharePercent: 80,
  },
  suv: {
    vehicleType: 'suv',
    label: 'Prime SUV',
    subtitle: '6–7 seater family & luggage',
    seats: 6,
    enabled: true,
    baseFarePaise: 11900,
    baseDistanceKm: 2,
    perKmPaise: 2500,
    minFarePaise: 11900,
    gstPercent: 5,
    driverSharePercent: 80,
  },
  luxury: {
    vehicleType: 'luxury',
    label: 'Executive Luxury',
    subtitle: 'Premium chauffeur saloon',
    seats: 4,
    enabled: true,
    baseFarePaise: 19900,
    baseDistanceKm: 3,
    perKmPaise: 3800,
    minFarePaise: 19900,
    gstPercent: 5,
    driverSharePercent: 78,
  },
};

export function mergeTaxiRates(
  raw?: Partial<Record<TaxiVehicleType, Partial<TaxiVehicleRateConfig>>> | null,
): Record<TaxiVehicleType, TaxiVehicleRateConfig> {
  const out = {} as Record<TaxiVehicleType, TaxiVehicleRateConfig>;
  for (const key of TAXI_VEHICLE_KEYS) {
    const base = DEFAULT_TAXI_RATES[key];
    const over = raw?.[key];
    out[key] = {
      ...base,
      ...(over || {}),
      vehicleType: key,
      baseFarePaise:
        typeof over?.baseFarePaise === 'number' && over.baseFarePaise >= 0
          ? Math.round(over.baseFarePaise)
          : base.baseFarePaise,
      baseDistanceKm:
        typeof over?.baseDistanceKm === 'number' && over.baseDistanceKm >= 0
          ? Number(over.baseDistanceKm)
          : base.baseDistanceKm,
      perKmPaise:
        typeof over?.perKmPaise === 'number' && over.perKmPaise >= 0
          ? Math.round(over.perKmPaise)
          : base.perKmPaise,
      minFarePaise:
        typeof over?.minFarePaise === 'number' && over.minFarePaise >= 0
          ? Math.round(over.minFarePaise)
          : base.minFarePaise,
      gstPercent:
        typeof over?.gstPercent === 'number' && over.gstPercent >= 0
          ? Number(over.gstPercent)
          : base.gstPercent,
      driverSharePercent:
        typeof over?.driverSharePercent === 'number' && over.driverSharePercent > 0 && over.driverSharePercent <= 100
          ? Number(over.driverSharePercent)
          : base.driverSharePercent,
    };
  }
  return out;
}

export function calculateTaxiFare(rate: TaxiVehicleRateConfig, distanceKm: number) {
  const safeKm = Math.max(0.5, Number(distanceKm || 1));
  const extraKm = Math.max(0, safeKm - rate.baseDistanceKm);
  const rawDist = Math.round(extraKm * rate.perKmPaise);
  const preTax = Math.max(rate.minFarePaise, rate.baseFarePaise + rawDist);
  const baseFarePaise = Math.min(preTax, rate.baseFarePaise);
  const distanceFarePaise = Math.max(0, preTax - baseFarePaise);
  const gstPaise = Math.round((preTax * rate.gstPercent) / 100);
  const totalFarePaise = preTax + gstPaise;
  const driverPayoutPaise = Math.max(1500, Math.round((preTax * rate.driverSharePercent) / 100));
  return { baseFarePaise, distanceFarePaise, gstPaise, totalFarePaise, driverPayoutPaise };
}

export interface ITaxiRide extends Document {
  rideCode: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  vehicleType: TaxiVehicleType;
  vehicleLabel: string;
  pickupLocation: DeliveryStopLocation;
  dropLocation: DeliveryStopLocation;
  distanceKm: number;
  estimatedDurationMin: number;
  pricing: {
    baseFarePaise: number;
    distanceFarePaise: number;
    gstPaise: number;
    grandTotalPaise: number;
    driverPayoutPaise: number;
  };
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  paymentReference?: string;
  gatewayOrderId?: string;
  status: TaxiRideStatus;
  startOtp: string;
  startOtpVerified: boolean;
  declinedPartnerIds: string[];
  driverDetails?: {
    partnerId: string;
    partnerMongoId: string;
    name: string;
    phone: string;
    vehicleType: TaxiVehicleType;
    vehicleModel?: string;
    vehicleNumber: string;
    rating: number;
    lastKnownLocation?: DeliveryGeoPoint;
    assignedAt?: string;
    acceptedAt?: string;
    arrivedAt?: string;
    startedAt?: string;
    completedAt?: string;
  };
  statusHistory: Array<{
    status: string;
    changedBy: string;
    changedAt: string;
    note?: string;
  }>;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const stopSchema = new Schema<DeliveryStopLocation>(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String },
    city: { type: String, required: true },
    state: { type: String },
    pincode: { type: String, required: true },
    lat: { type: Number },
    lng: { type: Number },
  },
  { _id: false },
);

const taxiRideSchema = new Schema<ITaxiRide>(
  {
    rideCode: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    vehicleType: { type: String, enum: [...TAXI_VEHICLE_KEYS], required: true, index: true },
    vehicleLabel: { type: String, required: true },
    pickupLocation: { type: stopSchema, required: true },
    dropLocation: { type: stopSchema, required: true },
    distanceKm: { type: Number, required: true },
    estimatedDurationMin: { type: Number, required: true },
    pricing: {
      baseFarePaise: { type: Number, required: true },
      distanceFarePaise: { type: Number, required: true },
      gstPaise: { type: Number, default: 0 },
      grandTotalPaise: { type: Number, required: true },
      driverPayoutPaise: { type: Number, required: true },
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
      index: true,
    },
    paymentMethod: { type: String, default: 'Razorpay' },
    paymentReference: { type: String },
    gatewayOrderId: { type: String },
    status: {
      type: String,
      enum: [
        'payment_pending',
        'searching_driver',
        'driver_assigned',
        'driver_accepted',
        'arrived_pickup',
        'in_progress',
        'completed',
        'cancelled',
      ],
      default: 'payment_pending',
      index: true,
    },
    startOtp: { type: String, required: true },
    startOtpVerified: { type: Boolean, default: false },
    declinedPartnerIds: { type: [String], default: [] },
    driverDetails: { type: Schema.Types.Mixed, default: undefined },
    statusHistory: [
      {
        status: { type: String, required: true },
        changedBy: { type: String, required: true },
        changedAt: { type: String, required: true },
        note: { type: String },
      },
    ],
    cancellationReason: { type: String },
    cancelledBy: { type: String },
    cancelledAt: { type: Date },
    completedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'taxi_rides',
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret._id ? String(ret._id) : ret.id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

taxiRideSchema.index({ userId: 1, createdAt: -1 });
taxiRideSchema.index({ 'driverDetails.partnerId': 1, status: 1 });
taxiRideSchema.index({ status: 1, createdAt: -1 });

export const TaxiRide = mongoose.model<ITaxiRide>('TaxiRide', taxiRideSchema, 'taxi_rides');
