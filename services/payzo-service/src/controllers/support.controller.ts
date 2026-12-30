import crypto from 'node:crypto';
import { Request, Response } from 'express';
import { SupportTicket } from '../models/SupportTicket.model.js';

export async function createSupportTicketController(req: Request, res: Response): Promise<void> {
  const { category, transactionId, subject, description } = req.body ?? {};
  if (!subject?.trim() || !description?.trim()) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_INPUT', message: 'Subject and description are required.' },
    });
    return;
  }

  const ticketId = `PSUP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const ticket = await SupportTicket.create({
    ticketId,
    userId: req.payzoUser?.userId,
    category: String(category || 'General').trim(),
    transactionId: transactionId ? String(transactionId).trim() : undefined,
    subject: String(subject).trim(),
    description: String(description).trim(),
    status: 'open',
  });

  res.status(201).json({
    success: true,
    data: {
      ticket,
      message: 'Support ticket created. Our team will review and respond shortly.',
    },
  });
}

export async function listSupportTicketsController(req: Request, res: Response): Promise<void> {
  const tickets = await SupportTicket.find({ userId: req.payzoUser!.userId })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  res.json({ success: true, data: { tickets } });
}
