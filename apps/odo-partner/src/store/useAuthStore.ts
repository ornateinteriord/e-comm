import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TaxiRole = 'customer' | 'partner';

export interface CustomerProfile {
  id: string;
  customerId?: string;
  referralSelfCode?: string;
  authSource?: 'native' | 'eshopy';
  linkedEshopyCustomerId?: string | null;
  referralCode?: string | null;
  referralName?: string | null;
  referralType?: string | null;
  name: string;
  email?: string;
  phone?: string;
  mobileNumber?: string;
  city?: string;
  role: string;
}

export interface PartnerGeoPoint {
  lat: number;
  lng: number;
  formattedAddress?: string;
  updatedAt?: string;
}

export interface TaxiPartnerProfile {
  id?: string;
  _id?: string;
  partnerId: string;
  name: string;
  email?: string;
  mobileNumber: string;
  vehicleType: string;
  vehicleModel?: string;
  vehicleNumber: string;
  city?: string;
  state?: string;
  pincode?: string;
  status: string;
  isActive: boolean;
  kycStatus: string;
  isKycComplete?: boolean;
  availabilityStatus?: 'offline' | 'online' | 'on_ride';
  rating?: number;
  totalTrips?: number;
  totalEarningsPaise?: number;
  currentLocation?: PartnerGeoPoint;
  kycDocuments?: Record<string, string>;
}

interface AuthState {
  role: TaxiRole | null;
  accessToken: string | null;
  refreshToken: string | null;
  user: CustomerProfile | null;
  partner: TaxiPartnerProfile | null;
  setCustomerSession: (payload: { accessToken: string; refreshToken?: string; user: CustomerProfile }) => void;
  setPartnerSession: (payload: { accessToken: string; refreshToken?: string; partner: TaxiPartnerProfile }) => void;
  setTokens: (accessToken: string, refreshToken?: string) => void;
  updatePartner: (patch: Partial<TaxiPartnerProfile>) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      role: null,
      accessToken: null,
      refreshToken: null,
      user: null,
      partner: null,
      setCustomerSession: ({ accessToken, refreshToken, user }) =>
        set({
          role: 'customer',
          accessToken,
          refreshToken: refreshToken || null,
          user,
          partner: null,
        }),
      setPartnerSession: ({ accessToken, refreshToken, partner }) =>
        set({
          role: 'partner',
          accessToken,
          refreshToken: refreshToken || null,
          user: null,
          partner,
        }),
      setTokens: (accessToken, refreshToken) =>
        set((state) => ({
          accessToken,
          refreshToken: refreshToken || state.refreshToken,
        })),
      updatePartner: (patch) =>
        set((state) => ({
          partner: state.partner ? { ...state.partner, ...patch } : (patch as TaxiPartnerProfile),
        })),
      clearAuth: () =>
        set({
          role: null,
          accessToken: null,
          refreshToken: null,
          user: null,
          partner: null,
        }),
    }),
    {
      name: 'odotaxi-auth-v2',
    },
  ),
);
