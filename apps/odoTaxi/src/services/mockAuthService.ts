import { LoginInput, RegisterInput, UserProfile, VerifyOtpInput } from '@/types/auth';
import { ApiError, apiRequest } from './apiClient';
import { IAuthService } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockAuthService implements IAuthService {
  async requestOtp(input: LoginInput | RegisterInput): Promise<{ sent: boolean; demoHint: string }> {
    try {
      return await apiRequest<{ sent: boolean; demoHint: string }>('/api/odotaxi/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    } catch (err) {
      if (err instanceof Error && !err.message.toLowerCase().includes('failed to fetch')) {
        throw err;
      }
      await delay(350);
      return {
        sent: true,
        demoHint: '1234',
      };
    }
  }

  async registerPartner(input: RegisterInput): Promise<UserProfile> {
    const digits = input.phone.replace(/\D/g, '').slice(-10);
    const resp = await apiRequest<{
      success: boolean;
      data?: {
        accessToken?: string;
        partner: {
          partnerId: string;
          name: string;
          mobileNumber: string;
          email: string;
          vehicleType: string;
          vehicleModel?: string;
          vehicleNumber: string;
          commercialPermitNumber?: string;
          city: string;
          state: string;
          pincode: string;
          serviceAreas?: string[];
          kycStatus?: string;
          kycDocuments?: { drivingLicenseNumber?: string };
          createdAt?: string;
        };
      };
    }>('/api/v1/taxi-partners/register', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name?.trim(),
        mobileNumber: digits,
        email: input.email?.trim() || undefined,
        password: input.password,
        vehicleType: input.vehicleType || 'sedan',
        vehicleModel: input.vehicleModel?.trim() || undefined,
        vehicleNumber: input.plateNumber?.trim().toUpperCase(),
        drivingLicenseNumber: input.drivingLicenseNumber?.trim().toUpperCase(),
        commercialPermitNumber: input.commercialPermitNumber?.trim().toUpperCase() || undefined,
        city: input.city?.trim(),
        state: input.state?.trim(),
        pincode: input.pincode?.trim(),
        serviceAreas: input.serviceAreas?.trim() || undefined,
        lat: input.lat,
        lng: input.lng,
      }),
    });

    const p = resp.data?.partner;
    if (!p) {
      throw new Error('Registration failed. Please review your details.');
    }

    return {
      id: p.partnerId,
      role: 'partner',
      name: p.name,
      phone: p.mobileNumber,
      email: p.email,
      memberSince: (p.createdAt ? new Date(p.createdAt) : new Date()).toISOString().slice(0, 10),
      preferredPayment: 'upi',
      savedPlaces: [
        {
          id: 'sp-home',
          label: 'Home',
          locationId: 'loc-indiranagar',
          address: '100 Feet Road, Indiranagar, Bengaluru',
        },
        {
          id: 'sp-work',
          label: 'Work',
          locationId: 'loc-mgroad',
          address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru',
        },
      ],
      partnerDetails: {
        vehicleType: p.vehicleType,
        vehicleModel: p.vehicleModel || p.vehicleType,
        plateNumber: p.vehicleNumber,
        drivingLicenseNumber: p.kycDocuments?.drivingLicenseNumber || '',
        commercialPermitNumber: p.commercialPermitNumber || undefined,
        city: p.city,
        state: p.state,
        pincode: p.pincode,
        serviceAreas: Array.isArray(p.serviceAreas) ? p.serviceAreas.join(', ') : '',
        licenseStatus:
          p.kycStatus === 'verified' ? 'Verified (Demo)' : 'Pending KYC Review (Demo)',
      },
    };
  }

  async verifyOtp(input: VerifyOtpInput, pendingProfile?: Partial<UserProfile>): Promise<UserProfile> {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/odotaxi/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          ...input,
          name: input.name ?? pendingProfile?.name,
          email: input.email ?? pendingProfile?.email,
        }),
      });
      return res.user;
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 404 && err.status !== 405) {
        throw err;
      }
      if (input.role === 'partner' && err instanceof ApiError && err.status === 404) {
        throw err;
      }
      if (err instanceof Error && err.message.includes('4-digit')) {
        throw err;
      }
      await delay(400);
      if (!/^\d{4}$/.test(input.otp.trim())) {
        throw new Error('Please enter a valid 4-digit simulated OTP (e.g. 1234).');
      }

      const role = input.role === 'partner' ? 'partner' : 'user';
      return {
        id: `usr-${role}-01`,
        role,
        name:
          input.name?.trim() ||
          pendingProfile?.name?.trim() ||
          (role === 'partner' ? 'Raghavendra K. (Partner)' : 'Aarav Sharma'),
        phone: input.phone,
        email:
          input.email?.trim() ||
          pendingProfile?.email?.trim() ||
          (role === 'partner' ? 'partner.demo@odotaxi.demo' : 'aarav.sharma@odotaxi.demo'),
        memberSince: '2025-08-12',
        preferredPayment: 'upi',
        savedPlaces: [
          {
            id: 'sp-home',
            label: 'Home',
            locationId: 'loc-indiranagar',
            address: '100 Feet Road, Indiranagar, Bengaluru',
          },
          {
            id: 'sp-work',
            label: 'Work',
            locationId: 'loc-mgroad',
            address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru',
          },
        ],
        ...(role === 'partner'
          ? {
              partnerDetails: {
                vehicleType: input.vehicleType || 'sedan',
                vehicleModel: input.vehicleModel?.trim() || 'White Suzuki Swift Dzire',
                plateNumber: input.plateNumber?.trim().toUpperCase() || 'KA-03-MZ-4821',
                drivingLicenseNumber:
                  input.drivingLicenseNumber?.trim().toUpperCase() || 'KA03-2020-0099112',
                commercialPermitNumber: input.commercialPermitNumber?.trim().toUpperCase() || undefined,
                city: input.city?.trim() || 'Bengaluru',
                state: input.state?.trim() || 'Karnataka',
                pincode: input.pincode?.trim() || '560001',
                serviceAreas: input.serviceAreas?.trim() || 'Airport, MG Road, Indiranagar',
                licenseStatus: 'Pending KYC Review (Demo)',
              },
            }
          : {}),
      };
    }
  }
}

export const authService: IAuthService = new MockAuthService();
