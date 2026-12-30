import { Request, Response } from 'express';
import {
  detectDthOperator,
  detectMobileOperator,
  fetchDthInfo,
  fetchDthPlans,
  fetchMobilePlans,
  fetchMobileROffers,
  fetchUtilityBill,
} from '../services/lookup.service.js';

export async function detectMobileOperatorController(req: Request, res: Response): Promise<void> {
  try {
    const mobile = String(req.query.mobile ?? '').trim();
    const data = await detectMobileOperator(mobile);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Operator detection failed.';
    res.status(400).json({ success: false, error: { code: 'LOOKUP_ERROR', message: msg } });
  }
}

export async function getMobilePlansController(req: Request, res: Response): Promise<void> {
  try {
    const operatorCode = String(req.query.operatorCode ?? '').trim();
    const circleCode = String(req.query.circleCode ?? '0').trim();
    if (!operatorCode) {
      res.status(400).json({ success: false, error: { code: 'MISSING_OPERATOR', message: 'operatorCode is required.' } });
      return;
    }
    const data = await fetchMobilePlans(operatorCode, circleCode);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch mobile plans.';
    res.status(400).json({ success: false, error: { code: 'PLAN_FETCH_ERROR', message: msg } });
  }
}

export async function getMobileROffersController(req: Request, res: Response): Promise<void> {
  try {
    const operatorCode = String(req.query.operatorCode ?? '').trim();
    const mobile = String(req.query.mobile ?? '').trim();
    if (!operatorCode || !mobile) {
      res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: 'operatorCode and mobile are required.' },
      });
      return;
    }
    const data = await fetchMobileROffers(operatorCode, mobile);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch R-Offers.';
    res.status(400).json({ success: false, error: { code: 'ROFFER_ERROR', message: msg } });
  }
}

export async function detectDthOperatorController(req: Request, res: Response): Promise<void> {
  try {
    const vcNumber = String(req.query.vcNumber ?? '').trim();
    const data = await detectDthOperator(vcNumber);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'DTH operator detection failed.';
    res.status(400).json({ success: false, error: { code: 'DTH_LOOKUP_ERROR', message: msg } });
  }
}

export async function getDthInfoController(req: Request, res: Response): Promise<void> {
  try {
    const operatorCode = String(req.query.operatorCode ?? '').trim();
    const vcNumber = String(req.query.vcNumber ?? '').trim();
    if (!operatorCode || !vcNumber) {
      res.status(400).json({
        success: false,
        error: { code: 'MISSING_PARAMS', message: 'operatorCode and vcNumber are required.' },
      });
      return;
    }
    const data = await fetchDthInfo(operatorCode, vcNumber);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch DTH subscriber details.';
    res.status(400).json({ success: false, error: { code: 'DTH_INFO_ERROR', message: msg } });
  }
}

export async function getDthPlansController(req: Request, res: Response): Promise<void> {
  try {
    const operatorCode = String(req.query.operatorCode ?? '').trim();
    if (!operatorCode) {
      res.status(400).json({ success: false, error: { code: 'MISSING_OPERATOR', message: 'operatorCode is required.' } });
      return;
    }
    const data = await fetchDthPlans(operatorCode);
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch DTH plans.';
    res.status(400).json({ success: false, error: { code: 'DTH_PLAN_ERROR', message: msg } });
  }
}

export async function fetchBillController(req: Request, res: Response): Promise<void> {
  try {
    const { operatorCode, billerId, consumerNumber, value1, value2 } = req.body ?? {};
    const opKey = String(operatorCode || billerId || '').trim();
    const data = await fetchUtilityBill({
      operatorIdOrCode: opKey,
      consumerNumber: String(consumerNumber ?? ''),
      value1: value1 ? String(value1) : undefined,
      value2: value2 ? String(value2) : undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch bill.';
    res.status(400).json({ success: false, error: { code: 'BILL_FETCH_ERROR', message: msg } });
  }
}
