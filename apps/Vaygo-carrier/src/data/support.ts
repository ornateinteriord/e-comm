import { FaqItem } from '@/types/support';

export const VAYGO_FAQS: FaqItem[] = [
  {
    id: 'vfaq-1',
    category: 'Shipments',
    question: 'Which vehicle class should I pick for my goods weight?',
    answer:
      'Pick 3-Wheeler/Ape for up to 500 kg, Mini Truck/Tata Ace for up to 750 kg, 8ft Pickup for up to 1,200 kg, and 14ft/17ft Container Truck for 3,500+ kg freight.',
  },
  {
    id: 'vfaq-2',
    category: 'Shipments',
    question: 'Can I add an intermediate stop during pickup/drop?',
    answer:
      'Yes! On the Book Vehicle screen you can select an optional intermediate stop between your pickup and final drop location.',
  },
  {
    id: 'vfaq-3',
    category: 'Payments',
    question: 'Are UPI, Card, or VaygoWallet payments real?',
    answer:
      'No. Vaygo-carrier is a frontend demonstration with a mock/local backend. No real payment gateway or bank transfer is executed.',
  },
  {
    id: 'vfaq-4',
    category: 'Packers',
    question: 'How is the Packers & Movers estimate calculated?',
    answer:
      'Estimates factor in move size (1BHK to Office), floor numbers, lift availability, and Standard vs. Premium multi-layer packing.',
  },
  {
    id: 'vfaq-5',
    category: 'Partner',
    question: 'How do Customers and Partners log in with the same form?',
    answer:
      'On /login or /register, select either Customer or Partner / Driver in the unified form. The backend validates your role and returns the corresponding demo profile.',
  },
];
