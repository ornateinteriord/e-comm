export interface FaqItem {
  id: string;
  category: 'Shipments' | 'Payments' | 'Packers' | 'Partner';
  question: string;
  answer: string;
}

export interface SupportTicketInput {
  category: string;
  orderId?: string;
  subject: string;
  description: string;
}

export interface SupportTicketResponse {
  ticketId: string;
  submittedAt: string;
  status: 'open';
  message: string;
}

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

export interface EnterpriseLeadInput {
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  monthlyVolume: string;
  city: string;
}

export interface EnterpriseLeadResponse {
  leadId: string;
  submittedAt: string;
  message: string;
}
