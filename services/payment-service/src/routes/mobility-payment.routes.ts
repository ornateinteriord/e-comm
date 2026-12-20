import { Router, Request, Response } from 'express';
import { createLogger } from '@ornate/logger';
import { PaymentTransaction } from '../models/payment.model.js';

const log = createLogger('mobility-payment-routes');
const router: Router = Router();

/**
 * Records a simulated/offline mobility booking payment inside PaymentTransaction.
 * POST /api/v1/payments/mobility-record
 */
router.post('/api/v1/payments/mobility-record', async (req: Request, res: Response): Promise<void> => {
  try {
    const { brand, bookingId, amountRupees, method, userId } = req.body ?? {};
    if (!brand || !bookingId) {
      res.status(400).json({
        success: false,
        error: { code: 'MISSING_FIELDS', message: 'brand and bookingId are required.' },
      });
      return;
    }

    const amountPaise = Math.max(0, Math.round(Number(amountRupees ?? 0) * 100));
    const txnId = `MOB-${String(brand).toUpperCase()}-${String(bookingId)}-${Date.now()}`;

    const record = await PaymentTransaction.create({
      transactionId: txnId,
      orderId: String(bookingId),
      orderNumber: String(bookingId),
      userId: userId ? String(userId) : undefined,
      amount: amountPaise,
      currency: 'INR',
      method: String(method || 'upi'),
      gateway: 'simulated',
      status: 'pending',
      environment: 'sandbox',
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    log.error({ err }, 'Failed to record mobility payment');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to record mobility payment.' },
    });
  }
});

router.get('/api/odotaxi/payments/:bookingId', async (req: Request, res: Response): Promise<void> => {
  try {
    const payments = await PaymentTransaction.find({ orderNumber: req.params.bookingId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ payments });
  } catch (err) {
    log.error({ err }, 'Failed to fetch ODOO TAXI payment');
    res.status(500).json({ error: 'Failed to fetch payment records.' });
  }
});

router.get('/api/vaygo/payments/:bookingId', async (req: Request, res: Response): Promise<void> => {
  try {
    const payments = await PaymentTransaction.find({ orderNumber: req.params.bookingId })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ payments });
  } catch (err) {
    log.error({ err }, 'Failed to fetch Vaygo payment');
    res.status(500).json({ error: 'Failed to fetch payment records.' });
  }
});

export default router;
