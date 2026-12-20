import { FaqItem } from '@/types/support';

export const MOCK_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Bookings',
    question: 'How does Schedule Ride work in ODOO TAXI?',
    answer:
      'Choose "Schedule Ride", pick a future date and time at least 15 minutes from now, and confirm your vehicle category. In this demo, scheduled rides appear immediately in your Ride History.',
  },
  {
    id: 'faq-2',
    category: 'Bookings',
    question: 'What is the difference between City, Rental, and Outstation?',
    answer:
      'City is for point-to-point urban trips, Rental gives you a dedicated cab and driver by hourly/km packages, and Outstation covers intercity one-way or round-trip travel.',
  },
  {
    id: 'faq-3',
    category: 'Payments',
    question: 'Are UPI, Card, or Wallet payments actually charged?',
    answer:
      'No. This is a frontend-only demonstration using mock payment selection. No real payment gateway or bank transaction is triggered.',
  },
  {
    id: 'faq-4',
    category: 'Safety',
    question: 'How is the 4-digit Ride PIN used?',
    answer:
      'Before your trip starts, you share the 4-digit Ride PIN shown on your booking card with your driver so both sides verify the correct vehicle and passenger.',
  },
  {
    id: 'faq-5',
    category: 'Account',
    question: 'What OTP should I enter on the Login / Register screen?',
    answer:
      'Any 4-digit code works—or click "Use Demo OTP (1234)" shown inside the simulated OTP box. No real SMS is sent.',
  },
];
