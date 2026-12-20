import { RequestOtpInput, UserProfile, VerifyOtpInput } from '@/types/auth';
import { ApiError, apiRequest } from './apiClient';
import { IVaygoAuthService, ServiceResult } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class VaygoAuthService implements IVaygoAuthService {
  async requestOtp(
    input: RequestOtpInput,
  ): Promise<ServiceResult<{ sent: boolean; demoHint: string; role: string }>> {
    try {
      const res = await apiRequest<{ sent: boolean; demoHint: string; role: string }>(
        '/api/vaygo/auth/request-otp',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      );
      return { data: res, offlineFallback: false };
    } catch (err) {
      const isMissingBackend =
        (err instanceof ApiError && (err.status === 404 || err.status === 405)) ||
        (err instanceof Error && err.message.toLowerCase().includes('failed to fetch'));
      if (!isMissingBackend) {
        throw err;
      }
      await delay(300);
      return {
        data: { sent: true, demoHint: '1234', role: input.role },
        offlineFallback: true,
      };
    }
  }

  async verifyOtp(input: VerifyOtpInput): Promise<ServiceResult<UserProfile>> {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/vaygo/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res.user, offlineFallback: false };
    } catch (err) {
      if (err instanceof Error && err.message.includes('4-digit')) {
        throw err;
      }
      await delay(350);
      if (!/^\d{4}$/.test(input.otp.trim())) {
        throw new Error('Please enter a valid 4-digit simulated OTP (e.g. 1234).');
      }

      const profile: UserProfile = {
        id: `vgo-usr-${Date.now()}`,
        role: input.role,
        name:
          input.name?.trim() ||
          (input.role === 'partner' ? 'Mahesh Yadav (Partner)' : 'Rohan Verma'),
        phone: input.phone,
        email:
          input.email?.trim() ||
          (input.role === 'partner' ? 'partner.demo@vaygo.carrier' : 'rohan.verma@vaygo.carrier'),
        memberSince: '2025-09-10',
        preferredPayment: 'upi',
        savedAddresses: [
          {
            id: 'va-1',
            label: 'Warehouse',
            locationId: 'vloc-peenya',
            address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru',
          },
          {
            id: 'va-2',
            label: 'Office',
            locationId: 'vloc-koramangala',
            address: '80 Feet Road, Koramangala, Bengaluru',
          },
        ],
        ...(input.role === 'partner'
          ? {
              partnerDetails: {
                vehicleType: input.vehicleType || 'tata_ace',
                vehicleModel: input.vehicleModel?.trim() || 'Tata Ace Gold Diesel',
                plateNumber: input.plateNumber?.trim().toUpperCase() || 'KA-02-C-8841',
                drivingLicenseNumber:
                  input.drivingLicenseNumber?.trim().toUpperCase() || 'KA01-2020-0011223',
                commercialPermitNumber: input.commercialPermitNumber?.trim().toUpperCase() || undefined,
                city: input.city?.trim() || 'Bengaluru',
                state: input.state?.trim() || 'Karnataka',
                pincode: input.pincode?.trim() || '560001',
                servicePincodes: input.servicePincodes?.trim() || '560001, 560034',
                vaygoPreferences: input.vaygoPreferences ?? {
                  serviceScope: 'within_city',
                  packersMoversEnabled: false,
                },
                licenseStatus: 'Pending KYC Review (Demo)',
              },
            }
          : {}),
      };

      return { data: profile, offlineFallback: true };
    }
  }
}

export const vaygoAuthService: IVaygoAuthService = new VaygoAuthService();
