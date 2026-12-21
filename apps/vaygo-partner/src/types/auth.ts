export type UserRole = 'user' | 'partner';

export type VayGoPartnerVehicleType = 'mini_3w' | 'auto' | 'tata_ace' | 'truck';
export type VayGoTruckSubType =
  | 'pickup_8ft'
  | 'pickup_9ft'
  | 'tata_407'
  | 'truck_14ft'
  | 'truck_17ft'
  | 'truck_19ft'
  | 'truck_22ft';
export type ServiceAreaScope = 'within_city' | 'outstation' | 'both';
export type PackersMoversScope = 'within_city' | 'between_city' | 'both';
export type HelperServiceType = 'loading' | 'unloading' | 'both';

export interface SavedAddress {
  id: string;
  label: 'Warehouse' | 'Home' | 'Office' | 'Other';
  locationId: string;
  address: string;
}

export interface VayGoPartnerPreferences {
  truckSubType?: VayGoTruckSubType;
  serviceScope: ServiceAreaScope;
  helperConfig?: {
    withHelper: boolean;
    maxHelpers: number;
    serviceType?: HelperServiceType;
  };
  packersMoversEnabled: boolean;
  packersMoversScope?: PackersMoversScope;
}

export interface PartnerProfileDetails {
  vehicleType: VayGoPartnerVehicleType | string;
  vehicleModel: string;
  plateNumber: string;
  drivingLicenseNumber: string;
  commercialPermitNumber?: string;
  city: string;
  state: string;
  pincode: string;
  servicePincodes: string;
  vaygoPreferences?: VayGoPartnerPreferences;
  licenseStatus: 'Verified (Demo)' | 'Pending KYC Review (Demo)';
}

export interface UserProfile {
  id: string;
  role: UserRole;
  name: string;
  phone: string;
  email: string;
  memberSince: string;
  preferredPayment: 'upi' | 'card' | 'wallet' | 'cash';
  savedAddresses: SavedAddress[];
  partnerDetails?: PartnerProfileDetails;
}

export interface RequestOtpInput {
  phone: string;
  role: UserRole;
  mode: 'login' | 'register';
  name?: string;
  email?: string;
  password?: string;
  vehicleType?: VayGoPartnerVehicleType;
  vehicleModel?: string;
  plateNumber?: string;
  drivingLicenseNumber?: string;
  commercialPermitNumber?: string;
  city?: string;
  state?: string;
  pincode?: string;
  servicePincodes?: string;
  lat?: number;
  lng?: number;
  vaygoPreferences?: VayGoPartnerPreferences;
}

export interface VerifyOtpInput extends RequestOtpInput {
  otp: string;
}
