import {
  CarrierLocation,
  CreateShipmentInput,
  FareEstimate,
  PackersQuoteInput,
  PackersQuoteResponse,
  ServiceType,
  ShipmentBooking,
  ShipmentStatus,
} from '@/types/booking';
import { RequestOtpInput, UserProfile, VerifyOtpInput } from '@/types/auth';
import {
  ContactInput,
  ContactResponse,
  EnterpriseLeadInput,
  EnterpriseLeadResponse,
  SupportTicketInput,
  SupportTicketResponse,
} from '@/types/support';

export interface ServiceResult<T> {
  data: T;
  offlineFallback: boolean;
}

export interface IVaygoBookingService {
  searchLocations(query: string): Promise<ServiceResult<CarrierLocation[]>>;
  estimateFares(params: {
    serviceType: ServiceType;
    pickup: CarrierLocation;
    drop: CarrierLocation;
    intermediateStop?: CarrierLocation | null;
    helperRequired: boolean;
    protectionCover: boolean;
    promoCode?: string;
  }): Promise<ServiceResult<FareEstimate[]>>;
  createBooking(input: CreateShipmentInput): Promise<ServiceResult<ShipmentBooking>>;
  updateStatus(bookingId: string, status: ShipmentStatus): Promise<ServiceResult<ShipmentBooking | null>>;
  requestPackersQuote(input: PackersQuoteInput): Promise<ServiceResult<PackersQuoteResponse>>;
}

export interface IVaygoAuthService {
  requestOtp(input: RequestOtpInput): Promise<ServiceResult<{ sent: boolean; demoHint: string; role: string }>>;
  verifyOtp(input: VerifyOtpInput): Promise<ServiceResult<UserProfile>>;
  registerPartner(input: Omit<RequestOtpInput, 'mode' | 'role'>): Promise<ServiceResult<UserProfile>>;
}

export interface IVaygoSupportService {
  submitTicket(input: SupportTicketInput): Promise<ServiceResult<SupportTicketResponse>>;
  submitContact(input: ContactInput): Promise<ServiceResult<ContactResponse>>;
  submitEnterpriseLead(input: EnterpriseLeadInput): Promise<ServiceResult<EnterpriseLeadResponse>>;
}
