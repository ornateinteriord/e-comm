import { createLogger } from '@ornate/logger';
import { findOperatorByCodeOrName, TELECOM_CIRCLES } from '../utils/circleMapper.js';
import {
  A1BillFetchResult,
  A1DisputeRaiseResponse,
  A1DthInfoResult,
  A1MobilePlanItem,
  A1OperatorCircleResult,
  A1RechargeRequest,
  A1RechargeResponse,
  IA1PlanProvider,
  IA1TopupProvider,
} from './a1.types.js';

const log = createLogger('payzo-local-sandbox');

const seenOrderIds = new Map<string, A1RechargeResponse>();
const sandboxDisputes = new Map<string, A1DisputeRaiseResponse>();

export type LocalWebhookDispatcher = (payload: {
  txid: string;
  status: 'Success' | 'Failure';
  opid: string;
  sandbox: '1';
}) => Promise<void>;

/**
 * Contract-accurate local sandbox provider active when A1TOPUP_API_TOKEN / A1PLAN credentials
 * are not yet configured in .env. Implements exact A1Topup sandbox digit rules and A1Plan schemas.
 */
export class LocalA1SandboxProvider implements IA1TopupProvider, IA1PlanProvider {
  public readonly mode = 'local_sandbox' as const;
  private webhookDispatcher?: LocalWebhookDispatcher;

  setWebhookDispatcher(fn: LocalWebhookDispatcher) {
    this.webhookDispatcher = fn;
  }

  async executeRechargeOrBill(req: A1RechargeRequest): Promise<A1RechargeResponse> {
    if (seenOrderIds.has(req.orderId)) {
      return {
        txid: seenOrderIds.get(req.orderId)!.txid,
        status: 'Failure',
        number: req.number,
        amount: String(req.amount),
        orderid: req.orderId,
        message: 'Duplicate orderid',
      };
    }

    if (req.amount < 10) {
      return {
        txid: `9000${Math.floor(1000 + Math.random() * 8999)}`,
        status: 'Failure',
        number: req.number,
        amount: String(req.amount),
        orderid: req.orderId,
        message: 'Minimum transaction amount is ₹10',
      };
    }

    const txid = `9000${Math.floor(100000 + Math.random() * 899999)}`;
    const lastDigit = req.number.trim().slice(-1);

    // A1Topup documented sandbox number ending rule:
    // 0-6: immediate Success
    // 7: Pending -> Failure after delay
    // 8: Pending -> Success after delay
    // 9: immediate Failure
    if (lastDigit === '9') {
      const res: A1RechargeResponse = {
        txid,
        status: 'Failure',
        number: req.number,
        amount: String(req.amount),
        orderid: req.orderId,
        message: 'Operator rejected transaction',
      };
      seenOrderIds.set(req.orderId, res);
      return res;
    }

    if (lastDigit === '7' || lastDigit === '8') {
      const pendingRes: A1RechargeResponse = {
        txid,
        status: 'Pending',
        number: req.number,
        amount: String(req.amount),
        orderid: req.orderId,
        message: 'Pending confirmation from operator',
      };
      seenOrderIds.set(req.orderId, pendingRes);

      const finalStatus = lastDigit === '8' ? 'Success' : 'Failure';
      const opid = finalStatus === 'Success' ? `OP${Date.now().toString().slice(-8)}` : '';
      setTimeout(() => {
        seenOrderIds.set(req.orderId, {
          ...pendingRes,
          status: finalStatus,
          opid: opid || undefined,
        });
        if (this.webhookDispatcher) {
          void this.webhookDispatcher({
            txid: req.orderId,
            status: finalStatus,
            opid,
            sandbox: '1',
          }).catch((err) => log.warn({ err }, 'Local sandbox callback dispatch failed'));
        }
      }, 6000);

      return pendingRes;
    }

    const successRes: A1RechargeResponse = {
      txid,
      status: 'Success',
      opid: `OP${Date.now().toString().slice(-10)}`,
      number: req.number,
      amount: String(req.amount),
      orderid: req.orderId,
      message: 'Transaction completed',
    };
    seenOrderIds.set(req.orderId, successRes);
    return successRes;
  }

  async checkStatus(orderId: string): Promise<A1RechargeResponse> {
    const found = seenOrderIds.get(orderId);
    if (!found) {
      return {
        txid: '',
        status: 'Failure',
        number: '',
        amount: '0',
        orderid: orderId,
        message: 'Order not found',
      };
    }
    return found;
  }

  async getWalletBalance(): Promise<{ balance: number; isSandbox: boolean }> {
    return { balance: 10000.0, isSandbox: true };
  }

  async raiseDispute(params: {
    txid?: string;
    orderId: string;
    reason: string;
  }): Promise<A1DisputeRaiseResponse> {
    const disputeId = `DSP${Date.now().toString().slice(-8)}`;
    const record: A1DisputeRaiseResponse = {
      disputeId,
      txid: params.txid,
      orderid: params.orderId,
      disputeStatus: 'open',
      providerReply: `Dispute logged: ${params.reason}`,
    };
    sandboxDisputes.set(params.orderId, record);
    return record;
  }

  async checkDispute(params: {
    disputeId?: string;
    txid?: string;
    orderId?: string;
  }): Promise<A1DisputeRaiseResponse> {
    const existing = params.orderId ? sandboxDisputes.get(params.orderId) : undefined;
    if (existing) return existing;
    return {
      disputeId: params.disputeId ?? '',
      txid: params.txid,
      orderid: params.orderId,
      disputeStatus: 'not_accepted',
      rechargeStatus: 'Success',
      providerReply: 'Operator confirmed successful delivery against OPID',
    };
  }

  // ─── A1 Plan API Local Sandbox Implementations ───────────────────────────────
  async operatorCircleFetch(mobile: string): Promise<A1OperatorCircleResult> {
    const clean = mobile.replace(/\D/g, '').slice(-10);
    const first = clean.charAt(0);
    const op =
      first === '9'
        ? { operator: 'AIRTEL', opCode: 'A' }
        : first === '8'
          ? { operator: 'JIO', opCode: 'RC' }
          : first === '7'
            ? { operator: 'VI', opCode: 'V' }
            : { operator: 'BSNL', opCode: 'BT' };

    const circleIdx = Number(clean.slice(-2) || '0') % TELECOM_CIRCLES.length;
    const circle = TELECOM_CIRCLES[circleIdx] ?? TELECOM_CIRCLES[0];

    return {
      mobile: clean,
      operator: op.operator,
      opCode: op.opCode,
      circle: circle.name,
      circleCode: circle.planApiCircleCode,
      a1CircleCode: circle.a1CircleCode,
    };
  }

  async planFetch(
    operatorCode: string,
    _circleCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }> {
    const op = findOperatorByCodeOrName(operatorCode);
    const opName = op?.name ?? operatorCode;
    return {
      operator: opName,
      categories: {
        'Recommended Packs': [
          { rs: 299, validity: '28 Days', desc: '1.5 GB/day + Unlimited Voice + 100 SMS/day', category: 'Recommended Packs' },
          { rs: 349, validity: '28 Days', desc: '2 GB/day + Unlimited 5G + 100 SMS/day', category: 'Recommended Packs' },
          { rs: 666, validity: '70 Days', desc: '1.5 GB/day + Unlimited Voice + 100 SMS/day', category: 'Recommended Packs' },
        ],
        'Truly Unlimited': [
          { rs: 859, validity: '84 Days', desc: '2 GB/day + Unlimited 5G + Free Roaming', category: 'Truly Unlimited' },
          { rs: 3599, validity: '365 Days', desc: '2.5 GB/day + Annual Unlimited 5G Pack', category: 'Truly Unlimited' },
        ],
        'Data Add-On': [
          { rs: 19, validity: '1 Day', desc: '1 GB High-Speed Data Booster', category: 'Data Add-On' },
          { rs: 175, validity: '28 Days', desc: '10 GB Data Pack + Streaming Benefits', category: 'Data Add-On' },
        ],
        'Talktime Top-Up': [
          { rs: 100, validity: 'Unlimited', desc: '₹81.75 Talktime', category: 'Talktime Top-Up' },
          { rs: 500, validity: 'Unlimited', desc: '₹423.73 Talktime', category: 'Talktime Top-Up' },
        ],
      },
    };
  }

  async rofferCheck(_operatorCode: string, mobile: string): Promise<{ offers: A1MobilePlanItem[] }> {
    const seed = Number(mobile.slice(-2) || '15');
    return {
      offers: [
        { rs: 199 + (seed % 3) * 20, validity: '28 Days', desc: 'Exclusive Subscriber Offer: 1.5GB/day + Unlimited Calls', category: 'R-Offers' },
        { rs: 479, validity: '56 Days', desc: 'Special R-Offer: 1.5GB/day + Unlimited Calls + 100 SMS/day', category: 'R-Offers' },
      ],
    };
  }

  async dthOperatorCheck(vcNumber: string): Promise<{ operator: string; operatorCode: string }> {
    const first = vcNumber.trim().charAt(0);
    if (first === '3') return { operator: 'Airtel Digital TV', operatorCode: 'ATV' };
    if (first === '0') return { operator: 'Dish TV', operatorCode: 'DTV' };
    if (first === '4') return { operator: 'Sun Direct', operatorCode: 'STV' };
    return { operator: 'Tata Play', operatorCode: 'TTV' };
  }

  async dthInfoCheck(operatorCode: string, vcNumber: string): Promise<A1DthInfoResult> {
    const op = findOperatorByCodeOrName(operatorCode);
    const seed = vcNumber.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return {
      vcNumber,
      customerName: `${op?.name ?? 'DTH'} Subscriber`,
      registeredMobile: `98${String(10000000 + (seed % 89999999))}`,
      balance: String((seed % 450) + 45),
      nextRechargeDate: new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10),
      monthlyPlan: 'HD Family Sports Pack',
    };
  }

  async dthPlanFetch(
    operatorCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }> {
    const op = findOperatorByCodeOrName(operatorCode);
    return {
      operator: op?.name ?? operatorCode,
      categories: {
        'Popular Packs': [
          { rs: 285, validity: '30 Days', desc: 'Hindi Lite + Kids + News Channels', category: 'Popular Packs' },
          { rs: 360, validity: '30 Days', desc: 'HD Family Entertainment + Sports', category: 'Popular Packs' },
          { rs: 499, validity: '30 Days', desc: 'All HD Sports + Movies + Infotainment', category: 'Popular Packs' },
        ],
        'Annual Packs': [
          { rs: 3699, validity: '365 Days', desc: 'Annual Family Saver HD Pack', category: 'Annual Packs' },
        ],
      },
    };
  }

  async billFetch(params: {
    category: 'electricity' | 'mobile_postpaid' | 'fastag' | 'gas' | 'water' | 'broadband' | 'insurance' | 'credit_card';
    operatorCode: string;
    consumerNumber: string;
  }): Promise<A1BillFetchResult> {
    const seed = params.consumerNumber.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const dueAmount = 320 + (seed % 2650);
    return {
      customerName: `Consumer ${params.consumerNumber.slice(-4)}`,
      dueAmount,
      dueDate: new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10),
      billNumber: `BL-${params.operatorCode}-${params.consumerNumber.slice(-6)}`,
      billDate: new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10),
      balance: '0',
    };
  }
}
