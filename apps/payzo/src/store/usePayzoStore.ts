import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { INITIAL_TRANSACTIONS } from '@/data/mockData';
import { PaymentMethod, PayzoTransaction, PayzoUser, SavedBiller } from '@/types/payzo';

interface PayzoState {
  user: PayzoUser | null;
  transactions: PayzoTransaction[];
  setUser: (user: PayzoUser) => void;
  updateProfile: (patch: Partial<Pick<PayzoUser, 'name' | 'email' | 'phone' | 'preferredPayment'>>) => void;
  addSavedBiller: (biller: SavedBiller) => void;
  removeSavedBiller: (id: string) => void;
  addTransaction: (tx: PayzoTransaction) => void;
  deductWallet: (amount: number) => void;
  logout: () => void;
}

export const usePayzoStore = create<PayzoState>()(
  persist(
    (set) => ({
      user: {
        id: 'pzo-usr-01',
        name: 'Aarav Mehta',
        phone: '9876543210',
        email: 'aarav.mehta@payzo.demo',
        walletBalance: 2450,
        preferredPayment: 'upi',
        savedBillers: [
          {
            id: 'sb-1',
            nickname: 'Home Electricity',
            category: 'electricity',
            billerOrOperator: 'BESCOM (Bengaluru)',
            accountNumber: '1049283710',
          },
          {
            id: 'sb-2',
            nickname: 'Primary Mobile',
            category: 'mobile',
            billerOrOperator: 'Jio',
            accountNumber: '9876543210',
          },
        ],
      },
      transactions: INITIAL_TRANSACTIONS,
      setUser: (user) => set({ user }),
      updateProfile: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      addSavedBiller: (biller) =>
        set((state) => ({
          user: state.user
            ? { ...state.user, savedBillers: [...state.user.savedBillers, biller] }
            : null,
        })),
      removeSavedBiller: (id) =>
        set((state) => ({
          user: state.user
            ? { ...state.user, savedBillers: state.user.savedBillers.filter((b) => b.id !== id) }
            : null,
        })),
      addTransaction: (tx) =>
        set((state) => ({ transactions: [tx, ...state.transactions] })),
      deductWallet: (amount) =>
        set((state) => ({
          user: state.user
            ? { ...state.user, walletBalance: Math.max(0, state.user.walletBalance - amount) }
            : null,
        })),
      logout: () => set({ user: null }),
    }),
    { name: 'payzo-app-demo' },
  ),
);

export type { PaymentMethod };
