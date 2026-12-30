export type RechargeMode = 'prepaid' | 'postpaid' | 'dth';

export type PayzoServiceCategory =
  | 'mobile_prepaid'
  | 'mobile_postpaid'
  | 'dth'
  | 'electricity'
  | 'water'
  | 'gas'
  | 'broadband'
  | 'fastag'
  | 'insurance'
  | 'google_play'
  | 'credit_card';

export type PayzoPaymentMethod = 'razorpay' | 'wallet';

export type PayzoOrderStatus =
  | 'AWAITING_PAYMENT'
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'DISPUTE_OPEN'
  | 'REFUNDED';

export interface ExtraFieldConfig {
  key: 'value1' | 'value2';
  label: string;
  placeholder: string;
  required: boolean;
  helperText?: string;
}

export interface OperatorCatalogItem {
  id: string;
  serviceCategory: PayzoServiceCategory;
  name: string;
  a1OperatorCode: string;
  planApiOperatorCode: string;
  requiresBillFetch: boolean;
  accountLabel: string;
  accountPlaceholder: string;
  minAmount: number;
  maxAmount: number;
  extraFields: ExtraFieldConfig[];
}

export interface CircleCatalogItem {
  code: string;
  a1CircleCode: string;
  planApiCircleCode: string;
  name: string;
}

export interface A1PlanItem {
  rs: number;
  validity: string;
  desc: string;
  category: string;
}

export interface DetectedOperatorResult {
  mobile: string;
  operator: string;
  opCode: string;
  circle: string;
  circleCode: string;
  a1CircleCode: string;
}

export interface DthInfoResult {
  vcNumber: string;
  customerName: string;
  registeredMobile?: string;
  balance?: string;
  nextRechargeDate?: string;
  monthlyPlan?: string;
  address?: string;
  pinCode?: string;
}

export interface BillFetchResult {
  customerName: string;
  dueAmount: number;
  dueDate: string;
  billNumber: string;
  billDate: string;
  balance?: string;
}

export interface SavedBiller {
  id: string;
  nickname: string;
  category: string;
  billerOrOperator: string;
  operatorCode?: string;
  circleCode?: string;
  accountNumber: string;
  extraParams?: Record<string, string>;
}

export interface PayzoUser {
  id: string;
  customerId: string;
  name: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  phone: string;
  role: 'customer';
  authSource: 'native' | 'eshopy';
  linkedEshopyCustomerId?: string | null;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
  avatar?: string | null;
  walletBalancePaise: number;
  walletBalance: number;
  preferredPayment: PayzoPaymentMethod;
  savedBillers: SavedBiller[];
}

export interface RechargeOrder {
  orderId: string;
  userId: string;
  orderType: 'recharge' | 'bill';
  serviceCategory: PayzoServiceCategory;
  categoryLabel: string;
  operatorCode: string;
  operatorName: string;
  circleCode: string;
  circleName?: string;
  accountNumber: string;
  extraParams?: { value1?: string; value2?: string };
  billFetchSnapshot?: {
    customerName?: string;
    dueAmount?: number;
    dueDate?: string;
    billNumber?: string;
    billDate?: string;
  };
  amountRupees: number;
  payableAmountPaise: number;
  paymentMethod: PayzoPaymentMethod;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentTransactionId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  a1Txid?: string;
  opid?: string;
  status: PayzoOrderStatus;
  failureReason?: string;
  providerMode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  isSandbox: boolean;
  settledAt?: string;
  createdAt: string;
}

export interface WalletLedgerEntry {
  ledgerId: string;
  txType: 'TOPUP' | 'DEBIT' | 'REFUND' | 'COMMISSION';
  amountPaise: number;
  balanceBeforePaise: number;
  balanceAfterPaise: number;
  referenceOrderId?: string;
  note: string;
  createdAt: string;
}

export interface PayzoDispute {
  disputeId: string;
  orderId: string;
  a1Txid?: string;
  a1DisputeId?: string;
  reason: string;
  status: 'open' | 'refunded' | 'not_accepted' | 'rejected';
  providerReply?: string;
  raisedAt: string;
  resolvedAt?: string;
}

export interface SupportTicket {
  ticketId: string;
  category: string;
  transactionId?: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface ProviderStatusSummary {
  a1TopupMode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  a1PlanMode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  a1TopupConfigured: boolean;
  a1PlanConfigured: boolean;
  razorpayConfigured: boolean;
}
