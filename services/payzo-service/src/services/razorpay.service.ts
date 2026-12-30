import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { createLogger } from '@ornate/logger';
import { getPayzoConfig } from '../config/env.js';
import {
  PayzoPaymentPurpose,
  PayzoPaymentTransaction,
} from '../models/PayzoPaymentTransaction.model.js';
import { PayzoUser } from '../models/PayzoUser.model.js';
import { RechargeOrder } from '../models/RechargeOrder.model.js';
import { WebhookLog } from '../models/WebhookLog.model.js';
import { getA1TopupProvider } from '../providers/provider.factory.js';
import { generatePayzoOrderId } from '../utils/orderId.js';
import {
  CreateOrderInput,
  dispatchOrderToA1Topup,
  validateAndBuildOrderDraft,
} from './recharge.service.js';
import { creditWalletAtomic } from './wallet.service.js';

const log = createLogger('payzo-razorpay-service');

function getRazorpayClient(): Razorpay {
  const cfg = getPayzoConfig();
  return new Razorpay({
    key_id: cfg.razorpay.keyId,
    key_secret: cfg.razorpay.keySecret,
  });
}

export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
  secret: string,
): boolean {
  if (!razorpayOrderId || !razorpayPaymentId || !signature || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
}

export function verifyRazorpayWebhookSignature(
  rawBody: string | Buffer,
  signature: string,
  secret: string,
): boolean {
  if (!rawBody || !signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(signature, 'utf8'));
}

export class RazorpayServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function createRzpOrderRecord(params: {
  userId: string;
  orderId: string;
  purpose: PayzoPaymentPurpose;
  amountPaise: number;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}) {
  const cfg = getPayzoConfig();
  const transactionId = `pzo_txn_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  if (!cfg.razorpay.isConfigured) {
    if (cfg.nodeEnv === 'production' && cfg.isVercel) {
      throw new RazorpayServiceError(
        503,
        'PAYMENT_GATEWAY_UNAVAILABLE',
        'Razorpay credentials are not configured.',
      );
    }
    const mockOrderId = `order_pzo_local_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    await PayzoPaymentTransaction.create({
      transactionId,
      orderId: params.orderId,
      orderNumber: params.orderId,
      purpose: params.purpose,
      userId: params.userId,
      amount: params.amountPaise,
      currency: 'INR',
      method: 'razorpay',
      gateway: 'razorpay',
      status: 'created',
      razorpayOrderId: mockOrderId,
      gatewayOrderId: mockOrderId,
      isMock: true,
      environment: 'sandbox',
    });

    return {
      gateway: 'razorpay' as const,
      transactionId,
      payzoOrderId: params.orderId,
      orderId: mockOrderId,
      razorpayOrderId: mockOrderId,
      amount: params.amountPaise,
      currency: 'INR',
      keyId: '',
      isMock: true,
      customer: {
        name: params.customerName || '',
        email: params.customerEmail || '',
        phone: params.customerPhone || '',
      },
    };
  }

  const rzp = getRazorpayClient();
  let rzpOrder: { id: string };
  try {
    rzpOrder = (await rzp.orders.create({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.orderId.slice(0, 40),
      notes: {
        app: 'payzo',
        purpose: params.purpose,
        payzoOrderId: params.orderId,
        customerEmail: params.customerEmail || '',
      },
    })) as { id: string };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create Razorpay order.';
    log.error({ err: msg, orderId: params.orderId }, 'Razorpay orders.create error');
    throw new RazorpayServiceError(502, 'GATEWAY_ERROR', msg);
  }

  const isLive = cfg.razorpay.keyId.startsWith('rzp_live');
  await PayzoPaymentTransaction.create({
    transactionId,
    orderId: params.orderId,
    orderNumber: params.orderId,
    purpose: params.purpose,
    userId: params.userId,
    amount: params.amountPaise,
    currency: 'INR',
    method: 'razorpay',
    gateway: 'razorpay',
    status: 'created',
    razorpayOrderId: rzpOrder.id,
    gatewayOrderId: rzpOrder.id,
    isMock: false,
    environment: isLive ? 'production' : 'sandbox',
  });

  return {
    gateway: 'razorpay' as const,
    transactionId,
    payzoOrderId: params.orderId,
    orderId: rzpOrder.id,
    razorpayOrderId: rzpOrder.id,
    amount: params.amountPaise,
    currency: 'INR',
    keyId: cfg.razorpay.keyId,
    isMock: false,
    customer: {
      name: params.customerName || '',
      email: params.customerEmail || '',
      phone: params.customerPhone || '',
    },
  };
}

export async function prepareRechargeRazorpayOrder(input: CreateOrderInput) {
  const draft = validateAndBuildOrderDraft(input);
  const user = await PayzoUser.findById(input.userId).lean();
  if (!user) {
    throw new RazorpayServiceError(404, 'USER_NOT_FOUND', 'Payzo user not found.');
  }

  const orderId = generatePayzoOrderId('PZO');
  const provider = getA1TopupProvider();

  await RechargeOrder.create({
    orderId,
    userId: input.userId,
    orderType: input.orderType,
    serviceCategory: input.serviceCategory,
    categoryLabel: input.categoryLabel,
    operatorCode: draft.op.a1OperatorCode,
    operatorName: draft.op.name,
    circleCode: draft.resolvedCircleCode,
    circleName: draft.resolvedCircleName || undefined,
    accountNumber: draft.accountNumber,
    extraParams: input.extraParams,
    billFetchSnapshot: input.billFetchSnapshot,
    amountRupees: draft.amountRupees,
    convenienceFeePaise: 0,
    gstPaise: 0,
    discountPaise: 0,
    payableAmountPaise: draft.payableAmountPaise,
    paymentMethod: 'razorpay',
    paymentStatus: 'pending',
    status: 'AWAITING_PAYMENT',
    providerMode: provider.mode,
    isSandbox: provider.mode !== 'a1_live',
  });

  const paymentOrder = await createRzpOrderRecord({
    userId: input.userId,
    orderId,
    purpose: input.orderType,
    amountPaise: draft.payableAmountPaise,
    customerName: user.name,
    customerEmail: user.email,
    customerPhone: user.mobileNumber,
  });

  await RechargeOrder.updateOne(
    { orderId },
    {
      $set: {
        paymentTransactionId: paymentOrder.transactionId,
        razorpayOrderId: paymentOrder.razorpayOrderId,
      },
    },
  );

  return paymentOrder;
}

export async function prepareWalletTopupRazorpayOrder(userId: string, amountRupees: number) {
  const cleanAmount = Math.round(Number(amountRupees) * 100) / 100;
  if (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 100000) {
    throw new RazorpayServiceError(400, 'INVALID_AMOUNT', 'Wallet top-up must be between ₹10 and ₹1,00,000.');
  }

  const user = await PayzoUser.findById(userId).lean();
  if (!user) {
    throw new RazorpayServiceError(404, 'USER_NOT_FOUND', 'Payzo user not found.');
  }

  const topupOrderId = generatePayzoOrderId('PZOWLT');
  return createRzpOrderRecord({
    userId,
    orderId: topupOrderId,
    purpose: 'wallet_topup',
    amountPaise: Math.round(cleanAmount * 100),
    customerName: user.name,
    customerEmail: user.email,
    customerPhone: user.mobileNumber,
  });
}

async function fulfillPaidTransaction(txnId: string, paymentId: string) {
  const txn = await PayzoPaymentTransaction.findOne({ transactionId: txnId });
  if (!txn) {
    throw new RazorpayServiceError(404, 'TXN_NOT_FOUND', 'Payment transaction not found.');
  }

  if (txn.purpose === 'wallet_topup') {
    if (txn.userId) {
      await creditWalletAtomic({
        userId: txn.userId,
        amountPaise: txn.amount,
        txType: 'TOPUP',
        referenceOrderId: txn.orderId,
        idempotencyKey: `topup:${txn.transactionId}`,
        note: `Payzo Wallet top-up via Razorpay (${paymentId})`,
      });
    }
    return { purpose: 'wallet_topup' as const, orderId: txn.orderId };
  }

  await RechargeOrder.updateOne(
    { orderId: txn.orderId },
    { $set: { razorpayPaymentId: paymentId, paymentStatus: 'paid' } },
  );
  const order = await dispatchOrderToA1Topup(txn.orderId);
  return { purpose: txn.purpose, orderId: txn.orderId, order };
}

export async function verifyPayzoRazorpayPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  serverConfirmed?: boolean;
}) {
  const cfg = getPayzoConfig();
  const txn = await PayzoPaymentTransaction.findOne({
    $or: [{ razorpayOrderId: params.razorpayOrderId }, { gatewayOrderId: params.razorpayOrderId }],
  }).sort({ createdAt: -1 });

  if (!txn) {
    throw new RazorpayServiceError(404, 'TXN_NOT_FOUND', 'Razorpay transaction record not found.');
  }

  if (txn.status === 'success') {
    const existingOrder =
      txn.purpose !== 'wallet_topup' ? await RechargeOrder.findOne({ orderId: txn.orderId }).lean() : null;
    return {
      status: 'PAID',
      purpose: txn.purpose,
      orderId: txn.orderId,
      paymentReference: txn.razorpayPaymentId || txn.gatewayPaymentId,
      order: existingOrder,
    };
  }

  if (!txn.isMock && !params.serverConfirmed) {
    if (!params.razorpayPaymentId || !params.razorpaySignature) {
      throw new RazorpayServiceError(
        400,
        'INVALID_SIGNATURE_PAYLOAD',
        'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
      );
    }
    const valid = verifyRazorpaySignature(
      params.razorpayOrderId,
      params.razorpayPaymentId,
      params.razorpaySignature,
      cfg.razorpay.keySecret,
    );
    if (!valid) {
      txn.status = 'failed';
      txn.failureReason = 'Invalid Razorpay signature';
      await txn.save();
      throw new RazorpayServiceError(400, 'PAYMENT_VERIFICATION_FAILED', 'Razorpay signature verification failed.');
    }
  }

  const finalPaymentId = params.razorpayPaymentId || `pay_verified_${Date.now()}`;
  txn.status = 'success';
  txn.razorpayPaymentId = finalPaymentId;
  txn.gatewayPaymentId = finalPaymentId;
  if (params.razorpaySignature) {
    txn.razorpaySignature = params.razorpaySignature;
    txn.gatewaySignature = params.razorpaySignature;
  }
  await txn.save();

  const fulfilled = await fulfillPaidTransaction(txn.transactionId, finalPaymentId);
  return {
    status: 'PAID',
    purpose: txn.purpose,
    orderId: txn.orderId,
    paymentReference: finalPaymentId,
    order: fulfilled.order ?? null,
  };
}

export async function checkPayzoRazorpayOrderStatus(razorpayOrderId: string) {
  const cfg = getPayzoConfig();
  const txn = await PayzoPaymentTransaction.findOne({
    $or: [{ razorpayOrderId }, { gatewayOrderId: razorpayOrderId }],
  }).lean();

  if (!txn) {
    return { paid: false, razorpayOrderId, status: 'not_found' };
  }
  if (txn.status === 'success') {
    return { paid: true, razorpayOrderId, paymentId: txn.razorpayPaymentId, status: 'captured' };
  }
  if (txn.isMock || !cfg.razorpay.isConfigured) {
    return { paid: false, razorpayOrderId, status: 'created' };
  }

  const rzp = getRazorpayClient();
  const paymentsResp = (await rzp.orders.fetchPayments(razorpayOrderId)) as {
    items?: Array<{ id?: string; status?: string }>;
  };
  const items = Array.isArray(paymentsResp?.items) ? paymentsResp.items : [];
  const paidPayment = items.find((p) => p?.status === 'captured' || p?.status === 'authorized');

  if (paidPayment) {
    const paymentId = String(paidPayment.id || '');
    await verifyPayzoRazorpayPayment({
      razorpayOrderId,
      razorpayPaymentId: paymentId,
      serverConfirmed: true,
    });
    return {
      paid: true,
      razorpayOrderId,
      paymentId,
      status: String(paidPayment.status || 'captured'),
    };
  }

  return {
    paid: false,
    razorpayOrderId,
    status: items[0]?.status || 'pending',
  };
}

export async function processPayzoRazorpayWebhook(params: {
  rawBody: Buffer | string;
  body: Record<string, unknown>;
  signature?: string;
  sourceIp?: string;
}) {
  const cfg = getPayzoConfig();
  if (!params.signature || !cfg.razorpay.webhookSecret) {
    throw new RazorpayServiceError(400, 'MISSING_SIGNATURE', 'Missing webhook signature or secret.');
  }

  const valid = verifyRazorpayWebhookSignature(
    params.rawBody,
    params.signature,
    cfg.razorpay.webhookSecret,
  );
  if (!valid) {
    throw new RazorpayServiceError(400, 'INVALID_SIGNATURE', 'Invalid Razorpay webhook signature.');
  }

  const event = params.body as {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string } };
      order?: { entity?: { id?: string } };
    };
  };

  const rzpOrderId =
    event.payload?.payment?.entity?.order_id || event.payload?.order?.entity?.id || '';
  const rzpPaymentId = event.payload?.payment?.entity?.id || '';

  const logDoc = await WebhookLog.create({
    source: 'razorpay',
    orderId: rzpOrderId || undefined,
    status: event.event,
    payload: params.body,
    sourceIp: params.sourceIp,
    processed: false,
  });

  if ((event.event === 'payment.captured' || event.event === 'order.paid') && rzpOrderId) {
    await verifyPayzoRazorpayPayment({
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      serverConfirmed: true,
    });
    await PayzoPaymentTransaction.updateOne(
      { $or: [{ razorpayOrderId: rzpOrderId }, { gatewayOrderId: rzpOrderId }] },
      { $set: { webhookProcessed: true } },
    );
    logDoc.processed = true;
    logDoc.note = `Verified and fulfilled via ${event.event}`;
    await logDoc.save();
  }

  return { ok: true };
}
