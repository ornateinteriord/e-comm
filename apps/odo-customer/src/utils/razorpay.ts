import { api } from '@/services/api';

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

function buildSquareLogoDataUrl(src: string, size = 160): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        const pad = 12;
        const maxW = size - pad * 2;
        const maxH = size - pad * 2;
        const ratio = Math.min(maxW / img.width, maxH / img.height);
        const w = img.width * ratio;
        const h = img.height * ratio;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

export async function launchTaxiRazorpayCheckout(params: {
  ride: {
    id?: string;
    _id?: string;
    rideCode: string;
    vehicleLabel: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    pricing: { grandTotalPaise: number };
  };
  onSuccess: (verifiedRide: any) => void | Promise<void>;
  onError: (msg: string) => void;
  onDismiss: () => void;
}): Promise<void> {
  const { ride, onSuccess, onError, onDismiss } = params;
  const rideId = ride.id || ride._id || ride.rideCode;

  const payRes = await api.post('/payments/create-order', {
    orderId: rideId,
    orderNumber: ride.rideCode,
    amount: ride.pricing.grandTotalPaise,
    customerName: ride.customerName,
    customerEmail: ride.customerEmail,
    customerPhone: ride.customerPhone,
    gateway: 'razorpay',
  });

  const payData = payRes.data?.data;
  if (!payData) {
    throw new Error('Could not initialize Razorpay checkout.');
  }

  if (payData.isMock) {
    const verifyRes = await api.post(`/taxi/rides/${rideId}/confirm-payment`, {
      razorpay_order_id: payData.gatewayOrderId || payData.orderId || `order_test_${Date.now()}`,
      razorpay_payment_id: `pay_test_${Date.now()}`,
      razorpay_signature: 'test_signature',
    });
    await onSuccess(verifyRes.data?.data);
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded) {
    throw new Error('Unable to load Razorpay checkout. Check your internet connection.');
  }

  const logoImage = await buildSquareLogoDataUrl(
    window.location.protocol === 'https:'
      ? `${window.location.origin}/odootaxi-icon.png`
      : '/odootaxi-icon.png',
  );

  const rzpOrderId = payData.orderId || payData.razorpayOrderId || payData.gatewayOrderId;
  const keyId = payData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
  let settled = false;
  let pollTimer: number | null = null;
  let rzpInstance: any = null;

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const confirmServerVerified = async (paymentId?: string) => {
    if (settled) return true;
    settled = true;
    stopPolling();
    try {
      rzpInstance?.close?.();
    } catch {
      // ignore
    }
    try {
      const verifyRes = await api.post(`/taxi/rides/${rideId}/confirm-payment`, {
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: paymentId || '',
      });
      await onSuccess(verifyRes.data?.data);
      return true;
    } catch (err: any) {
      settled = false;
      onError(
        err?.response?.data?.error?.message ||
          'Payment received, but confirmation failed. Check My Rides or contact support.',
      );
      return false;
    }
  };

  const checkPaidOnServer = async (): Promise<{ paid: boolean; paymentId?: string }> => {
    if (!rzpOrderId) return { paid: false };
    try {
      const statusRes = await api.post('/payments/check-razorpay-status', {
        razorpayOrderId: rzpOrderId,
      });
      return {
        paid: Boolean(statusRes.data?.data?.paid),
        paymentId: statusRes.data?.data?.paymentId,
      };
    } catch {
      return { paid: false };
    }
  };

  const rzp = new (window as any).Razorpay({
    key: keyId,
    amount: payData.amount,
    currency: payData.currency || 'INR',
    name: 'ODOO Taxi',
    image: logoImage,
    description: `Ride #${ride.rideCode} (${ride.vehicleLabel})`,
    order_id: rzpOrderId,
    prefill: {
      name: ride.customerName,
      email: ride.customerEmail,
      contact: ride.customerPhone,
    },
    theme: { color: '#FF8509' },
    handler: async (response: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      if (settled) return;
      settled = true;
      stopPolling();
      try {
        const verifyRes = await api.post(`/taxi/rides/${rideId}/confirm-payment`, {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
        await onSuccess(verifyRes.data?.data);
      } catch (err: any) {
        settled = false;
        onError(
          err?.response?.data?.error?.message ||
            'Payment verification failed. Contact support with your payment ID.',
        );
      }
    },
    modal: {
      ondismiss: () => {
        stopPolling();
        if (settled) return;
        // Verify with Razorpay server BEFORE cancelling so paid UPI QR orders are never lost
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

  // Fallback server-side poller (handles Brave Shields / AdBlock blocking Razorpay iframe callbacks)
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
