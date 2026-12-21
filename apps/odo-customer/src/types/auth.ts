export type UserRole = 'user' | 'partner';

export type TaxiPartnerVehicleType =
  | 'auto'
  | 'bike_taxi'
  | 'hatchback'
  | 'sedan'
  | 'suv'
  | 'luxury';

export interface SavedPlace {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  locationId: string;
  address: string;
}

export interface TaxiPartnerDetails {
  vehicleType: TaxiPartnerVehicleType | string;
  vehicleModel: string;
  plateNumber: string;
  drivingLicenseNumber: string;
  commercialPermitNumber?: string;
  city: string;
  state: string;
  pincode: string;
  serviceAreas: string;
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
  savedPlaces: SavedPlace[];
  partnerDetails?: TaxiPartnerDetails;
}

export interface LoginInput {
  phone: string;
  role?: UserRole;
  mode?: 'login' | 'register';
}

export interface RegisterInput {
  name: string;
  phone: string;
  email?: string;
  password?: string;
  role?: UserRole;
  mode?: 'login' | 'register';
  vehicleType?: TaxiPartnerVehicleType;
  vehicleModel?: string;
  plateNumber?: string;
  drivingLicenseNumber?: string;
  commercialPermitNumber?: string;
  city?: string;
  state?: string;
  pincode?: string;
  serviceAreas?: string;
  lat?: number;
  lng?: number;
}

export interface VerifyOtpInput {
  phone: string;
  otp: string;
  role?: UserRole;
  mode?: 'login' | 'register';
  name?: string;
  email?: string;
  vehicleType?: TaxiPartnerVehicleType;
  vehicleModel?: string;
  plateNumber?: string;
  drivingLicenseNumber?: string;
  commercialPermitNumber?: string;
  city?: string;
  state?: string;
  pincode?: string;
  serviceAreas?: string;
}
