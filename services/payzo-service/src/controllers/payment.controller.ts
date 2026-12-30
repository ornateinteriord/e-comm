import { Request, Response } from 'express';
import { PayzoPaymentTransaction } from '../models/PayzoPaymentTransaction.model.js';
import {
  checkPayzoRazorpayOrderStatus,
  prepareRechargeRazorpayOrder,
  prepareWalletTopupRazorpayOrder,
  processPayzoRazorpayWebhook,
  RazorpayServiceError,
  verifyPayzoRazorpayPayment,
} from '../services/razorpay.service.js';
import { RechargeServiceError } from '../services/recharge.service.js';

function handlePaymentError(res: Response, err: unknown) {
  if (err instanceof RazorpayServiceError || err instanceof RechargeServiceError) {
    res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
    return;
  }
  const msg = err instanceof Error ? err.message : 'Payment processing failed.';
  res.status(500).json({ success: false, error: { code: 'PAYMENT_ERROR', message: msg } });
}

export async function createRechargeRazorpayOrderController(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body ?? {};
    const data = await prepareRechargeRazorpayOrder({
      userId: req.payzoUser!.userId,
      orderType: body.orderType === 'bill' ? 'bill' : 'recharge',
      serviceCategory: body.serviceCategory,
      categoryLabel: body.categoryLabel || 'Recharge',
      operatorIdOrCode: body.operatorCode || body.operatorId,
      circleCode: body.circleCode,
      circleName: body.circleName,
      accountNumber: String(body.accountNumber ?? ''),
      amountRupees: Number(body.amountRupees ?? body.amount ?? 0),
      paymentMethod: 'razorpay',
      extraParams: body.extraParams,
      billFetchSnapshot: body.billFetchSnapshot,
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    handlePaymentError(res, err);
  }
}

export async function createWalletTopupRazorpayOrderController(req: Request, res: Response): Promise<void> {
  try {
    const amountRupees = Number(req.body?.amountRupees ?? req.body?.amount ?? 0);
    const data = await prepareWalletTopupRazorpayOrder(req.payzoUser!.userId, amountRupees);
    res.status(200).json({ success: true, data });
  } catch (err) {
    handlePaymentError(res, err);
  }
}

export async function verifyRazorpayPaymentController(req: Request, res: Response): Promise<void> {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, serverConfirmed } = req.body ?? {};
    if (!razorpay_order_id) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'razorpay_order_id is required.' },
      });
      return;
    }
    const data = await verifyPayzoRazorpayPayment({
      razorpayOrderId: String(razorpay_order_id),
      razorpayPaymentId: razorpay_payment_id ? String(razorpay_payment_id) : undefined,
      razorpaySignature: razorpay_signature ? String(razorpay_signature) : undefined,
      serverConfirmed: Boolean(serverConfirmed),
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    handlePaymentError(res, err);
  }
}

export async function checkRazorpayStatusController(req: Request, res: Response): Promise<void> {
  try {
    const razorpayOrderId = String(req.body?.razorpayOrderId || req.query?.razorpayOrderId || '').trim();
    if (!razorpayOrderId) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'razorpayOrderId is required.' },
      });
      return;
    }
    const data = await checkPayzoRazorpayOrderStatus(razorpayOrderId);
    res.json({ success: true, data });
  } catch (err) {
    handlePaymentError(res, err);
  }
}

export async function listPaymentTransactionsController(req: Request, res: Response): Promise<void> {
  const transactions = await PayzoPaymentTransaction.find({ userId: req.payzoUser!.userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { transactions } });
}

export async function razorpayWebhookController(req: Request, res: Response): Promise<void> {
  try {
    const signature = req.headers['x-razorpay-signature'] as string | undefined;
    const rawBody: Buffer | string = (req as Request & { rawBody?: Buffer }).rawBody || JSON.stringify(req.body);
    await processPayzoRazorpayWebhook({
      rawBody,
      body: (req.body ?? {}) as Record<string, unknown>,
      signature,
      sourceIp: req.ip,
    });
    res.status(200).json({ status: 'ok' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid webhook';
    res.status(400).json({ success: false, message: msg });
  }
}
