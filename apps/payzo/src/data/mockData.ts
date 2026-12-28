import { BillerOption, FaqItem, PayzoTransaction, RechargePlan } from '@/types/payzo';

export const OPERATORS = ['Jio', 'Airtel', 'Vi', 'BSNL'];
export const DTH_OPERATORS = ['Tata Play', 'Airtel Digital TV', 'Dish TV', 'Sun Direct'];
export const CIRCLES = ['Karnataka', 'Maharashtra', 'Delhi NCR', 'Tamil Nadu', 'Andhra Pradesh', 'Gujarat'];

export const RECHARGE_PLANS: RechargePlan[] = [
  { id: 'pl-1', operator: 'Jio', category: 'popular', amount: 299, validity: '28 Days', data: '1.5 GB/day', benefits: 'Unlimited Calls + 100 SMS/day' },
  { id: 'pl-2', operator: 'Jio', category: 'unlimited', amount: 349, validity: '28 Days', data: '2 GB/day', benefits: 'Unlimited 5G + JioCloud' },
  { id: 'pl-3', operator: 'Jio', category: 'data', amount: 175, validity: '28 Days', data: '10 GB', benefits: 'Data Add-on + OTT Pack' },
  { id: 'pl-4', operator: 'Jio', category: 'annual', amount: 3599, validity: '365 Days', data: '2.5 GB/day', benefits: 'Annual 5G Unlimited' },
  { id: 'pl-5', operator: 'Airtel', category: 'popular', amount: 349, validity: '28 Days', data: '1.5 GB/day', benefits: 'Unlimited Calls + Wynk' },
  { id: 'pl-6', operator: 'Airtel', category: 'unlimited', amount: 549, validity: '56 Days', data: '2 GB/day', benefits: 'Unlimited 5G + Xstream' },
  { id: 'pl-7', operator: 'Vi', category: 'popular', amount: 299, validity: '28 Days', data: '1.5 GB/day', benefits: 'Weekend Data Rollover' },
  { id: 'pl-8', operator: 'BSNL', category: 'popular', amount: 199, validity: '30 Days', data: '2 GB/day', benefits: 'Unlimited Voice + SMS' },
  { id: 'pl-9', operator: 'Tata Play', category: 'dth', amount: 360, validity: '30 Days', data: 'HD Pack', benefits: '185+ Channels + Sports' },
  { id: 'pl-10', operator: 'Airtel Digital TV', category: 'dth', amount: 315, validity: '30 Days', data: 'Family Pack', benefits: '160+ Regional & Entertainment' },
];

export const BILLERS: BillerOption[] = [
  { id: 'bil-bescom', category: 'electricity', name: 'BESCOM (Bengaluru)', sampleConsumerId: '1049283710' },
  { id: 'bil-msedcl', category: 'electricity', name: 'MSEDCL Mahavitaran', sampleConsumerId: '4490123881' },
  { id: 'bil-bwssb', category: 'water', name: 'BWSSB Water Supply', sampleConsumerId: 'WTR-883920' },
  { id: 'bil-igl', category: 'gas', name: 'Indraprastha Gas (IGL)', sampleConsumerId: 'IGL-204910' },
  { id: 'bil-act', category: 'broadband', name: 'ACT Fibernet', sampleConsumerId: 'ACT-992014' },
  { id: 'bil-jiofiber', category: 'broadband', name: 'JioFiber Postpaid', sampleConsumerId: 'JF-551029' },
  { id: 'bil-fastag', category: 'fastag', name: 'NHAI / ICICI FASTag', sampleConsumerId: 'KA03AB1234' },
  { id: 'bil-hdfc-cc', category: 'credit_card', name: 'HDFC Bank Credit Card', sampleConsumerId: '4321-XXXX-9910' },
];

export const INITIAL_TRANSACTIONS: PayzoTransaction[] = [
  {
    id: 'PZO-90412',
    type: 'recharge',
    categoryLabel: 'Mobile Prepaid',
    billerOrOperator: 'Jio · Karnataka',
    accountNumber: '9876543210',
    amount: 299,
    discount: 50,
    finalAmount: 249,
    paymentMethod: 'upi',
    status: 'success',
    createdAt: '2026-12-21T10:15:00.000Z',
    promoApplied: 'PAYZO50',
    isSimulated: true,
  },
  {
    id: 'PZO-90380',
    type: 'bill',
    categoryLabel: 'Electricity',
    billerOrOperator: 'BESCOM (Bengaluru)',
    accountNumber: '1049283710',
    amount: 1420,
    discount: 0,
    finalAmount: 1420,
    paymentMethod: 'wallet',
    status: 'success',
    createdAt: '2026-12-18T16:45:00.000Z',
    isSimulated: true,
  },
  {
    id: 'PZO-90215',
    type: 'bill',
    categoryLabel: 'FASTag',
    billerOrOperator: 'NHAI / ICICI FASTag',
    accountNumber: 'KA03AB1234',
    amount: 500,
    discount: 0,
    finalAmount: 500,
    paymentMethod: 'card',
    status: 'pending',
    createdAt: '2026-12-15T09:10:00.000Z',
    isSimulated: true,
  },
];

export const PAYZO_FAQS: FaqItem[] = [
  {
    id: 'pfaq-1',
    category: 'Recharge',
    question: 'Are mobile and DTH recharges real?',
    answer: 'No. Payzo is a simulated frontend + Express backend demo. No real telecom recharge or payment is triggered.',
  },
  {
    id: 'pfaq-2',
    category: 'Bills',
    question: 'How does Fetch Bill work?',
    answer: 'Enter your consumer number and click Fetch Bill to retrieve a simulated bill amount, customer name, and due date.',
  },
  {
    id: 'pfaq-3',
    category: 'Offers',
    question: 'How do I apply promo code PAYZO50?',
    answer: 'Enter PAYZO50 in the promo box on the Recharge or Bill Payment screen to get a simulated ₹50 cashback/discount.',
  },
  {
    id: 'pfaq-4',
    category: 'Account',
    question: 'What OTP should I enter to log in?',
    answer: 'Enter 1234 (or any 4 digits) on the simulated OTP screen.',
  },
];
