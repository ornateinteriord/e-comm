import { PayzoServiceCategory } from '../models/RechargeOrder.model.js';

export interface CircleCatalogItem {
  code: string;
  a1CircleCode: string;
  planApiCircleCode: string;
  name: string;
}

export interface ExtraFieldConfig {
  key: 'value1' | 'value2';
  label: string;
  placeholder: string;
  required: boolean;
  helperText?: string;
}

export interface OperatorCatalogItem {
  id: string;
  serviceCategory: PayzoServiceCategory;
  name: string;
  a1OperatorCode: string;
  planApiOperatorCode: string;
  requiresBillFetch: boolean;
  accountLabel: string;
  accountPlaceholder: string;
  minAmount: number;
  maxAmount: number;
  extraFields: ExtraFieldConfig[];
}

export const TELECOM_CIRCLES: CircleCatalogItem[] = [
  { code: '13', a1CircleCode: '13', planApiCircleCode: '49', name: 'Andhra Pradesh' },
  { code: '17', a1CircleCode: '17', planApiCircleCode: '52', name: 'Bihar & Jharkhand' },
  { code: '5', a1CircleCode: '5', planApiCircleCode: '10', name: 'Delhi NCR' },
  { code: '12', a1CircleCode: '12', planApiCircleCode: '98', name: 'Gujarat' },
  { code: '9', a1CircleCode: '9', planApiCircleCode: '6', name: 'Karnataka' },
  { code: '14', a1CircleCode: '14', planApiCircleCode: '95', name: 'Kerala' },
  { code: '4', a1CircleCode: '4', planApiCircleCode: '90', name: 'Maharashtra & Goa' },
  { code: '3', a1CircleCode: '3', planApiCircleCode: '92', name: 'Mumbai' },
  { code: '1', a1CircleCode: '1', planApiCircleCode: '3', name: 'Punjab' },
  { code: '18', a1CircleCode: '18', planApiCircleCode: '70', name: 'Rajasthan' },
  { code: '8', a1CircleCode: '8', planApiCircleCode: '94', name: 'Tamil Nadu' },
  { code: '10', a1CircleCode: '10', planApiCircleCode: '54', name: 'UP East' },
  { code: '11', a1CircleCode: '11', planApiCircleCode: '97', name: 'UP West' },
  { code: '2', a1CircleCode: '2', planApiCircleCode: '51', name: 'West Bengal' },
];

export const OPERATOR_CATALOG: OperatorCatalogItem[] = [
  // Mobile Prepaid
  {
    id: 'op-airtel-pre',
    serviceCategory: 'mobile_prepaid',
    name: 'Airtel',
    a1OperatorCode: 'A',
    planApiOperatorCode: 'A',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 15000,
    extraFields: [],
  },
  {
    id: 'op-jio-pre',
    serviceCategory: 'mobile_prepaid',
    name: 'Reliance Jio',
    a1OperatorCode: 'RC',
    planApiOperatorCode: 'J',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 15000,
    extraFields: [],
  },
  {
    id: 'op-vi-pre',
    serviceCategory: 'mobile_prepaid',
    name: 'Vi (Vodafone Idea)',
    a1OperatorCode: 'V',
    planApiOperatorCode: 'V',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 15000,
    extraFields: [],
  },
  {
    id: 'op-bsnl-topup',
    serviceCategory: 'mobile_prepaid',
    name: 'BSNL Top-Up',
    a1OperatorCode: 'BT',
    planApiOperatorCode: 'B',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 15000,
    extraFields: [],
  },
  {
    id: 'op-bsnl-stv',
    serviceCategory: 'mobile_prepaid',
    name: 'BSNL Special (STV)',
    a1OperatorCode: 'BR',
    planApiOperatorCode: 'B',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 15000,
    extraFields: [],
  },

  // Mobile Postpaid
  {
    id: 'op-airtel-post',
    serviceCategory: 'mobile_postpaid',
    name: 'Airtel Postpaid',
    a1OperatorCode: 'PAT',
    planApiOperatorCode: 'PAT',
    requiresBillFetch: true,
    accountLabel: 'Postpaid Mobile Number',
    accountPlaceholder: 'Enter 10-digit postpaid number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'op-jio-post',
    serviceCategory: 'mobile_postpaid',
    name: 'Jio Postpaid',
    a1OperatorCode: 'JPO',
    planApiOperatorCode: 'JPO',
    requiresBillFetch: true,
    accountLabel: 'Postpaid Mobile Number',
    accountPlaceholder: 'Enter 10-digit postpaid number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'op-vi-post',
    serviceCategory: 'mobile_postpaid',
    name: 'Vi Postpaid',
    a1OperatorCode: 'IP',
    planApiOperatorCode: 'IP',
    requiresBillFetch: true,
    accountLabel: 'Postpaid Mobile Number',
    accountPlaceholder: 'Enter 10-digit postpaid number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },

  // DTH
  {
    id: 'op-ttv',
    serviceCategory: 'dth',
    name: 'Tata Play',
    a1OperatorCode: 'TTV',
    planApiOperatorCode: 'TTV',
    requiresBillFetch: false,
    accountLabel: 'Subscriber ID',
    accountPlaceholder: '10-digit Subscriber ID',
    minAmount: 50,
    maxAmount: 25000,
    extraFields: [],
  },
  {
    id: 'op-atv',
    serviceCategory: 'dth',
    name: 'Airtel Digital TV',
    a1OperatorCode: 'ATV',
    planApiOperatorCode: 'ATV',
    requiresBillFetch: false,
    accountLabel: 'Customer ID',
    accountPlaceholder: '10-digit Customer ID',
    minAmount: 50,
    maxAmount: 25000,
    extraFields: [],
  },
  {
    id: 'op-dtv',
    serviceCategory: 'dth',
    name: 'Dish TV',
    a1OperatorCode: 'DTV',
    planApiOperatorCode: 'DTV',
    requiresBillFetch: false,
    accountLabel: 'Viewing Card (VC) Number',
    accountPlaceholder: '11-digit VC Number',
    minAmount: 50,
    maxAmount: 25000,
    extraFields: [],
  },
  {
    id: 'op-vtv',
    serviceCategory: 'dth',
    name: 'Videocon d2h',
    a1OperatorCode: 'VTV',
    planApiOperatorCode: 'VTV',
    requiresBillFetch: false,
    accountLabel: 'Customer ID / VC Number',
    accountPlaceholder: 'Enter Customer ID',
    minAmount: 50,
    maxAmount: 25000,
    extraFields: [],
  },
  {
    id: 'op-stv',
    serviceCategory: 'dth',
    name: 'Sun Direct',
    a1OperatorCode: 'STV',
    planApiOperatorCode: 'STV',
    requiresBillFetch: false,
    accountLabel: 'Smart Card Number',
    accountPlaceholder: '11-digit Smart Card Number',
    minAmount: 50,
    maxAmount: 25000,
    extraFields: [],
  },

  // Electricity
  {
    id: 'bil-bescom',
    serviceCategory: 'electricity',
    name: 'BESCOM (Bengaluru)',
    a1OperatorCode: 'BESC',
    planApiOperatorCode: 'BESC',
    requiresBillFetch: true,
    accountLabel: 'Account ID / Consumer Number',
    accountPlaceholder: 'Enter BESCOM Account ID',
    minAmount: 10,
    maxAmount: 100000,
    extraFields: [],
  },
  {
    id: 'bil-msedcl',
    serviceCategory: 'electricity',
    name: 'MSEDCL Mahavitaran',
    a1OperatorCode: 'MSEDC',
    planApiOperatorCode: 'MSEDC',
    requiresBillFetch: true,
    accountLabel: 'Consumer Number',
    accountPlaceholder: '12-digit Consumer Number',
    minAmount: 10,
    maxAmount: 100000,
    extraFields: [
      {
        key: 'value1',
        label: 'Billing Unit (BU)',
        placeholder: 'e.g. 4621',
        required: true,
        helperText: '4-digit Billing Unit printed on your Mahavitaran bill',
      },
      {
        key: 'value2',
        label: 'Processing Cycle',
        placeholder: 'e.g. 02',
        required: false,
        helperText: 'Optional processing cycle if printed on bill',
      },
    ],
  },
  {
    id: 'bil-adani-elec',
    serviceCategory: 'electricity',
    name: 'Adani Electricity Mumbai',
    a1OperatorCode: 'RELM',
    planApiOperatorCode: 'RELM',
    requiresBillFetch: true,
    accountLabel: 'Account Number',
    accountPlaceholder: 'Enter 9-digit Account Number',
    minAmount: 10,
    maxAmount: 100000,
    extraFields: [
      {
        key: 'value1',
        label: 'Cycle Number',
        placeholder: 'e.g. 12',
        required: true,
        helperText: 'Billing cycle number from your statement',
      },
    ],
  },

  // Piped Gas
  {
    id: 'bil-mgl',
    serviceCategory: 'gas',
    name: 'Mahanagar Gas (MGL)',
    a1OperatorCode: 'MG',
    planApiOperatorCode: 'MG',
    requiresBillFetch: true,
    accountLabel: 'CA Number',
    accountPlaceholder: 'Enter CA Number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [
      {
        key: 'value1',
        label: 'Bill Group Number',
        placeholder: 'e.g. 01',
        required: true,
        helperText: 'Required by Mahanagar Gas',
      },
    ],
  },
  {
    id: 'bil-igl',
    serviceCategory: 'gas',
    name: 'Indraprastha Gas (IGL)',
    a1OperatorCode: 'IG',
    planApiOperatorCode: 'IG',
    requiresBillFetch: true,
    accountLabel: 'BP Number',
    accountPlaceholder: 'Enter BP Number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'bil-adani-gas',
    serviceCategory: 'gas',
    name: 'Adani Total Gas',
    a1OperatorCode: 'AG',
    planApiOperatorCode: 'AG',
    requiresBillFetch: true,
    accountLabel: 'Customer ID',
    accountPlaceholder: 'Enter Customer ID',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'bil-guj-gas',
    serviceCategory: 'gas',
    name: 'Gujarat Gas',
    a1OperatorCode: 'GG',
    planApiOperatorCode: 'GG',
    requiresBillFetch: true,
    accountLabel: 'Customer ID',
    accountPlaceholder: 'Enter Customer ID',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },

  // Water & Broadband & Credit Card
  {
    id: 'bil-bwssb',
    serviceCategory: 'water',
    name: 'BWSSB Water Supply',
    a1OperatorCode: 'BWSS',
    planApiOperatorCode: 'BWSS',
    requiresBillFetch: true,
    accountLabel: 'RR Number',
    accountPlaceholder: 'Enter RR Number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'bil-act',
    serviceCategory: 'broadband',
    name: 'ACT Fibernet',
    a1OperatorCode: 'ACTB',
    planApiOperatorCode: 'ACTB',
    requiresBillFetch: true,
    accountLabel: 'Account / User ID',
    accountPlaceholder: 'Enter ACT Account Number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'bil-jiofiber',
    serviceCategory: 'broadband',
    name: 'JioFiber Postpaid',
    a1OperatorCode: 'JFB',
    planApiOperatorCode: 'JFB',
    requiresBillFetch: true,
    accountLabel: 'Service ID / Registered Mobile',
    accountPlaceholder: 'Enter JioFiber Number',
    minAmount: 10,
    maxAmount: 50000,
    extraFields: [],
  },

  // FASTag
  {
    id: 'bil-icici-fastag',
    serviceCategory: 'fastag',
    name: 'ICICI Bank FASTag',
    a1OperatorCode: 'ICF',
    planApiOperatorCode: 'ICF',
    requiresBillFetch: true,
    accountLabel: 'Vehicle Registration Number',
    accountPlaceholder: 'e.g. MH12AB1234',
    minAmount: 100,
    maxAmount: 50000,
    extraFields: [],
  },
  {
    id: 'bil-nhai-fastag',
    serviceCategory: 'fastag',
    name: 'NHAI / IHMCL FASTag',
    a1OperatorCode: 'NHF',
    planApiOperatorCode: 'NHF',
    requiresBillFetch: true,
    accountLabel: 'Vehicle Registration Number',
    accountPlaceholder: 'e.g. KA03AB1234',
    minAmount: 100,
    maxAmount: 50000,
    extraFields: [],
  },

  // Insurance
  {
    id: 'bil-icici-pru',
    serviceCategory: 'insurance',
    name: 'ICICI Prudential Life Insurance',
    a1OperatorCode: 'ICP',
    planApiOperatorCode: 'ICP',
    requiresBillFetch: true,
    accountLabel: 'Policy Number',
    accountPlaceholder: 'Enter Policy Number',
    minAmount: 100,
    maxAmount: 200000,
    extraFields: [
      {
        key: 'value1',
        label: 'Date of Birth (DD-MM-YYYY)',
        placeholder: 'DD-MM-YYYY',
        required: true,
        helperText: 'Policyholder DOB required by insurer',
      },
    ],
  },
  {
    id: 'bil-tata-aia',
    serviceCategory: 'insurance',
    name: 'Tata AIA Life Insurance',
    a1OperatorCode: 'TAI',
    planApiOperatorCode: 'TAI',
    requiresBillFetch: true,
    accountLabel: 'Policy Number',
    accountPlaceholder: 'Enter Policy Number',
    minAmount: 100,
    maxAmount: 200000,
    extraFields: [
      {
        key: 'value1',
        label: 'Date of Birth (DD-MM-YYYY)',
        placeholder: 'DD-MM-YYYY',
        required: true,
        helperText: 'Policyholder DOB required by insurer',
      },
    ],
  },

  // Google Play Gift Card
  {
    id: 'op-gplay',
    serviceCategory: 'google_play',
    name: 'Google Play Gift Code',
    a1OperatorCode: 'GLF',
    planApiOperatorCode: 'GLF',
    requiresBillFetch: false,
    accountLabel: '10-Digit Mobile Number (Receives Code via SMS)',
    accountPlaceholder: 'Enter 10-digit mobile number',
    minAmount: 10,
    maxAmount: 5000,
    extraFields: [],
  },
];

export function mapPlanApiCircleToA1Circle(planApiCircleOrCode: string): CircleCatalogItem | undefined {
  const q = planApiCircleOrCode.trim().toLowerCase();
  return TELECOM_CIRCLES.find(
    (c) =>
      c.planApiCircleCode.toLowerCase() === q ||
      c.a1CircleCode.toLowerCase() === q ||
      c.name.toLowerCase() === q,
  );
}

export function findOperatorByCodeOrName(input: string): OperatorCatalogItem | undefined {
  const q = input.trim().toLowerCase();
  return OPERATOR_CATALOG.find(
    (op) =>
      op.id.toLowerCase() === q ||
      op.a1OperatorCode.toLowerCase() === q ||
      op.planApiOperatorCode.toLowerCase() === q ||
      op.name.toLowerCase() === q,
  );
}
