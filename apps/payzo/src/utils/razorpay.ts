import { httpClient } from '@/api/httpClient';
import { RechargeOrder } from '@/types/payzo';

export interface RazorpayInitData {
  gateway: 'razorpay';
  transactionId: string;
  payzoOrderId: string;
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  isMock?: boolean;
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function launchPayzoRazorpayCheckout(params: {
  payData: RazorpayInitData;
  description: string;
  onSuccess: (result: { orderId: string; order?: RechargeOrder | null; paymentReference?: string }) => void | Promise<void>;
  onError: (message: string) => void;
  onDismiss: () => void;
}): Promise<void> {
  const { payData, description, onSuccess, onError, onDismiss } = params;

  if (payData.isMock) {
    const verifyRes = await httpClient.post('/payments/verify', {
      razorpay_order_id: payData.razorpayOrderId || payData.orderId,
      razorpay_payment_id: `pay_local_${Date.now()}`,
      razorpay_signature: 'local_verified',
    });
    await onSuccess(verifyRes.data?.data);
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded) {
    throw new Error('Unable to load Razorpay Checkout. Check your internet connection.');
  }

  const rzpOrderId = payData.razorpayOrderId || payData.orderId;
  const keyId = payData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
  let settled = false;
  let pollTimer: number | null = null;
  let rzpInstance: { open: () => void; close?: () => void } | null = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const confirmServerVerified = async (paymentId?: string) => {
    if (settled) return;
    settled = true;
    stopPolling();
    try {
      rzpInstance?.close?.();
    } catch {
      // ignore close errors
    }
    try {
      const verifyRes = await httpClient.post('/payments/verify', {
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: paymentId || '',
        serverConfirmed: true,
      });
      await onSuccess(verifyRes.data?.data);
    } catch (err: unknown) {
      settled = false;
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Payment verification failed. Check Passbook for status.';
      onError(msg);
    }
  };

  const checkPaidOnServer = async (): Promise<{ paid: boolean; paymentId?: string }> => {
    if (!rzpOrderId) return { paid: false };
    try {
      const res = await httpClient.post('/payments/check-razorpay-status', {
        razorpayOrderId: rzpOrderId,
      });
      return {
        paid: Boolean(res.data?.data?.paid),
        paymentId: res.data?.data?.paymentId,
      };
    } catch {
      return { paid: false };
    }
  };

  const RazorpayCtor = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void; close?: () => void } }).Razorpay;
  const rzp = new RazorpayCtor({
    key: keyId,
    amount: payData.amount,
    currency: payData.currency || 'INR',
    name: 'Payzo',
    description,
    image: window.location.protocol === 'https:' ? `${window.location.origin}/payzo-icon.png` : undefined,
    order_id: rzpOrderId,
    prefill: {
      name: payData.customer?.name || '',
      email: payData.customer?.email || '',
      contact: payData.customer?.phone || '',
    },
    theme: { color: '#0B1B53' },
    handler: async (response: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      if (settled) return;
      settled = true;
      stopPolling();
      try {
        const verifyRes = await httpClient.post('/payments/verify', {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
        await onSuccess(verifyRes.data?.data);
      } catch (err: unknown) {
        settled = false;
        const msg =
          (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
            ?.message || 'Payment verification failed. Contact support with your payment ID.';
        onError(msg);
      }
    },
    modal: {
      ondismiss: () => {
        stopPolling();
        if (settled) return;
        void checkPaidOnServer().then((result) => {
          if (settled) return;
          if (result.paid) {
            void confirmServerVerified(result.paymentId);
          } else {
            onDismiss();
          }
        });
      },
    },
  });

  rzpInstance = rzp;
  rzp.open();

  if (rzpOrderId) {
    pollTimer = window.setInterval(() => {
      if (settled) {
        stopPolling();
        return;
      }
      void checkPaidOnServer().then((result) => {
        if (result.paid && !settled) {
          void confirmServerVerified(result.paymentId);
        }
      });
    }, 4000);
  }
}
