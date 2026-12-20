import { LoginInput, RegisterInput, UserProfile, VerifyOtpInput } from '@/types/auth';
import { apiRequest } from './apiClient';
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
