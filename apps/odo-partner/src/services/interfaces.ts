import {
  BookingRecord,
  CreateBookingInput,
  FareEstimate,
  MockLocation,
  RentalPackage,
  RideStatus,
  TripType,
} from '@/types/booking';
import { LoginInput, RegisterInput, UserProfile, VerifyOtpInput } from '@/types/auth';
import { SupportTicketInput, SupportTicketResponse } from '@/types/support';

export interface IBookingService {
  searchLocations(query: string): Promise<MockLocation[]>;
  estimateFares(params: {
    tripType: TripType;
    pickup: MockLocation;
    drop: MockLocation;
    rentalPackage?: RentalPackage;
    outstationRoundTrip?: boolean;
    promoCode?: string;
  }): Promise<FareEstimate[]>;
  createBooking(input: CreateBookingInput): Promise<BookingRecord>;
  updateRideStatus(bookingId: string, status: RideStatus): Promise<BookingRecord | null>;
}

export interface IAuthService {
  requestOtp(input: LoginInput | RegisterInput): Promise<{ sent: boolean; demoHint: string }>;
  verifyOtp(input: VerifyOtpInput, pendingProfile?: Partial<UserProfile>): Promise<UserProfile>;
  registerPartner(input: RegisterInput): Promise<UserProfile>;
}

export interface ISupportService {
  submitTicket(input: SupportTicketInput): Promise<SupportTicketResponse>;
}
