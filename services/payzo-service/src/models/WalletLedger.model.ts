import mongoose, { Document, Schema } from 'mongoose';

export type LedgerTxType = 'TOPUP' | 'DEBIT' | 'REFUND' | 'COMMISSION';

export interface IWalletLedger extends Document {
  ledgerId: string;
  userId: string;
  txType: LedgerTxType;
  amountPaise: number;
  balanceBeforePaise: number;
  balanceAfterPaise: number;
  referenceOrderId?: string;
  idempotencyKey: string;
  note: string;
  createdAt: Date;
}

const walletLedgerSchema = new Schema<IWalletLedger>(
  {
    ledgerId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    txType: { type: String, enum: ['TOPUP', 'DEBIT', 'REFUND', 'COMMISSION'], required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    balanceBeforePaise: { type: Number, required: true, min: 0 },
    balanceAfterPaise: { type: Number, required: true, min: 0 },
    referenceOrderId: { type: String, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    note: { type: String, required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'payzo_wallet_ledger',
  },
);

walletLedgerSchema.index({ userId: 1, createdAt: -1 });

export const WalletLedger = mongoose.model<IWalletLedger>('PayzoWalletLedger', walletLedgerSchema);
