import { BILLERS } from '@/data/mockData';
import { FetchedBill, PaymentMethod, PayzoTransaction, PayzoUser } from '@/types/payzo';

const API_BASE = import.meta.env.VITE_PAYZO_API_URL || '';

async function apiRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const payzoService = {
  async fetchBill(billerId: string, consumerNumber: string): Promise<{ bill: FetchedBill; offlineFallback: boolean }> {
    try {
      const res = await apiRequest<{ bill: FetchedBill }>('/api/payzo/bills/fetch', {
        method: 'POST',
        body: JSON.stringify({ billerId, consumerNumber }),
      });
      return { bill: res.bill, offlineFallback: false };
    } catch {
      await delay(350);
      const biller = BILLERS.find((b) => b.id === billerId) ?? BILLERS[0];
      const seed = consumerNumber.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      return {
        bill: {
          billerId: biller.id,
          billerName: biller.name,
          category: biller.category,
          consumerNumber,
          customerName: 'Aarav Mehta (Offline Demo)',
          billDate: new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10),
          dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          amount: 350 + (seed % 2400),
          isSimulated: true,
        },
        offlineFallback: true,
      };
    }
  },

  async pay(payload: {
    type: 'recharge' | 'bill';
    categoryLabel: string;
    billerOrOperator: string;
    accountNumber: string;
    amount: number;
    paymentMethod: PaymentMethod;
    promoCode?: string;
  }): Promise<{ transaction: PayzoTransaction; offlineFallback: boolean }> {
    try {
      const res = await apiRequest<{ transaction: PayzoTransaction }>('/api/payzo/pay', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return { transaction: res.transaction, offlineFallback: false };
    } catch {
      await delay(450);
      const promoValid =
        payload.promoCode?.trim().toUpperCase() === 'PAYZO50' && payload.amount >= 100;
      const discount = promoValid ? 50 : 0;
      return {
        transaction: {
          id: `PZO-${Math.floor(10000 + Math.random() * 89999)}`,
          type: payload.type,
          categoryLabel: payload.categoryLabel,
          billerOrOperator: payload.billerOrOperator,
          accountNumber: payload.accountNumber,
          amount: payload.amount,
          discount,
          finalAmount: Math.max(1, payload.amount - discount),
          paymentMethod: payload.paymentMethod,
          status: 'success',
          createdAt: new Date().toISOString(),
          promoApplied: promoValid ? 'PAYZO50' : undefined,
          isSimulated: true,
        },
        offlineFallback: true,
      };
    }
  },

  async requestOtp(phone: string): Promise<{ sent: boolean; demoHint: string }> {
    try {
      return await apiRequest<{ sent: boolean; demoHint: string }>('/api/payzo/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
    } catch (err) {
      if (err instanceof Error && !err.message.toLowerCase().includes('failed to fetch')) throw err;
      await delay(300);
      return { sent: true, demoHint: '1234' };
    }
  },

  async verifyOtp(input: { phone: string; otp: string; name?: string; email?: string }): Promise<PayzoUser> {
    try {
      const res = await apiRequest<{ user: PayzoUser }>('/api/payzo/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.user;
    } catch (err) {
      if (err instanceof Error && err.message.includes('4-digit')) throw err;
      await delay(350);
      if (!/^\d{4}$/.test(input.otp.trim())) {
        throw new Error('Please enter a valid 4-digit simulated OTP (e.g. 1234).');
      }
      return {
        id: `pzo-usr-${Date.now()}`,
        name: input.name?.trim() || 'Aarav Mehta',
        phone: input.phone,
        email: input.email?.trim() || 'aarav.mehta@payzo.demo',
        walletBalance: 2450,
        preferredPayment: 'upi',
        savedBillers: [
          { id: 'sb-1', nickname: 'Home Electricity', category: 'electricity', billerOrOperator: 'BESCOM (Bengaluru)', accountNumber: '1049283710' },
          { id: 'sb-2', nickname: 'Primary Mobile', category: 'mobile', billerOrOperator: 'Jio', accountNumber: '9876543210' },
        ],
      };
    }
  },

  async submitSupport(input: { category: string; transactionId?: string; subject: string; description: string }) {
    try {
      return await apiRequest<{ ticketId: string; message: string }>('/api/payzo/support', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    } catch {
      await delay(350);
      return {
        ticketId: `PSUP-${Math.floor(100000 + Math.random() * 899999)}`,
        message: 'Simulated support ticket logged locally (offline demo fallback).',
      };
    }
  },
};
