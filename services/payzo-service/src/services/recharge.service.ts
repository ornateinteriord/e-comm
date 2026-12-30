import { createLogger } from '@ornate/logger';
import { IRechargeOrder, PayzoServiceCategory, RechargeOrder } from '../models/RechargeOrder.model.js';
import { WebhookLog } from '../models/WebhookLog.model.js';
import { A1TopupHttpError } from '../providers/a1topup.client.js';
import {
  getA1TopupProvider,
  registerLocalSandboxWebhookDispatcher,
} from '../providers/provider.factory.js';
import { findOperatorByCodeOrName, mapPlanApiCircleToA1Circle } from '../utils/circleMapper.js';
import { generatePayzoOrderId } from '../utils/orderId.js';
import { creditWalletAtomic, debitWalletAtomic } from './wallet.service.js';

const log = createLogger('payzo-recharge-service');

export interface CreateOrderInput {
  userId: string;
  orderType: 'recharge' | 'bill';
  serviceCategory: PayzoServiceCategory;
  categoryLabel: string;
  operatorIdOrCode: string;
  circleCode?: string;
  circleName?: string;
  accountNumber: string;
  amountRupees: number;
  paymentMethod: 'razorpay' | 'wallet';
  extraParams?: {
    value1?: string;
    value2?: string;
  };
  billFetchSnapshot?: {
    customerName?: string;
    dueAmount?: number;
    dueDate?: string;
    billNumber?: string;
    billDate?: string;
  };
}

export class RechargeServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function validateAndBuildOrderDraft(input: CreateOrderInput) {
  const op = findOperatorByCodeOrName(input.operatorIdOrCode);
  if (!op) {
    throw new RechargeServiceError(400, 'INVALID_OPERATOR', 'Selected operator or biller is not supported.');
  }

  const accountNumber = input.accountNumber.trim();
  if (!accountNumber || accountNumber.length < 4) {
    throw new RechargeServiceError(400, 'INVALID_ACCOUNT', `Enter a valid ${op.accountLabel}.`);
  }

  const amountRupees = Math.round(Number(input.amountRupees) * 100) / 100;
  if (!Number.isFinite(amountRupees) || amountRupees < op.minAmount) {
    throw new RechargeServiceError(
      400,
      'MIN_AMOUNT',
      `Minimum transaction amount for ${op.name} is ₹${op.minAmount}.`,
    );
  }
  if (amountRupees > op.maxAmount) {
    throw new RechargeServiceError(
      400,
      'MAX_AMOUNT',
      `Maximum transaction amount for ${op.name} is ₹${op.maxAmount}.`,
    );
  }

  for (const field of op.extraFields) {
    const val = field.key === 'value1' ? input.extraParams?.value1 : input.extraParams?.value2;
    if (field.required && !String(val ?? '').trim()) {
      throw new RechargeServiceError(400, 'MISSING_BILLER_PARAM', `${field.label} is required for ${op.name}.`);
    }
  }

  let resolvedCircleCode = (input.circleCode ?? '0').trim() || '0';
  let resolvedCircleName = input.circleName?.trim() || '';
  if (resolvedCircleCode !== '0') {
    const mapped = mapPlanApiCircleToA1Circle(resolvedCircleCode) || mapPlanApiCircleToA1Circle(resolvedCircleName);
    if (mapped) {
      resolvedCircleCode = mapped.a1CircleCode;
      resolvedCircleName = mapped.name;
    }
  }

  const payableAmountPaise = Math.round(amountRupees * 100);
  return {
    op,
    accountNumber,
    amountRupees,
    payableAmountPaise,
    resolvedCircleCode,
    resolvedCircleName,
  };
}

export async function dispatchOrderToA1Topup(orderId: string): Promise<IRechargeOrder> {
  const locked = await RechargeOrder.findOneAndUpdate(
    { orderId, status: { $in: ['AWAITING_PAYMENT', 'INITIATED'] } },
    { $set: { status: 'INITIATED', paymentStatus: 'paid' } },
    { new: true },
  );

  if (!locked) {
    const existing = await RechargeOrder.findOne({ orderId });
    if (!existing) throw new RechargeServiceError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    return existing;
  }

  const provider = getA1TopupProvider();

  try {
    const res = await provider.executeRechargeOrBill({
      operatorCode: locked.operatorCode,
      circleCode: locked.circleCode || '0',
      number: locked.accountNumber,
      amount: locked.amountRupees,
      orderId: locked.orderId,
      value1: locked.extraParams?.value1,
      value2: locked.extraParams?.value2,
    });

    if (res.status === 'Success') {
      const updated = await RechargeOrder.findOneAndUpdate(
        { orderId: locked.orderId },
        {
          $set: {
            status: 'SUCCESS',
            a1Txid: res.txid || undefined,
            opid: res.opid || undefined,
            providerMode: provider.mode,
            isSandbox: provider.mode !== 'a1_live',
            settledAt: new Date(),
            lastStatusCheckedAt: new Date(),
          },
        },
        { new: true },
      );
      return updated!;
    }

    if (res.status === 'Pending') {
      const updated = await RechargeOrder.findOneAndUpdate(
        { orderId: locked.orderId },
        {
          $set: {
            status: 'PENDING',
            a1Txid: res.txid || undefined,
            providerMode: provider.mode,
            isSandbox: provider.mode !== 'a1_live',
            lastStatusCheckedAt: new Date(),
          },
        },
        { new: true },
      );
      return updated!;
    }

    // Immediate Failure -> refund to Payzo Wallet
    return await markOrderFailedAndRefund(
      locked.orderId,
      res.message || 'Transaction declined by operator',
      res.txid,
    );
  } catch (err: unknown) {
    if (err instanceof A1TopupHttpError) {
      log.error({ orderId: locked.orderId, code: err.code, msg: err.message }, 'A1Topup provider failure');
      return await markOrderFailedAndRefund(locked.orderId, err.message);
    }
    log.warn({ orderId: locked.orderId, err }, 'Unexpected error dispatching to A1Topup -> marking PENDING');
    const pending = await RechargeOrder.findOneAndUpdate(
      { orderId: locked.orderId },
      { $set: { status: 'PENDING', lastStatusCheckedAt: new Date() } },
      { new: true },
    );
    return pending!;
  }
}

export async function executeWalletOrder(input: CreateOrderInput): Promise<IRechargeOrder> {
  const draft = validateAndBuildOrderDraft(input);
  const orderId = generatePayzoOrderId('PZO');
  const provider = getA1TopupProvider();

  await debitWalletAtomic({
    userId: input.userId,
    amountPaise: draft.payableAmountPaise,
    referenceOrderId: orderId,
    idempotencyKey: `debit:${orderId}`,
    note: `${input.categoryLabel} (${draft.op.name}) for ${draft.accountNumber}`,
  });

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
    paymentMethod: 'wallet',
    paymentStatus: 'paid',
    status: 'INITIATED',
    providerMode: provider.mode,
    isSandbox: provider.mode !== 'a1_live',
  });

  return dispatchOrderToA1Topup(orderId);
}

async function markOrderFailedAndRefund(
  orderId: string,
  reason: string,
  a1Txid?: string,
): Promise<IRechargeOrder> {
  const updated = await RechargeOrder.findOneAndUpdate(
    { orderId, status: { $in: ['INITIATED', 'PENDING', 'DISPUTE_OPEN'] } },
    {
      $set: {
        status: 'FAILED',
        paymentStatus: 'refunded',
        failureReason: reason,
        ...(a1Txid ? { a1Txid } : {}),
        settledAt: new Date(),
        lastStatusCheckedAt: new Date(),
      },
    },
    { new: true },
  );

  if (!updated) {
    const existing = await RechargeOrder.findOne({ orderId });
    if (!existing) throw new RechargeServiceError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    return existing;
  }

  await creditWalletAtomic({
    userId: updated.userId,
    amountPaise: updated.payableAmountPaise,
    txType: 'REFUND',
    referenceOrderId: updated.orderId,
    idempotencyKey: `refund:${updated.orderId}`,
    note: `Refund for failed ${updated.categoryLabel} (#${updated.orderId})`,
  });

  return updated;
}

export async function syncOrderStatusFromProvider(orderId: string, userId?: string): Promise<IRechargeOrder> {
  const query = userId ? { orderId, userId } : { orderId };
  const order = await RechargeOrder.findOne(query);
  if (!order) {
    throw new RechargeServiceError(404, 'ORDER_NOT_FOUND', 'Transaction not found.');
  }

  if (order.status !== 'PENDING' && order.status !== 'INITIATED') {
    return order;
  }

  const provider = getA1TopupProvider();
  const res = await provider.checkStatus(order.orderId);

  if (res.status === 'Success') {
    const updated = await RechargeOrder.findOneAndUpdate(
      { orderId: order.orderId, status: { $in: ['PENDING', 'INITIATED'] } },
      {
        $set: {
          status: 'SUCCESS',
          a1Txid: res.txid || order.a1Txid,
          opid: res.opid || order.opid,
          settledAt: new Date(),
          lastStatusCheckedAt: new Date(),
        },
      },
      { new: true },
    );
    return updated ?? order;
  }

  if (res.status === 'Failure') {
    return markOrderFailedAndRefund(
      order.orderId,
      res.message || 'Operator marked transaction as failed',
      res.txid,
    );
  }

  await RechargeOrder.updateOne({ orderId: order.orderId }, { $set: { lastStatusCheckedAt: new Date() } });
  order.lastStatusCheckedAt = new Date();
  return order;
}

export async function handleA1TopupWebhook(params: {
  payload: Record<string, unknown>;
  headers?: Record<string, unknown>;
  sourceIp?: string;
}): Promise<{ processed: boolean; orderId?: string }> {
  // Per A1Topup callback specification: incoming `txid` is our unique `orderid`
  const orderId = String(params.payload.txid ?? params.payload.orderid ?? '').trim();
  const rawStatus = String(params.payload.status ?? '').trim();
  const opid = params.payload.opid ? String(params.payload.opid).trim() : undefined;
  const isSandboxCallback = String(params.payload.sandbox ?? '') === '1';

  const logDoc = await WebhookLog.create({
    source: 'a1topup',
    orderId: orderId || undefined,
    status: rawStatus || undefined,
    payload: params.payload,
    headers: params.headers,
    sourceIp: params.sourceIp,
    processed: false,
  });

  if (!orderId) {
    logDoc.note = 'Missing txid/orderid';
    await logDoc.save();
    return { processed: false };
  }

  const order = await RechargeOrder.findOne({ orderId });
  if (!order) {
    logDoc.note = 'Order not found';
    await logDoc.save();
    return { processed: false, orderId };
  }

  // Prevent sandbox callbacks from ever mutating live production orders
  if (isSandboxCallback && !order.isSandbox) {
    logDoc.note = 'Blocked sandbox callback against live order';
    await logDoc.save();
    return { processed: false, orderId };
  }

  const normalized = rawStatus.toLowerCase();
  if (normalized === 'success') {
    const updated = await RechargeOrder.findOneAndUpdate(
      { orderId, status: { $in: ['PENDING', 'INITIATED', 'DISPUTE_OPEN'] } },
      {
        $set: {
          status: 'SUCCESS',
          ...(opid ? { opid } : {}),
          settledAt: new Date(),
          lastStatusCheckedAt: new Date(),
        },
      },
      { new: true },
    );
    logDoc.processed = Boolean(updated);
    logDoc.note = updated ? 'Transitioned to SUCCESS' : `Already in terminal state (${order.status})`;
    await logDoc.save();
    return { processed: true, orderId };
  }

  if (normalized === 'failure' || normalized === 'failed') {
    await markOrderFailedAndRefund(orderId, 'Operator reported failure via callback');
    logDoc.processed = true;
    logDoc.note = 'Transitioned to FAILED and refunded';
    await logDoc.save();
    return { processed: true, orderId };
  }

  logDoc.note = `Ignored intermediate status: ${rawStatus}`;
  await logDoc.save();
  return { processed: false, orderId };
}

export async function reconcileStuckPendingOrders(): Promise<{ checked: number; updated: number }> {
  const cutoff = new Date(Date.now() - 45_000);
  const stuck = await RechargeOrder.find({
    status: 'PENDING',
    createdAt: { $lte: cutoff },
  })
    .sort({ createdAt: 1 })
    .limit(20)
    .lean();

  let updated = 0;
  for (const item of stuck) {
    try {
      const res = await syncOrderStatusFromProvider(item.orderId);
      if (res.status !== 'PENDING') updated += 1;
    } catch (err) {
      log.warn({ orderId: item.orderId, err }, 'Pending order reconciliation failed');
    }
  }
  return { checked: stuck.length, updated };
}

// Wire local sandbox async callbacks directly into our webhook handler
registerLocalSandboxWebhookDispatcher(async (payload) => {
  await handleA1TopupWebhook({
    payload,
    sourceIp: '127.0.0.1',
  });
});
