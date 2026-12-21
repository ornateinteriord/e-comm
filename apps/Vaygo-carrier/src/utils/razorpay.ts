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

export async function launchVayGoRazorpayCheckout(params: {
  booking: {
    id?: string;
    _id?: string;
    bookingCode: string;
    vehicleLabel: string;
    pickupLocation: { name: string; phone: string };
    pricing: { gatewayAmountPaise: number; grandTotalPaise: number };
  };
  userEmail?: string;
  onSuccess: (verifiedOrder: any) => void | Promise<void>;
  onError: (msg: string) => void;
  onDismiss: () => void;
}): Promise<void> {
  const { booking, userEmail, onSuccess, onError, onDismiss } = params;
  const bookingId = booking.id || booking._id || booking.bookingCode;
  const amount = booking.pricing.gatewayAmountPaise || booking.pricing.grandTotalPaise;
  const customerEmail = userEmail || `${booking.pickupLocation.phone}@customer.vaygo.biz`;

  const payRes = await api.post('/payments/create-order', {
    orderId: bookingId,
    orderNumber: booking.bookingCode,
    amount,
    customerName: booking.pickupLocation.name,
    customerEmail,
    customerPhone: booking.pickupLocation.phone,
    gateway: 'razorpay',
  });

  const payData = payRes.data?.data;
  if (!payData) {
    throw new Error('Could not initialize Razorpay checkout.');
  }

  // Handle test/mock payment gateway cleanly without loading external modal
  if (payData.isMock) {
    const verifyRes = await api.post(`/carrier/orders/${bookingId}/confirm-payment`, {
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
      ? `${window.location.origin}/vaygo-logo.png`
      : '/vaygo-logo.png',
  );

  const keyId = payData.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
  const rzp = new (window as any).Razorpay({
    key: keyId,
    amount: payData.amount,
    currency: payData.currency || 'INR',
    name: 'VayGo Logistics',
    image: logoImage,
    description: `Booking #${booking.bookingCode} (${booking.vehicleLabel})`,
    order_id: payData.orderId || payData.razorpayOrderId || payData.gatewayOrderId,
    prefill: {
      name: booking.pickupLocation.name,
      email: customerEmail,
      contact: booking.pickupLocation.phone,
    },
    theme: { color: '#DC2626' },
    handler: async (response: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      try {
        const verifyRes = await api.post(`/carrier/orders/${bookingId}/confirm-payment`, {
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
        await onSuccess(verifyRes.data?.data);
      } catch (err: any) {
        onError(
          err?.response?.data?.error?.message ||
            'Payment verification failed. Contact support with your payment ID.',
        );
      }
    },
    modal: {
      ondismiss: () => onDismiss(),
    },
  });

  rzp.open();
}
