import { Request, Response } from 'express';
import { RechargeOrder } from '../models/RechargeOrder.model.js';
import {
  executeWalletOrder,
  RechargeServiceError,
  reconcileStuckPendingOrders,
  syncOrderStatusFromProvider,
} from '../services/recharge.service.js';

export async function executeWalletOrderController(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body ?? {};
    const order = await executeWalletOrder({
      userId: req.payzoUser!.userId,
      orderType: body.orderType === 'bill' ? 'bill' : 'recharge',
      serviceCategory: body.serviceCategory,
      categoryLabel: body.categoryLabel || 'Recharge',
      operatorIdOrCode: body.operatorCode || body.operatorId,
      circleCode: body.circleCode,
      circleName: body.circleName,
      accountNumber: String(body.accountNumber ?? ''),
      amountRupees: Number(body.amountRupees ?? body.amount ?? 0),
      paymentMethod: 'wallet',
      extraParams: body.extraParams,
      billFetchSnapshot: body.billFetchSnapshot,
    });
    res.status(201).json({ success: true, data: { order } });
  } catch (err) {
    if (err instanceof RechargeServiceError) {
      res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unable to process transaction.';
    res.status(400).json({ success: false, error: { code: 'ORDER_FAILED', message: msg } });
  }
}

export async function listOrdersController(req: Request, res: Response): Promise<void> {
  const status = String(req.query.status ?? '').trim().toUpperCase();
  const orderType = String(req.query.orderType ?? '').trim().toLowerCase();
  const query: Record<string, unknown> = { userId: req.payzoUser!.userId };

  if (status && status !== 'ALL') {
    query.status = status;
  }
  if (orderType === 'recharge' || orderType === 'bill') {
    query.orderType = orderType;
  }

  const orders = await RechargeOrder.find(query).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, data: { orders } });
}

export async function getOrderDetailController(req: Request, res: Response): Promise<void> {
  const order = await RechargeOrder.findOne({
    orderId: String(req.params.orderId ?? ''),
    userId: req.payzoUser!.userId,
  }).lean();
  if (!order) {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Transaction not found.' } });
    return;
  }
  res.json({ success: true, data: { order } });
}

export async function syncOrderStatusController(req: Request, res: Response): Promise<void> {
  try {
    const order = await syncOrderStatusFromProvider(
      String(req.params.orderId ?? ''),
      req.payzoUser!.userId,
    );
    res.json({ success: true, data: { order } });
  } catch (err) {
    if (err instanceof RechargeServiceError) {
      res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Status check failed.';
    res.status(502).json({ success: false, error: { code: 'STATUS_SYNC_ERROR', message: msg } });
  }
}

export async function reconcilePendingJobController(_req: Request, res: Response): Promise<void> {
  const result = await reconcileStuckPendingOrders();
  res.json({ success: true, data: result });
}
