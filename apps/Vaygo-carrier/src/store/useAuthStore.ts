import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SavedAddress, UserProfile } from '@/types/auth';

interface AuthState {
  user: UserProfile | null;
  setUser: (user: UserProfile) => void;
  updateProfile: (
    patch: Partial<Pick<UserProfile, 'name' | 'email' | 'phone' | 'preferredPayment'>>,
  ) => void;
  addSavedAddress: (addr: SavedAddress) => void;
  removeSavedAddress: (id: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: {
        id: 'vgo-usr-demo',
        role: 'user',
        name: 'Rohan Verma',
        phone: '+91 98765 43210',
        email: 'rohan.verma@vaygo.carrier',
        memberSince: '2025-09-10',
        preferredPayment: 'upi',
        savedAddresses: [
          {
            id: 'va-1',
            label: 'Warehouse',
            locationId: 'vloc-peenya',
            address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru',
          },
          {
            id: 'va-2',
            label: 'Office',
            locationId: 'vloc-koramangala',
            address: '80 Feet Road, Koramangala, Bengaluru',
          },
        ],
      },
      setUser: (user) => set({ user }),
      updateProfile: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      addSavedAddress: (addr) =>
        set((state) => ({
          user: state.user
            ? { ...state.user, savedAddresses: [...state.user.savedAddresses, addr] }
            : null,
        })),
      removeSavedAddress: (id) =>
        set((state) => ({
          user: state.user
            ? {
                ...state.user,
                savedAddresses: state.user.savedAddresses.filter((a) => a.id !== id),
              }
            : null,
        })),
      logout: () => set({ user: null }),
    }),
    { name: 'vaygo-carrier-auth-demo' },
  ),
);
