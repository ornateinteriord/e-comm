export type RechargeMode = 'prepaid' | 'postpaid' | 'dth';

export type BillCategory =
  | 'electricity'
  | 'water'
  | 'gas'
  | 'broadband'
  | 'fastag'
  | 'credit_card';

export type PaymentMethod = 'upi' | 'card' | 'wallet';

export type TransactionStatus = 'success' | 'pending' | 'failed';

export interface RechargePlan {
  id: string;
  operator: string;
  category: 'popular' | 'data' | 'unlimited' | 'annual' | 'dth';
  amount: number;
  validity: string;
  data: string;
  benefits: string;
}

export interface BillerOption {
  id: string;
  category: BillCategory;
  name: string;
  sampleConsumerId: string;
}

export interface FetchedBill {
  billerId: string;
  billerName: string;
  category: BillCategory;
  consumerNumber: string;
  customerName: string;
  billDate: string;
  dueDate: string;
  amount: number;
  isSimulated: true;
}

export interface PayzoTransaction {
  id: string;
  type: 'recharge' | 'bill';
  categoryLabel: string;
  billerOrOperator: string;
  accountNumber: string;
  amount: number;
  discount: number;
  finalAmount: number;
  paymentMethod: PaymentMethod;
  status: TransactionStatus;
  createdAt: string;
  promoApplied?: string;
  isSimulated: true;
}

export interface SavedBiller {
  id: string;
  nickname: string;
  category: string;
  billerOrOperator: string;
  accountNumber: string;
}

export interface PayzoUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  walletBalance: number;
  preferredPayment: PaymentMethod;
  savedBillers: SavedBiller[];
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}
