import crypto from 'node:crypto';
import { Dispute } from '../models/Dispute.model.js';
import { RechargeOrder } from '../models/RechargeOrder.model.js';
import { getA1TopupProvider } from '../providers/provider.factory.js';
import { creditWalletAtomic } from './wallet.service.js';

const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;
const MAX_OPEN_DISPUTES = 10;

export class DisputeServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function raiseOrderDispute(params: {
  userId: string;
  orderId: string;
  reason: string;
}) {
  const order = await RechargeOrder.findOne({ orderId: params.orderId, userId: params.userId });
  if (!order) {
    throw new DisputeServiceError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }

  if (order.status === 'PENDING' || order.status === 'INITIATED') {
    throw new DisputeServiceError(
      400,
      'ORDER_STILL_PENDING',
      'Cannot raise a dispute while the transaction is still Pending. Please sync status first.',
    );
  }

  if (order.status !== 'SUCCESS') {
    throw new DisputeServiceError(
      400,
      'INVALID_ORDER_STATE',
      `Disputes can only be raised for completed (Success) transactions (current: ${order.status}).`,
    );
  }

  if (Date.now() - order.createdAt.getTime() > TEN_DAYS_MS) {
    throw new DisputeServiceError(
      400,
      'DISPUTE_WINDOW_EXPIRED',
      'Disputes can only be raised within 10 days of the original transaction.',
    );
  }

  const existingOpen = await Dispute.findOne({ orderId: order.orderId, status: 'open' }).lean();
  if (existingOpen) {
    throw new DisputeServiceError(409, 'DISPUTE_ALREADY_OPEN', 'A dispute is already open for this transaction.');
  }

  const openCount = await Dispute.countDocuments({ status: 'open' });
  if (openCount >= MAX_OPEN_DISPUTES) {
    throw new DisputeServiceError(
      429,
      'OPEN_DISPUTE_LIMIT',
      'Maximum concurrent open disputes limit (10) reached. Please wait for existing disputes to settle.',
    );
  }

  const provider = getA1TopupProvider();
  const res = await provider.raiseDispute({
    txid: order.a1Txid,
    orderId: order.orderId,
    reason: params.reason.trim(),
  });

  const disputeId = `DSP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const doc = await Dispute.create({
    disputeId,
    userId: params.userId,
    orderId: order.orderId,
    a1Txid: order.a1Txid,
    a1DisputeId: res.disputeId || undefined,
    reason: params.reason.trim(),
    status: res.disputeStatus,
    providerReply: res.providerReply,
    raisedAt: new Date(),
  });

  if (res.disputeStatus === 'open') {
    order.status = 'DISPUTE_OPEN';
    await order.save();
  }

  return doc;
}

export async function syncDisputeStatus(userId: string, orderId: string) {
  const dispute = await Dispute.findOne({ userId, orderId }).sort({ createdAt: -1 });
  if (!dispute) {
    throw new DisputeServiceError(404, 'DISPUTE_NOT_FOUND', 'No dispute found for this order.');
  }

  if (dispute.status !== 'open') {
    return dispute;
  }

  const provider = getA1TopupProvider();
  const res = await provider.checkDispute({
    disputeId: dispute.a1DisputeId,
    txid: dispute.a1Txid,
    orderId: dispute.orderId,
  });

  if (res.disputeStatus !== 'open') {
    dispute.status = res.disputeStatus;
    dispute.providerReply = res.providerReply || dispute.providerReply;
    dispute.resolvedAt = new Date();
    await dispute.save();

    if (res.disputeStatus === 'refunded') {
      const order = await RechargeOrder.findOneAndUpdate(
        { orderId: dispute.orderId },
        { $set: { status: 'REFUNDED', paymentStatus: 'refunded', settledAt: new Date() } },
        { new: true },
      );
      if (order) {
        await creditWalletAtomic({
          userId: order.userId,
          amountPaise: order.payableAmountPaise,
          txType: 'REFUND',
          referenceOrderId: order.orderId,
          idempotencyKey: `dispute-refund:${order.orderId}`,
          note: `Dispute accepted refund for #${order.orderId}`,
        });
      }
    } else if (res.disputeStatus === 'not_accepted' || res.disputeStatus === 'rejected') {
      await RechargeOrder.updateOne(
        { orderId: dispute.orderId, status: 'DISPUTE_OPEN' },
        { $set: { status: 'SUCCESS' } },
      );
    }
  }

  return dispute;
}
