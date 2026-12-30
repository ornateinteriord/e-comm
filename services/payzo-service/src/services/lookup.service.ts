import { A1BillFetchResult } from '../providers/a1.types.js';
import { getA1PlanProvider } from '../providers/provider.factory.js';
import { findOperatorByCodeOrName } from '../utils/circleMapper.js';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const billFetchCache = new Map<string, CacheEntry<A1BillFetchResult>>();
const planFetchCache = new Map<string, CacheEntry<unknown>>();
const BILL_CACHE_TTL_MS = 5 * 60 * 1000;
const PLAN_CACHE_TTL_MS = 10 * 60 * 1000;

export async function detectMobileOperator(mobile: string) {
  const clean = mobile.replace(/\D/g, '').slice(-10);
  if (clean.length !== 10) {
    throw new Error('Enter a valid 10-digit mobile number.');
  }
  const provider = getA1PlanProvider();
  return provider.operatorCircleFetch(clean);
}

export async function fetchMobilePlans(operatorCode: string, circleCode: string) {
  const cacheKey = `mob:${operatorCode}:${circleCode}`;
  const hit = planFetchCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }

  const op = findOperatorByCodeOrName(operatorCode);
  const planOpCode = op?.planApiOperatorCode ?? operatorCode;
  const provider = getA1PlanProvider();
  const data = await provider.planFetch(planOpCode, circleCode);
  planFetchCache.set(cacheKey, { expiresAt: Date.now() + PLAN_CACHE_TTL_MS, value: data });
  return data;
}

export async function fetchMobileROffers(operatorCode: string, mobile: string) {
  const clean = mobile.replace(/\D/g, '').slice(-10);
  if (clean.length !== 10) {
    throw new Error('Enter a valid 10-digit mobile number.');
  }
  const op = findOperatorByCodeOrName(operatorCode);
  const provider = getA1PlanProvider();
  return provider.rofferCheck(op?.planApiOperatorCode ?? operatorCode, clean);
}

export async function detectDthOperator(vcNumber: string) {
  const clean = vcNumber.trim();
  if (clean.length < 6) {
    throw new Error('Enter a valid DTH subscriber / VC number.');
  }
  const provider = getA1PlanProvider();
  return provider.dthOperatorCheck(clean);
}

export async function fetchDthInfo(operatorCode: string, vcNumber: string) {
  const clean = vcNumber.trim();
  if (clean.length < 6) {
    throw new Error('Enter a valid DTH subscriber / VC number.');
  }
  const provider = getA1PlanProvider();
  return provider.dthInfoCheck(operatorCode, clean);
}

export async function fetchDthPlans(operatorCode: string) {
  const cacheKey = `dth:${operatorCode}`;
  const hit = planFetchCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value;
  }
  const provider = getA1PlanProvider();
  const data = await provider.dthPlanFetch(operatorCode);
  planFetchCache.set(cacheKey, { expiresAt: Date.now() + PLAN_CACHE_TTL_MS, value: data });
  return data;
}

export async function fetchUtilityBill(params: {
  operatorIdOrCode: string;
  consumerNumber: string;
  value1?: string;
  value2?: string;
}) {
  const op = findOperatorByCodeOrName(params.operatorIdOrCode);
  if (!op) {
    throw new Error('Selected biller is invalid.');
  }
  const cleanConsumer = params.consumerNumber.trim();
  if (cleanConsumer.length < 4) {
    throw new Error('Enter a valid consumer / account number.');
  }

  for (const field of op.extraFields) {
    const val = field.key === 'value1' ? params.value1 : params.value2;
    if (field.required && !String(val ?? '').trim()) {
      throw new Error(`${field.label} is required for ${op.name}.`);
    }
  }

  const cacheKey = `${op.a1OperatorCode}:${cleanConsumer}:${params.value1 ?? ''}:${params.value2 ?? ''}`;
  const cached = billFetchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { operator: op, bill: cached.value, cached: true };
  }

  const provider = getA1PlanProvider();
  const category =
    op.serviceCategory === 'mobile_postpaid'
      ? 'mobile_postpaid'
      : op.serviceCategory === 'fastag'
        ? 'fastag'
        : 'electricity';

  const bill = await provider.billFetch({
    category,
    operatorCode: op.planApiOperatorCode,
    consumerNumber: cleanConsumer,
    value1: params.value1?.trim(),
    value2: params.value2?.trim(),
  });

  billFetchCache.set(cacheKey, { expiresAt: Date.now() + BILL_CACHE_TTL_MS, value: bill });
  return { operator: op, bill, cached: false };
}
