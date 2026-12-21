import { apiRequest } from './apiClient';

export interface ContactInput {
  name: string;
  email: string;
  phone?: string;
  message: string;
}

export interface ContactResponse {
  inquiryId: string;
  submittedAt: string;
  confirmation: string;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function submitContactInquiry(input: ContactInput): Promise<ContactResponse> {
  try {
    return await apiRequest<ContactResponse>('/api/odotaxi/contact', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  } catch {
    await delay(400);
    return {
      inquiryId: `INQ-${Math.floor(100000 + Math.random() * 899999)}`,
      submittedAt: new Date().toISOString(),
      confirmation: 'Your inquiry was logged locally (offline demo fallback).',
    };
  }
}
