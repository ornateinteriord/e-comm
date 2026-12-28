import 'dotenv/config';
import express, { Express, Request, Response } from 'express';
import cors from 'cors';

const app: Express = express();
const PORT = Number(process.env.PAYZO_SERVICE_PORT ?? 4013);

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ?? 'http://localhost:5182,http://127.0.0.1:5182'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

const PLANS = [
  { id: 'pl-1', operator: 'Jio', category: 'popular', amount: 299, validity: '28 Days', data: '1.5 GB/day', benefits: 'Unlimited Calls + 100 SMS/day' },
  { id: 'pl-2', operator: 'Jio', category: 'unlimited', amount: 349, validity: '28 Days', data: '2 GB/day', benefits: 'Unlimited 5G + JioCloud' },
  { id: 'pl-3', operator: 'Jio', category: 'data', amount: 175, validity: '28 Days', data: '10 GB', benefits: 'Data Add-on + OTT Pack' },
  { id: 'pl-4', operator: 'Jio', category: 'annual', amount: 3599, validity: '365 Days', data: '2.5 GB/day', benefits: 'Annual 5G Unlimited' },
  { id: 'pl-5', operator: 'Airtel', category: 'popular', amount: 349, validity: '28 Days', data: '1.5 GB/day', benefits: 'Unlimited Calls + Wynk' },
  { id: 'pl-6', operator: 'Airtel', category: 'unlimited', amount: 549, validity: '56 Days', data: '2 GB/day', benefits: 'Unlimited 5G + Xstream' },
  { id: 'pl-7', operator: 'Vi', category: 'popular', amount: 299, validity: '28 Days', data: '1.5 GB/day', benefits: 'Weekend Data Rollover' },
  { id: 'pl-8', operator: 'BSNL', category: 'popular', amount: 199, validity: '30 Days', data: '2 GB/day', benefits: 'Unlimited Voice + SMS' },
  { id: 'pl-9', operator: 'Tata Play', category: 'dth', amount: 360, validity: '30 Days', data: 'HD Pack', benefits: '185+ Channels + Sports' },
  { id: 'pl-10', operator: 'Airtel Digital TV', category: 'dth', amount: 315, validity: '30 Days', data: 'Family Pack', benefits: '160+ Regional & Entertainment' },
];

const BILLERS = [
  { id: 'bil-bescom', category: 'electricity', name: 'BESCOM (Bengaluru)', sampleConsumerId: '1049283710' },
  { id: 'bil-msedcl', category: 'electricity', name: 'MSEDCL Mahavitaran', sampleConsumerId: '4490123881' },
  { id: 'bil-bwssb', category: 'water', name: 'BWSSB Water Supply', sampleConsumerId: 'WTR-883920' },
  { id: 'bil-igl', category: 'gas', name: 'Indraprastha Gas (IGL)', sampleConsumerId: 'IGL-204910' },
  { id: 'bil-act', category: 'broadband', name: 'ACT Fibernet', sampleConsumerId: 'ACT-992014' },
  { id: 'bil-jiofiber', category: 'broadband', name: 'JioFiber Postpaid', sampleConsumerId: 'JF-551029' },
  { id: 'bil-fastag', category: 'fastag', name: 'NHAI / ICICI FASTag', sampleConsumerId: 'KA03AB1234' },
  { id: 'bil-hdfc-cc', category: 'credit_card', name: 'HDFC Bank Credit Card', sampleConsumerId: '4321-XXXX-9910' },
];

const transactionsDb: Record<string, unknown>[] = [];
const supportDb: Record<string, unknown>[] = [];
const usersDb = new Map<string, Record<string, unknown>>();

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'payzo-service', mode: 'simulated-demo' });
});

app.get('/api/payzo/plans', (req: Request, res: Response) => {
  const op = String(req.query.operator ?? '').trim().toLowerCase();
  const plans = op ? PLANS.filter((p) => p.operator.toLowerCase() === op) : PLANS;
  res.json({ plans });
});

app.get('/api/payzo/billers', (req: Request, res: Response) => {
  const cat = String(req.query.category ?? '').trim().toLowerCase();
  const billers = cat ? BILLERS.filter((b) => b.category === cat) : BILLERS;
  res.json({ billers });
});

app.post('/api/payzo/bills/fetch', (req: Request, res: Response) => {
  const { billerId, consumerNumber } = req.body ?? {};
  const biller = BILLERS.find((b) => b.id === billerId);
  if (!biller || !String(consumerNumber ?? '').trim()) {
    res.status(400).json({ error: 'Valid biller and consumer number are required.' });
    return;
  }

  const seed = String(consumerNumber)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const amount = 350 + (seed % 2400);

  res.json({
    bill: {
      billerId: biller.id,
      billerName: biller.name,
      category: biller.category,
      consumerNumber: String(consumerNumber).trim(),
      customerName: 'Aarav Mehta (Demo)',
      billDate: new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      amount,
      isSimulated: true,
    },
  });
});

app.get('/api/payzo/transactions', (_req: Request, res: Response) => {
  res.json({ transactions: transactionsDb });
});

app.post('/api/payzo/pay', (req: Request, res: Response) => {
  const { type, categoryLabel, billerOrOperator, accountNumber, amount, paymentMethod, promoCode } =
    req.body ?? {};
  const numAmount = Number(amount ?? 0);
  if (!billerOrOperator || !accountNumber || numAmount <= 0) {
    res.status(400).json({ error: 'Invalid payment payload.' });
    return;
  }

  const promoValid = String(promoCode ?? '').trim().toUpperCase() === 'PAYZO50' && numAmount >= 100;
  const discount = promoValid ? 50 : 0;
  const finalAmount = Math.max(1, numAmount - discount);

  const tx = {
    id: `PZO-${Math.floor(10000 + Math.random() * 89999)}`,
    type: type === 'bill' ? 'bill' : 'recharge',
    categoryLabel: categoryLabel || 'Recharge',
    billerOrOperator,
    accountNumber,
    amount: numAmount,
    discount,
    finalAmount,
    paymentMethod: paymentMethod || 'upi',
    status: 'success',
    createdAt: new Date().toISOString(),
    promoApplied: promoValid ? 'PAYZO50' : undefined,
    isSimulated: true,
  };

  transactionsDb.unshift(tx);
  res.status(201).json({ transaction: tx });
});

app.post('/api/payzo/auth/request-otp', (req: Request, res: Response) => {
  const { phone } = req.body ?? {};
  const digits = String(phone ?? '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }
  res.json({ sent: true, demoHint: '1234' });
});

app.post('/api/payzo/auth/verify-otp', (req: Request, res: Response) => {
  const { phone, otp, name, email } = req.body ?? {};
  const digits = String(phone ?? '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10 || !/^\d{4}$/.test(String(otp ?? '').trim())) {
    res.status(400).json({ error: 'Please enter a valid 4-digit simulated OTP (e.g. 1234).' });
    return;
  }

  const existing = usersDb.get(digits);
  const user = existing ?? {
    id: `pzo-usr-${Date.now()}`,
    name: String(name ?? '').trim() || 'Aarav Mehta',
    phone: digits,
    email: String(email ?? '').trim() || 'aarav.mehta@payzo.demo',
    walletBalance: 2450,
    preferredPayment: 'upi',
    savedBillers: [
      { id: 'sb-1', nickname: 'Home Electricity', category: 'electricity', billerOrOperator: 'BESCOM (Bengaluru)', accountNumber: '1049283710' },
      { id: 'sb-2', nickname: 'Primary Mobile', category: 'mobile', billerOrOperator: 'Jio', accountNumber: '9876543210' },
    ],
  };

  usersDb.set(digits, user);
  res.json({ user });
});

app.post('/api/payzo/support', (req: Request, res: Response) => {
  const { category, transactionId, subject, description } = req.body ?? {};
  if (!subject?.trim() || !description?.trim()) {
    res.status(400).json({ error: 'Subject and description are required.' });
    return;
  }

  const ticket = {
    ticketId: `PSUP-${Math.floor(100000 + Math.random() * 899999)}`,
    category: category || 'Payments',
    transactionId,
    subject,
    description,
    submittedAt: new Date().toISOString(),
    status: 'open',
    message: 'Support ticket logged on Payzo backend (simulated demo).',
  };
  supportDb.unshift(ticket);
  res.status(201).json(ticket);
});

app.listen(PORT, () => {
  console.log(`[payzo-service] listening on http://localhost:${PORT}`);
});
