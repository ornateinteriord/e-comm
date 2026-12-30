import { PayzoServiceCategory } from '@/types/payzo';

export interface BillCategoryMeta {
  value: PayzoServiceCategory;
  label: string;
}

export const BILL_CATEGORIES: BillCategoryMeta[] = [
  { value: 'electricity', label: 'Electricity' },
  { value: 'water', label: 'Water' },
  { value: 'gas', label: 'Piped Gas' },
  { value: 'broadband', label: 'Broadband' },
  { value: 'fastag', label: 'FASTag' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'google_play', label: 'Google Play' },
];

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export const PAYZO_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Recharge',
    question: 'What happens if my recharge status shows Pending?',
    answer:
      'Operators occasionally take up to a minute to confirm a recharge. Do not pay twice—use the Sync Status button in Passbook or wait for our automatic reconciliation to update it to Success or auto-refund your wallet.',
  },
  {
    id: 'faq-2',
    category: 'Bills',
    question: 'How does utility bill fetch work?',
    answer:
      'Select your electricity, gas, water, or FASTag biller, enter your consumer or vehicle number (plus any required billing unit/cycle), and click Fetch Bill to retrieve the live due amount and due date before paying.',
  },
  {
    id: 'faq-3',
    category: 'Payments',
    question: 'How are failed transactions refunded?',
    answer:
      'If a recharge or bill payment fails after Razorpay capture or wallet debit, the paid amount is automatically credited back to your Payzo Wallet ledger for instant reuse.',
  },
  {
    id: 'faq-4',
    category: 'Account',
    question: 'Can I sign in with my E-Shopy account?',
    answer:
      'Yes. Click "Login with E-Shopy Account" on the login page to authenticate with your E-Shopy credentials and create your synced Payzo profile.',
  },
  {
    id: 'faq-5',
    category: 'Disputes',
    question: 'What if a recharge shows Success but was not received?',
    answer:
      'Within 10 days of the transaction, open Passbook and click Raise Dispute on the transaction. We submit the complaint with the operator reference ID (OPID) for resolution.',
  },
];
