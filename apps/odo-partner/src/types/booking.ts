export type TripType = 'city' | 'rental' | 'outstation';

export type VehicleId = 'bike' | 'auto' | 'mini' | 'sedan' | 'suv';

export type ScheduleMode = 'now' | 'later';

export type PaymentMethod = 'upi' | 'card' | 'wallet' | 'cash';

export type RideStatus =
  | 'searching'
  | 'driver_assigned'
  | 'arriving'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface MockLocation {
  id: string;
  name: string;
  area: string;
  address: string;
  category: 'hub' | 'airport' | 'transit' | 'business' | 'residential';
  /** Normalized SVG map coordinates (0-1000 x 0-620) */
  mapX: number;
  mapY: number;
}

export interface VehicleOption {
  id: VehicleId;
  name: string;
  tagline: string;
  capacity: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
  etaMins: number;
  features: string[];
  accentTag?: string;
}

export interface FareEstimate {
  vehicleId: VehicleId;
  distanceKm: number;
  durationMins: number;
  etaMins: number;
  baseFare: number;
  distanceFare: number;
  platformFee: number;
  discount: number;
  totalFare: number;
}

export interface RentalPackage {
  id: string;
  label: string;
  hours: number;
  includedKm: number;
  multiplier: number;
}

export interface OutstationRoute {
  id: string;
  destinationName: string;
  area: string;
  distanceKm: number;
  durationText: string;
  mapX: number;
  mapY: number;
}

export interface DriverInfo {
  id: string;
  name: string;
  rating: number;
  tripsCount: number;
  vehicleModel: string;
  plateNumber: string;
  phoneMasked: string;
}

export interface BookingRecord {
  id: string;
  tripType: TripType;
  pickup: MockLocation;
  drop: MockLocation;
  vehicle: VehicleOption;
  fare: FareEstimate;
  scheduleMode: ScheduleMode;
  scheduledAt?: string;
  rentalPackage?: RentalPackage;
  outstationRoundTrip?: boolean;
  paymentMethod: PaymentMethod;
  status: RideStatus;
  ridePin: string;
  driver: DriverInfo;
  createdAt: string;
  isSimulated: true;
}

export interface CreateBookingInput {
  tripType: TripType;
  pickup: MockLocation;
  drop: MockLocation;
  vehicle: VehicleOption;
  fare: FareEstimate;
  scheduleMode: ScheduleMode;
  scheduledAt?: string;
  rentalPackage?: RentalPackage;
  outstationRoundTrip?: boolean;
  paymentMethod: PaymentMethod;
}
