export type ServiceType = 'intracity' | 'intercity' | 'packers';

export type VehicleClassId = 'three_wheeler' | 'mini_truck' | 'pickup_8ft' | 'container_14ft';

export type ScheduleMode = 'now' | 'later';

export type PaymentMethod = 'upi' | 'card' | 'wallet' | 'cash';

export type ShipmentStatus =
  | 'searching'
  | 'partner_assigned'
  | 'arriving'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';

export interface CarrierLocation {
  id: string;
  city: string;
  name: string;
  area: string;
  address: string;
  category: 'warehouse' | 'hub' | 'market' | 'industrial' | 'residential';
  mapX: number;
  mapY: number;
}

export interface CarrierVehicle {
  id: VehicleClassId;
  name: string;
  payloadLabel: string;
  dimensions: string;
  tagline: string;
  baseFare: number;
  perKmRate: number;
  etaMins: number;
  helperFee: number;
  accentTag?: string;
}

export interface FareEstimate {
  vehicleId: VehicleClassId;
  distanceKm: number;
  durationMins: number;
  etaMins: number;
  baseFare: number;
  distanceFare: number;
  helperCharge: number;
  protectionFee: number;
  platformFee: number;
  discount: number;
  totalFare: number;
}

export interface PartnerDriver {
  id: string;
  name: string;
  rating: number;
  deliveriesCount: number;
  vehicleModel: string;
  plateNumber: string;
  phoneMasked: string;
}

export interface ShipmentBooking {
  id: string;
  serviceType: ServiceType;
  pickup: CarrierLocation;
  drop: CarrierLocation;
  intermediateStop?: CarrierLocation | null;
  goodsType: string;
  goodsWeightKg: number;
  helperRequired: boolean;
  protectionCover: boolean;
  vehicle: CarrierVehicle;
  fare: FareEstimate;
  scheduleMode: ScheduleMode;
  scheduledAt?: string;
  paymentMethod: PaymentMethod;
  status: ShipmentStatus;
  pickupPin: string;
  partner: PartnerDriver;
  createdAt: string;
  isSimulated: true;
}

export interface CreateShipmentInput {
  serviceType: ServiceType;
  pickup: CarrierLocation;
  drop: CarrierLocation;
  intermediateStop?: CarrierLocation | null;
  goodsType: string;
  goodsWeightKg: number;
  helperRequired: boolean;
  protectionCover: boolean;
  vehicle: CarrierVehicle;
  fare: FareEstimate;
  scheduleMode: ScheduleMode;
  scheduledAt?: string;
  paymentMethod: PaymentMethod;
}

export interface PackersQuoteInput {
  city: string;
  moveSize: '1BHK' | '2BHK' | '3BHK' | 'Villa' | 'Office';
  pickupFloor: number;
  dropFloor: number;
  hasLiftPickup: boolean;
  hasLiftDrop: boolean;
  packingTier: 'standard' | 'premium';
  moveDate: string;
  phone: string;
}

export interface PackersQuoteResponse {
  quoteId: string;
  estimatedMin: number;
  estimatedMax: number;
  assignedCrewSize: number;
  recommendedTruck: string;
  message: string;
}
