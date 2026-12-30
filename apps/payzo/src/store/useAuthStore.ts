import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PayzoUser } from '@/types/payzo';

interface PayzoAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: PayzoUser | null;
  setSession: (payload: { accessToken: string; refreshToken?: string | null; user: PayzoUser }) => void;
  setTokens: (accessToken: string, refreshToken?: string | null) => void;
  setUser: (user: PayzoUser) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<PayzoAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: ({ accessToken, refreshToken, user }) =>
        set({
          accessToken,
          refreshToken: refreshToken ?? null,
          user,
        }),
      setTokens: (accessToken, refreshToken) =>
        set((state) => ({
          accessToken,
          refreshToken: refreshToken ?? state.refreshToken,
        })),
      setUser: (user) => set({ user }),
      clearAuth: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
        }),
    }),
    { name: 'payzo-auth-v1' },
  ),
);
