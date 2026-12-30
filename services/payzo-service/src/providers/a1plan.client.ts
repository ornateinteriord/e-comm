import axios, { AxiosInstance } from 'axios';
import { PayzoConfig } from '../config/env.js';
import { mapPlanApiCircleToA1Circle } from '../utils/circleMapper.js';
import {
  A1BillFetchResult,
  A1DthInfoResult,
  A1MobilePlanItem,
  A1OperatorCircleResult,
  IA1PlanProvider,
} from './a1.types.js';

function assertPlanSuccess(payload: Record<string, unknown>): void {
  // Normalize uppercase ERROR (mobile/bill endpoints) and lowercase error (DTH info endpoints)
  const errCode = String(payload.ERROR ?? payload.error ?? '0').trim();
  if (errCode !== '0') {
    const msg = String(payload.MESSAGE ?? payload.Message ?? payload.message ?? 'Lookup failed');
    throw new Error(msg);
  }
}

function normalizePlanGroups(rdata: unknown): Record<string, A1MobilePlanItem[]> {
  if (!rdata || typeof rdata !== 'object') return {};
  const result: Record<string, A1MobilePlanItem[]> = {};
  for (const [category, items] of Object.entries(rdata as Record<string, unknown>)) {
    if (!Array.isArray(items)) continue;
    result[category] = items
      .map((item) => {
        const obj = (item ?? {}) as Record<string, unknown>;
        const rs = Number(obj.rs ?? obj.amount ?? 0);
        if (!rs) return null;
        return {
          rs,
          validity: String(obj.validity ?? obj.Validity ?? 'N/A'),
          desc: String(obj.desc ?? obj.description ?? obj.benefits ?? ''),
          category,
        };
      })
      .filter((x): x is A1MobilePlanItem => Boolean(x));
  }
  return result;
}

export class A1PlanHttpProvider implements IA1PlanProvider {
  public readonly mode: 'a1_sandbox' | 'a1_live';
  private readonly http: AxiosInstance;
  private readonly username: string;
  private readonly pwd: string;

  constructor(config: PayzoConfig) {
    this.mode = config.a1Plan.baseUrl.includes('sandbox_api') ? 'a1_sandbox' : 'a1_live';
    this.username = config.a1Plan.username;
    this.pwd = config.a1Plan.password;
    this.http = axios.create({
      baseURL: config.a1Plan.baseUrl,
      timeout: config.a1Plan.timeoutMs,
    });
  }

  private authParams() {
    return { username: this.username, pwd: this.pwd };
  }

  async operatorCircleFetch(mobile: string): Promise<A1OperatorCircleResult> {
    const { data } = await this.http.get('/operatorCircleFetch', {
      params: { ...this.authParams(), mobileno: mobile },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);

    const planCircleCode = String(payload.CircleCode ?? '');
    const circleName = String(payload.Circle ?? '');
    const mapped =
      mapPlanApiCircleToA1Circle(planCircleCode) || mapPlanApiCircleToA1Circle(circleName);

    return {
      mobile: String(payload.Mobile ?? mobile),
      operator: String(payload.Operator ?? ''),
      opCode: String(payload.OpCode ?? ''),
      circle: mapped?.name ?? circleName,
      circleCode: planCircleCode,
      a1CircleCode: mapped?.a1CircleCode ?? (planCircleCode || '0'),
    };
  }

  async planFetch(
    operatorCode: string,
    circleCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }> {
    const mapped = mapPlanApiCircleToA1Circle(circleCode);
    const { data } = await this.http.get('/planFetch', {
      params: {
        ...this.authParams(),
        operatorcode: operatorCode,
        circle: mapped?.planApiCircleCode ?? circleCode,
      },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);
    return {
      operator: String(payload.Operator ?? operatorCode),
      categories: normalizePlanGroups(payload.RDATA),
    };
  }

  async rofferCheck(operatorCode: string, mobile: string): Promise<{ offers: A1MobilePlanItem[] }> {
    const { data } = await this.http.get('/rofferCheck', {
      params: { ...this.authParams(), operatorcode: operatorCode, mobileno: mobile },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);
    const rdata = Array.isArray(payload.RDATA) ? payload.RDATA : [];
    const offers: A1MobilePlanItem[] = rdata.map((item) => {
      const obj = (item ?? {}) as Record<string, unknown>;
      return {
        rs: Number(obj.rs ?? obj.price ?? 0),
        validity: String(obj.validity ?? 'Special Offer'),
        desc: String(obj.desc ?? obj.logdesc ?? ''),
        category: 'R-Offers',
      };
    });
    return { offers };
  }

  async dthOperatorCheck(vcNumber: string): Promise<{ operator: string; operatorCode: string }> {
    const { data } = await this.http.get('/dthOperatorCheck', {
      params: { ...this.authParams(), mobileno: vcNumber },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);
    return {
      operator: String(payload.Operator ?? payload.operator ?? ''),
      operatorCode: String(payload.OpCode ?? payload.operatorcode ?? ''),
    };
  }

  async dthInfoCheck(operatorCode: string, vcNumber: string): Promise<A1DthInfoResult> {
    const { data } = await this.http.get('/dthInfoCheck', {
      params: { ...this.authParams(), mobileno: vcNumber, operatorcode: operatorCode },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);

    const node =
      (Array.isArray(payload.DATA) ? payload.DATA[0] : payload.DATA) ??
      (Array.isArray(payload.RDATA) ? payload.RDATA[0] : payload.RDATA) ??
      payload;
    const info = (typeof node === 'object' && node !== null ? node : {}) as Record<string, unknown>;

    return {
      vcNumber: String(info.VC ?? info.vc ?? vcNumber),
      customerName: String(info.Name ?? info.customerName ?? info.CustomerName ?? 'Subscriber'),
      registeredMobile: info.RMN ? String(info.RMN) : undefined,
      balance: info.Balance !== undefined ? String(info.Balance) : undefined,
      nextRechargeDate: info.NextRechargeDate ? String(info.NextRechargeDate) : undefined,
      monthlyPlan: info.MonthlyRecharge ? String(info.MonthlyRecharge) : undefined,
      address: info.Address ? String(info.Address) : undefined,
      pinCode: info.PIN ? String(info.PIN) : undefined,
    };
  }

  async dthPlanFetch(
    operatorCode: string,
  ): Promise<{ operator: string; categories: Record<string, A1MobilePlanItem[]> }> {
    const { data } = await this.http.get('/dthPlanFetch', {
      params: { ...this.authParams(), operatorcode: operatorCode },
    });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);
    return {
      operator: String(payload.Operator ?? operatorCode),
      categories: normalizePlanGroups(payload.RDATA),
    };
  }

  async billFetch(params: {
    category: 'electricity' | 'mobile_postpaid' | 'fastag' | 'gas' | 'water' | 'broadband' | 'insurance' | 'credit_card';
    operatorCode: string;
    consumerNumber: string;
    value1?: string;
    value2?: string;
  }): Promise<A1BillFetchResult> {
    let endpoint = '/electricityBillFetch';
    const query: Record<string, string> = {
      ...this.authParams(),
      operatorcode: params.operatorCode,
    };

    if (params.category === 'mobile_postpaid') {
      endpoint = '/postpaidBillFetch';
      query.mobileno = params.consumerNumber;
    } else if (params.category === 'fastag') {
      endpoint = '/fastagBillFetch';
      query.vehicleno = params.consumerNumber;
    } else {
      query.billnumber = params.consumerNumber;
      if (params.value1) query.optional1 = params.value1;
      if (params.value2) query.optional2 = params.value2;
    }

    const { data } = await this.http.get(endpoint, { params: query });
    const payload = (data ?? {}) as Record<string, unknown>;
    assertPlanSuccess(payload);

    // Handle upstream spelling quirk: BILLDEATILS
    const details = (payload.BILLDEATILS ?? payload.BILLDETAILS ?? payload.RDATA ?? {}) as Record<
      string,
      unknown
    >;

    return {
      customerName: String(details.Name ?? details.CustomerName ?? 'Consumer'),
      dueAmount: Number(details.DueAmount ?? details.Amount ?? 0),
      dueDate: String(details.DueDate ?? ''),
      billNumber: String(details.BillNumber ?? params.consumerNumber),
      billDate: String(details.BillDate ?? new Date().toISOString().slice(0, 10)),
      balance: details.Balance !== undefined ? String(details.Balance) : undefined,
    };
  }
}
