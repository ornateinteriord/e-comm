import { Request, Response } from 'express';
import { getWalletSummary } from '../services/wallet.service.js';

export async function getWalletController(req: Request, res: Response): Promise<void> {
  const data = await getWalletSummary(req.payzoUser!.userId);
  res.json({ success: true, data });
}
