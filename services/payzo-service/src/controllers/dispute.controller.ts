import { Request, Response } from 'express';
import { Dispute } from '../models/Dispute.model.js';
import {
  DisputeServiceError,
  raiseOrderDispute,
  syncDisputeStatus,
} from '../services/dispute.service.js';

export async function raiseDisputeController(req: Request, res: Response): Promise<void> {
  try {
    const { orderId, reason } = req.body ?? {};
    if (!orderId?.trim() || !reason?.trim()) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_INPUT', message: 'orderId and reason are required.' },
      });
      return;
    }
    const dispute = await raiseOrderDispute({
      userId: req.payzoUser!.userId,
      orderId: String(orderId).trim(),
      reason: String(reason).trim(),
    });
    res.status(201).json({ success: true, data: { dispute } });
  } catch (err) {
    if (err instanceof DisputeServiceError) {
      res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unable to raise dispute.';
    res.status(500).json({ success: false, error: { code: 'DISPUTE_ERROR', message: msg } });
  }
}

export async function getDisputeController(req: Request, res: Response): Promise<void> {
  try {
    const dispute = await syncDisputeStatus(
      req.payzoUser!.userId,
      String(req.params.orderId ?? '').trim(),
    );
    res.json({ success: true, data: { dispute } });
  } catch (err) {
    if (err instanceof DisputeServiceError) {
      res.status(err.statusCode).json({ success: false, error: { code: err.code, message: err.message } });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unable to fetch dispute.';
    res.status(500).json({ success: false, error: { code: 'DISPUTE_ERROR', message: msg } });
  }
}

export async function listDisputesController(req: Request, res: Response): Promise<void> {
  const disputes = await Dispute.find({ userId: req.payzoUser!.userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { disputes } });
}
