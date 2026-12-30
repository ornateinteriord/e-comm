import { Request, Response } from 'express';
import { handleA1TopupWebhook } from '../services/recharge.service.js';

export async function a1TopupWebhookController(req: Request, res: Response): Promise<void> {
  const payload = {
    ...(req.query as Record<string, unknown>),
    ...(typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {}),
  };

  await handleA1TopupWebhook({
    payload,
    headers: req.headers as Record<string, unknown>,
    sourceIp: req.ip,
  });

  // Per A1Topup webhook spec: respond quickly with HTTP 200 OK
  res.status(200).send('OK');
}
