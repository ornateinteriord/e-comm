import axios, { AxiosInstance } from 'axios';
import { createLogger } from '@ornate/logger';
import { PayzoConfig } from '../config/env.js';
import {
  A1DisputeRaiseResponse,
  A1DisputeStatus,
  A1RechargeRequest,
  A1RechargeResponse,
  A1TransactionStatus,
  IA1TopupProvider,
} from './a1.types.js';

const log = createLogger('a1topup-client');

export class A1TopupHttpError extends Error {
  constructor(
    public readonly code: 'INVALID_TOKEN' | 'INVALID_IP' | 'LOW_BALANCE' | 'MISSING_PARAMETER' | 'PROVIDER_ERROR',
    message: string,
  ) {
    super(message);
    this.name = 'A1TopupHttpError';
  }
}

function normalizeA1Status(rawStatus: unknown): A1TransactionStatus {
  const s = String(rawStatus ?? '').trim().toLowerCase();
  if (s === 'success' || s === 'completed') return 'Success';
  if (s === 'pending' || s === 'processing' || s === 'initiated') return 'Pending';
  return 'Failure';
}

function normalizeDisputeStatus(raw: unknown): A1DisputeStatus {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'refunded') return 'refunded';
  if (s === 'not_accepted') return 'not_accepted';
  if (s === 'rejected') return 'rejected';
  return 'open';
}

function classifyProviderErrorText(text: string): A1TopupHttpError | null {
  const lower = text.toLowerCase();
  if (lower.includes('invalid token') || lower.includes('authentication fail')) {
    return new A1TopupHttpError('INVALID_TOKEN', 'A1Topup API token is invalid or expired.');
  }
  if (lower.includes('invalid ip') || lower.includes('not whitelisted')) {
    return new A1TopupHttpError('INVALID_IP', 'Server egress IP is not whitelisted in A1Topup panel.');
  }
  if (lower.includes('low balance') || lower.includes('insufficient wallet balance')) {
    return new A1TopupHttpError('LOW_BALANCE', 'A1Topup merchant wallet balance is insufficient.');
  }
  if (lower.includes('paramenter is missing') || lower.includes('parameter is missing')) {
    return new A1TopupHttpError('MISSING_PARAMETER', text);
  }
  return null;
}

export class A1TopupHttpProvider implements IA1TopupProvider {
  public readonly mode: 'a1_sandbox' | 'a1_live';
  private readonly http: AxiosInstance;
  private readonly token: string;
  private readonly disputePath: string;

  constructor(config: PayzoConfig) {
    this.mode = config.a1Topup.env === 'live' ? 'a1_live' : 'a1_sandbox';
    this.token = config.a1Topup.apiToken;
    this.disputePath = config.a1Topup.disputePath;
    this.http = axios.create({
      baseURL: config.a1Topup.baseUrl,
      timeout: config.a1Topup.timeoutMs,
    });
  }

  async executeRechargeOrBill(req: A1RechargeRequest): Promise<A1RechargeResponse> {
    const formParams = new URLSearchParams({
      token: this.token,
      circlecode: req.circleCode || '0',
      operatorcode: req.operatorCode,
      number: req.number,
      amount: String(req.amount),
      orderid: req.orderId,
      format: 'json',
    });
    if (req.value1) formParams.set('value1', req.value1);
    if (req.value2) formParams.set('value2', req.value2);

    try {
      const { data } = await this.http.post('/api', formParams.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (typeof data === 'string') {
        const classified = classifyProviderErrorText(data);
        if (classified) throw classified;
        // Fallback comma-separated parser if upstream ignores format=json
        const parts = data.split(',');
        return {
          txid: parts[0] || '',
          status: normalizeA1Status(parts[1]),
          opid: parts[2] || undefined,
          number: req.number,
          amount: String(req.amount),
          orderid: req.orderId,
          message: data,
        };
      }

      const payload = (data ?? {}) as Record<string, unknown>;
      const rawStatusText = String(payload.status ?? payload.message ?? '');
      const classified = classifyProviderErrorText(rawStatusText);
      if (classified && normalizeA1Status(payload.status) === 'Failure') {
        throw classified;
      }

      return {
        txid: String(payload.txid ?? ''),
        status: normalizeA1Status(payload.status),
        opid: payload.opid ? String(payload.opid) : undefined,
        number: String(payload.number ?? req.number),
        amount: String(payload.amount ?? req.amount),
        orderid: String(payload.orderid ?? req.orderId),
        message: payload.message ? String(payload.message) : undefined,
        raw: payload,
      };
    } catch (err: unknown) {
      if (err instanceof A1TopupHttpError) throw err;
      const axErr = err as { code?: string; response?: { status?: number; data?: unknown }; message?: string };
      // Per A1Topup documentation: network timeouts or 5xx must NEVER auto-retry or refund; treat as Pending
      if (
        axErr.code === 'ECONNABORTED' ||
        axErr.code === 'ETIMEDOUT' ||
        (axErr.response?.status && axErr.response.status >= 500)
      ) {
        log.warn({ orderId: req.orderId, err: axErr.message }, 'A1Topup request uncertain/timeout -> marking Pending');
        return {
          txid: '',
          status: 'Pending',
          number: req.number,
          amount: String(req.amount),
          orderid: req.orderId,
          message: 'Awaiting operator confirmation',
        };
      }
      throw new A1TopupHttpError('PROVIDER_ERROR', axErr.message || 'A1Topup execution error');
    }
  }

  async checkStatus(orderId: string): Promise<A1RechargeResponse> {
    const { data } = await this.http.get('/status', {
      params: {
        token: this.token,
        orderid: orderId,
        format: 'json',
      },
    });
    const payload = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    return {
      txid: String(payload.txid ?? ''),
      status: normalizeA1Status(payload.status),
      opid: payload.opid ? String(payload.opid) : undefined,
      number: String(payload.number ?? ''),
      amount: String(payload.amount ?? ''),
      orderid: String(payload.orderid ?? orderId),
      message: payload.message ? String(payload.message) : undefined,
      raw: payload,
    };
  }

  async getWalletBalance(): Promise<{ balance: number; isSandbox: boolean }> {
    const { data } = await this.http.get('/balance', {
      params: { token: this.token },
      responseType: 'text',
    });
    const text = String(data ?? '').trim();
    const classified = classifyProviderErrorText(text);
    if (classified) throw classified;

    const parsed = parseFloat(text);
    if (Number.isNaN(parsed)) {
      throw new A1TopupHttpError('PROVIDER_ERROR', `Unexpected balance response: ${text}`);
    }
    return { balance: parsed, isSandbox: this.mode === 'a1_sandbox' };
  }

  async raiseDispute(params: {
    txid?: string;
    orderId: string;
    reason: string;
  }): Promise<A1DisputeRaiseResponse> {
    const form = new URLSearchParams({
      token: this.token,
      orderid: params.orderId,
      reason: params.reason,
      format: 'json',
    });
    if (params.txid) form.set('txid', params.txid);

    const { data } = await this.http.post(`/${this.disputePath}`, form.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    const payload = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    return {
      disputeId: String(payload.dispute_id ?? payload.disputeId ?? ''),
      txid: payload.txid ? String(payload.txid) : params.txid,
      orderid: payload.orderid ? String(payload.orderid) : params.orderId,
      disputeStatus: normalizeDisputeStatus(payload.dispute_status ?? payload.status),
      rechargeStatus: payload.recharge_status ? normalizeA1Status(payload.recharge_status) : undefined,
      providerReply: payload.provider_reply
        ? String(payload.provider_reply)
        : payload.message
          ? String(payload.message)
          : undefined,
      raw: payload,
    };
  }

  async checkDispute(params: {
    disputeId?: string;
    txid?: string;
    orderId?: string;
  }): Promise<A1DisputeRaiseResponse> {
    const { data } = await this.http.get(`/${this.disputePath}`, {
      params: {
        token: this.token,
        ...(params.disputeId ? { dispute_id: params.disputeId } : {}),
        ...(params.txid ? { txid: params.txid } : {}),
        ...(params.orderId ? { orderid: params.orderId } : {}),
        format: 'json',
      },
    });
    const payload = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    return {
      disputeId: String(payload.dispute_id ?? params.disputeId ?? ''),
      txid: payload.txid ? String(payload.txid) : params.txid,
      orderid: payload.orderid ? String(payload.orderid) : params.orderId,
      disputeStatus: normalizeDisputeStatus(payload.dispute_status ?? payload.status),
      rechargeStatus: payload.recharge_status ? normalizeA1Status(payload.recharge_status) : undefined,
      providerReply: payload.provider_reply ? String(payload.provider_reply) : undefined,
      raw: payload,
    };
  }
}
