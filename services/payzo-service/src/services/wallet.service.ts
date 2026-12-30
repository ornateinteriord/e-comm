import crypto from 'node:crypto';
import { PayzoUser } from '../models/PayzoUser.model.js';
import { LedgerTxType, WalletLedger } from '../models/WalletLedger.model.js';

function genLedgerId(): string {
  return `LDG${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export class WalletError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function debitWalletAtomic(params: {
  userId: string;
  amountPaise: number;
  referenceOrderId: string;
  idempotencyKey: string;
  note: string;
}) {
  const existing = await WalletLedger.findOne({ idempotencyKey: params.idempotencyKey }).lean();
  if (existing) return existing;

  const updated = await PayzoUser.findOneAndUpdate(
    { _id: params.userId, walletBalancePaise: { $gte: params.amountPaise } },
    { $inc: { walletBalancePaise: -params.amountPaise } },
    { new: true },
  );

  if (!updated) {
    throw new WalletError(400, 'INSUFFICIENT_WALLET_BALANCE', 'Insufficient Payzo Wallet balance.');
  }

  const balanceAfterPaise = Number(updated.walletBalancePaise);
  const balanceBeforePaise = balanceAfterPaise + params.amountPaise;

  return WalletLedger.create({
    ledgerId: genLedgerId(),
    userId: params.userId,
    txType: 'DEBIT',
    amountPaise: params.amountPaise,
    balanceBeforePaise,
    balanceAfterPaise,
    referenceOrderId: params.referenceOrderId,
    idempotencyKey: params.idempotencyKey,
    note: params.note,
  });
}

export async function creditWalletAtomic(params: {
  userId: string;
  amountPaise: number;
  txType: Extract<LedgerTxType, 'TOPUP' | 'REFUND' | 'COMMISSION'>;
  referenceOrderId?: string;
  idempotencyKey: string;
  note: string;
}) {
  const existing = await WalletLedger.findOne({ idempotencyKey: params.idempotencyKey }).lean();
  if (existing) return existing;

  const updated = await PayzoUser.findOneAndUpdate(
    { _id: params.userId },
    { $inc: { walletBalancePaise: params.amountPaise } },
    { new: true },
  );

  if (!updated) {
    throw new WalletError(404, 'USER_NOT_FOUND', 'Payzo user not found for wallet credit.');
  }

  const balanceAfterPaise = Number(updated.walletBalancePaise);
  const balanceBeforePaise = Math.max(0, balanceAfterPaise - params.amountPaise);

  return WalletLedger.create({
    ledgerId: genLedgerId(),
    userId: params.userId,
    txType: params.txType,
    amountPaise: params.amountPaise,
    balanceBeforePaise,
    balanceAfterPaise,
    referenceOrderId: params.referenceOrderId,
    idempotencyKey: params.idempotencyKey,
    note: params.note,
  });
}

export async function getWalletSummary(userId: string) {
  const [user, entries] = await Promise.all([
    PayzoUser.findById(userId).select('walletBalancePaise').lean(),
    WalletLedger.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const balancePaise = Number(user?.walletBalancePaise ?? 0);
  return {
    walletBalancePaise: balancePaise,
    walletBalance: Number((balancePaise / 100).toFixed(2)),
    ledger: entries,
  };
}
