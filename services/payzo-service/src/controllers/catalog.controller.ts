import { Request, Response } from 'express';
import { getA1TopupProvider, getProviderConfigSummary } from '../providers/provider.factory.js';
import { OPERATOR_CATALOG, TELECOM_CIRCLES } from '../utils/circleMapper.js';

export function getProviderStatusController(_req: Request, res: Response): void {
  res.json({
    success: true,
    data: getProviderConfigSummary(),
  });
}

export function getOperatorsController(req: Request, res: Response): void {
  const serviceCategory = String(req.query.serviceCategory ?? '').trim().toLowerCase();
  const operators = serviceCategory
    ? OPERATOR_CATALOG.filter((o) => o.serviceCategory === serviceCategory)
    : OPERATOR_CATALOG;
  res.json({ success: true, data: { operators } });
}

export function getCirclesController(_req: Request, res: Response): void {
  res.json({ success: true, data: { circles: TELECOM_CIRCLES } });
}

export async function getMerchantWalletBalanceController(_req: Request, res: Response): Promise<void> {
  try {
    const provider = getA1TopupProvider();
    const result = await provider.getWalletBalance();
    res.json({
      success: true,
      data: {
        ...result,
        mode: provider.mode,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch provider balance.';
    res.status(502).json({ success: false, error: { code: 'PROVIDER_BALANCE_ERROR', message: msg } });
  }
}
