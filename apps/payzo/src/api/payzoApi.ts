import { httpClient } from '@/api/httpClient';
import {
  A1PlanItem,
  BillFetchResult,
  CircleCatalogItem,
  DetectedOperatorResult,
  DthInfoResult,
  OperatorCatalogItem,
  PayzoDispute,
  PayzoPaymentMethod,
  PayzoServiceCategory,
  PayzoUser,
  ProviderStatusSummary,
  RechargeOrder,
  SavedBiller,
  SupportTicket,
  WalletLedgerEntry,
} from '@/types/payzo';
import { RazorpayInitData } from '@/utils/razorpay';

export interface CreateOrderPayload {
  orderType: 'recharge' | 'bill';
  serviceCategory: PayzoServiceCategory;
  categoryLabel: string;
  operatorCode: string;
  circleCode?: string;
  circleName?: string;
  accountNumber: string;
  amountRupees: number;
  extraParams?: { value1?: string; value2?: string };
  billFetchSnapshot?: {
    customerName?: string;
    dueAmount?: number;
    dueDate?: string;
    billNumber?: string;
    billDate?: string;
  };
}

export const payzoApi = {
  // Catalog & Status
  async getProviderStatus(): Promise<ProviderStatusSummary> {
    const { data } = await httpClient.get('/provider/status');
    return data.data;
  },

  async getOperators(serviceCategory?: PayzoServiceCategory): Promise<OperatorCatalogItem[]> {
    const { data } = await httpClient.get('/catalog/operators', {
      params: serviceCategory ? { serviceCategory } : undefined,
    });
    return data.data.operators;
  },

  async getCircles(): Promise<CircleCatalogItem[]> {
    const { data } = await httpClient.get('/catalog/circles');
    return data.data.circles;
  },

  // Auth (Payzo Native + Login with E-Shopy)
  async register(input: {
    name: string;
    mobileNumber: string;
    email?: string;
    password: string;
    city?: string;
  }): Promise<{ accessToken: string; refreshToken: string; user: PayzoUser }> {
    const { data } = await httpClient.post('/auth/register', input);
    return data.data;
  },

  async login(input: {
    identifier: string;
    password: string;
  }): Promise<{ accessToken: string; refreshToken: string; user: PayzoUser }> {
    const { data } = await httpClient.post('/auth/login', input);
    return data.data;
  },

  async loginWithEshopy(input: {
    identifier: string;
    password: string;
  }): Promise<{ accessToken: string; refreshToken: string; user: PayzoUser }> {
    const { data } = await httpClient.post('/auth/login-eshopy', input);
    return data.data;
  },

  async getMe(): Promise<PayzoUser> {
    const { data } = await httpClient.get('/auth/me');
    return data.data.user;
  },

  async updateMe(patch: {
    name?: string;
    email?: string;
    city?: string;
    preferredPayment?: PayzoPaymentMethod;
  }): Promise<PayzoUser> {
    const { data } = await httpClient.patch('/auth/me', patch);
    return data.data.user;
  },

  async addSavedBiller(input: Omit<SavedBiller, 'id'>): Promise<{ biller: SavedBiller; user: PayzoUser }> {
    const { data } = await httpClient.post('/saved-billers', input);
    return data.data;
  },

  async removeSavedBiller(id: string): Promise<PayzoUser> {
    const { data } = await httpClient.delete(`/saved-billers/${id}`);
    return data.data.user;
  },

  // A1 Plan API Lookups
  async detectMobileOperator(mobile: string): Promise<DetectedOperatorResult> {
    const { data } = await httpClient.get('/lookup/mobile-operator', { params: { mobile } });
    return data.data;
  },

  async getMobilePlans(
    operatorCode: string,
    circleCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1PlanItem[]> }> {
    const { data } = await httpClient.get('/lookup/mobile-plans', {
      params: { operatorCode, circleCode },
    });
    return data.data;
  },

  async getMobileROffers(operatorCode: string, mobile: string): Promise<{ offers: A1PlanItem[] }> {
    const { data } = await httpClient.get('/lookup/roffer', { params: { operatorCode, mobile } });
    return data.data;
  },

  async detectDthOperator(vcNumber: string): Promise<{ operator: string; operatorCode: string }> {
    const { data } = await httpClient.get('/lookup/dth-operator', { params: { vcNumber } });
    return data.data;
  },

  async getDthInfo(operatorCode: string, vcNumber: string): Promise<DthInfoResult> {
    const { data } = await httpClient.get('/lookup/dth-info', { params: { operatorCode, vcNumber } });
    return data.data;
  },

  async getDthPlans(
    operatorCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1PlanItem[]> }> {
    const { data } = await httpClient.get('/lookup/dth-plans', { params: { operatorCode } });
    return data.data;
  },

  async fetchBill(input: {
    operatorCode: string;
    consumerNumber: string;
    value1?: string;
    value2?: string;
  }): Promise<{ operator: OperatorCatalogItem; bill: BillFetchResult; cached: boolean }> {
    const { data } = await httpClient.post('/bills/fetch', input);
    return data.data;
  },

  // Payments & Recharge Execution
  async createRazorpayOrder(payload: CreateOrderPayload): Promise<RazorpayInitData> {
    const { data } = await httpClient.post('/payments/create-order', payload);
    return data.data;
  },

  async createWalletTopupOrder(amountRupees: number): Promise<RazorpayInitData> {
    const { data } = await httpClient.post('/payments/wallet-topup', { amountRupees });
    return data.data;
  },

  async executeWalletOrder(payload: CreateOrderPayload): Promise<RechargeOrder> {
    const { data } = await httpClient.post('/orders/execute-wallet', payload);
    return data.data.order;
  },

  async getOrders(params?: { status?: string; orderType?: string }): Promise<RechargeOrder[]> {
    const { data } = await httpClient.get('/orders', { params });
    return data.data.orders;
  },

  async syncOrderStatus(orderId: string): Promise<RechargeOrder> {
    const { data } = await httpClient.post(`/orders/${orderId}/sync-status`);
    return data.data.order;
  },

  // Wallet
  async getWallet(): Promise<{ walletBalancePaise: number; walletBalance: number; ledger: WalletLedgerEntry[] }> {
    const { data } = await httpClient.get('/wallet');
    return data.data;
  },

  // Disputes
  async getDisputes(): Promise<PayzoDispute[]> {
    const { data } = await httpClient.get('/disputes');
    return data.data.disputes;
  },

  async raiseDispute(input: { orderId: string; reason: string }): Promise<PayzoDispute> {
    const { data } = await httpClient.post('/disputes', input);
    return data.data.dispute;
  },

  async syncDispute(orderId: string): Promise<PayzoDispute> {
    const { data } = await httpClient.get(`/disputes/${orderId}`);
    return data.data.dispute;
  },

  // Support
  async submitSupport(input: {
    category: string;
    transactionId?: string;
    subject: string;
    description: string;
  }): Promise<{ ticket: SupportTicket; message: string }> {
    const { data } = await httpClient.post('/support', input);
    return data.data;
  },

  async getSupportTickets(): Promise<SupportTicket[]> {
    const { data } = await httpClient.get('/support');
    return data.data.tickets;
  },
};
