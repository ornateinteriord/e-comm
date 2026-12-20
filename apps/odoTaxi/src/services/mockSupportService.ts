import { SupportTicketInput, SupportTicketResponse } from '@/types/support';
import { apiRequest } from './apiClient';
import { ISupportService } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockSupportService implements ISupportService {
  async submitTicket(input: SupportTicketInput): Promise<SupportTicketResponse> {
    try {
      return await apiRequest<SupportTicketResponse>('/api/odotaxi/support', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    } catch {
      await delay(400);
      if (!input.subject.trim() || !input.description.trim()) {
        throw new Error('Subject and description are required.');
      }

      return {
        ticketId: `SUP-${Math.floor(100000 + Math.random() * 899999)}`,
        submittedAt: new Date().toISOString(),
        status: 'open',
        message: 'Simulated support ticket logged. No external helpdesk request was sent.',
      };
    }
  }
}

export const supportService: ISupportService = new MockSupportService();
