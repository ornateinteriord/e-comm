import {
  ContactInput,
  ContactResponse,
  EnterpriseLeadInput,
  EnterpriseLeadResponse,
  SupportTicketInput,
  SupportTicketResponse,
} from '@/types/support';
import { apiRequest } from './apiClient';
import { IVaygoSupportService, ServiceResult } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class VaygoSupportService implements IVaygoSupportService {
  async submitTicket(input: SupportTicketInput): Promise<ServiceResult<SupportTicketResponse>> {
    try {
      const res = await apiRequest<SupportTicketResponse>('/api/vaygo/support', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res, offlineFallback: false };
    } catch {
      await delay(350);
      if (!input.subject.trim() || !input.description.trim()) {
        throw new Error('Subject and description are required.');
      }
      return {
        data: {
          ticketId: `VSUP-${Math.floor(100000 + Math.random() * 899999)}`,
          submittedAt: new Date().toISOString(),
          status: 'open',
          message: 'Simulated support ticket logged locally (offline demo fallback).',
        },
        offlineFallback: true,
      };
    }
  }

  async submitContact(input: ContactInput): Promise<ServiceResult<ContactResponse>> {
    try {
      const res = await apiRequest<ContactResponse>('/api/vaygo/contact', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res, offlineFallback: false };
    } catch {
      await delay(350);
      return {
        data: {
          inquiryId: `VINQ-${Math.floor(100000 + Math.random() * 899999)}`,
          submittedAt: new Date().toISOString(),
          confirmation: 'Inquiry logged locally (offline demo fallback).',
        },
        offlineFallback: true,
      };
    }
  }

  async submitEnterpriseLead(
    input: EnterpriseLeadInput,
  ): Promise<ServiceResult<EnterpriseLeadResponse>> {
    try {
      const res = await apiRequest<EnterpriseLeadResponse>('/api/vaygo/enterprise', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res, offlineFallback: false };
    } catch {
      await delay(350);
      return {
        data: {
          leadId: `ENT-${Math.floor(100000 + Math.random() * 899999)}`,
          submittedAt: new Date().toISOString(),
          message: 'Enterprise callback request logged locally (offline demo fallback).',
        },
        offlineFallback: true,
      };
    }
  }
}

export const vaygoSupportService: IVaygoSupportService = new VaygoSupportService();
