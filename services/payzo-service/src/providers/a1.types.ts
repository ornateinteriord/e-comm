export type A1TransactionStatus = 'Success' | 'Pending' | 'Failure';
export type A1DisputeStatus = 'open' | 'refunded' | 'not_accepted' | 'rejected';

export interface A1RechargeRequest {
  operatorCode: string;
  circleCode: string;
  number: string;
  amount: number;
  orderId: string;
  value1?: string;
  value2?: string;
}

export interface A1RechargeResponse {
  txid: string;
  status: A1TransactionStatus;
  opid?: string;
  number: string;
  amount: string;
  orderid: string;
  message?: string;
  raw?: Record<string, unknown>;
}

export interface A1DisputeRaiseResponse {
  disputeId: string;
  txid?: string;
  orderid?: string;
  disputeStatus: A1DisputeStatus;
  rechargeStatus?: A1TransactionStatus;
  providerReply?: string;
  raw?: Record<string, unknown>;
}

export interface A1OperatorCircleResult {
  mobile: string;
  operator: string;
  opCode: string;
  circle: string;
  circleCode: string;
  a1CircleCode: string;
}

export interface A1MobilePlanItem {
  rs: number;
  validity: string;
  desc: string;
  category: string;
}

export interface A1DthInfoResult {
  vcNumber: string;
  customerName: string;
  registeredMobile?: string;
  balance?: string;
  nextRechargeDate?: string;
  monthlyPlan?: string;
  address?: string;
  pinCode?: string;
}

export interface A1BillFetchResult {
  customerName: string;
  dueAmount: number;
  dueDate: string;
  billNumber: string;
  billDate: string;
  balance?: string;
}

export interface IA1TopupProvider {
  readonly mode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  executeRechargeOrBill(req: A1RechargeRequest): Promise<A1RechargeResponse>;
  checkStatus(orderId: string): Promise<A1RechargeResponse>;
  getWalletBalance(): Promise<{ balance: number; isSandbox: boolean }>;
  raiseDispute(params: { txid?: string; orderId: string; reason: string }): Promise<A1DisputeRaiseResponse>;
  checkDispute(params: { disputeId?: string; txid?: string; orderId?: string }): Promise<A1DisputeRaiseResponse>;
}

export interface IA1PlanProvider {
  readonly mode: 'local_sandbox' | 'a1_sandbox' | 'a1_live';
  operatorCircleFetch(mobile: string): Promise<A1OperatorCircleResult>;
  planFetch(operatorCode: string, circleCode: string): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }>;
  rofferCheck(operatorCode: string, mobile: string): Promise<{ offers: A1MobilePlanItem[] }>;
  dthOperatorCheck(vcNumber: string): Promise<{ operator: string; operatorCode: string }>;
  dthInfoCheck(operatorCode: string, vcNumber: string): Promise<A1DthInfoResult>;
  dthPlanFetch(operatorCode: string): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }>;
  billFetch(params: {
    category: 'electricity' | 'mobile_postpaid' | 'fastag' | 'gas' | 'water' | 'broadband' | 'insurance' | 'credit_card';
    operatorCode: string;
    consumerNumber: string;
    value1?: string;
    value2?: string;
  }): Promise<A1BillFetchResult>;
}
