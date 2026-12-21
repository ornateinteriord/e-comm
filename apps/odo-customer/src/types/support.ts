export interface FaqItem {
  id: string;
  category: 'Bookings' | 'Payments' | 'Safety' | 'Account';
  question: string;
  answer: string;
}

export interface SupportTicketInput {
  category: string;
  rideId?: string;
  subject: string;
  description: string;
}

export interface SupportTicketResponse {
  ticketId: string;
  submittedAt: string;
  status: 'open';
  message: string;
}
