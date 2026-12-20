import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { SavedPlace, UserProfile } from '@/types/auth';

interface AuthState {
  user: UserProfile | null;
  setUser: (user: UserProfile) => void;
  updateProfile: (patch: Partial<Pick<UserProfile, 'name' | 'email' | 'phone' | 'preferredPayment'>>) => void;
  addSavedPlace: (place: SavedPlace) => void;
  removeSavedPlace: (id: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: {
        id: 'usr-demo-01',
        role: 'user',
        name: 'Aarav Sharma',
        phone: '+91 98765 43210',
        email: 'aarav.sharma@odotaxi.demo',
        memberSince: '2025-08-12',
        preferredPayment: 'upi',
        savedPlaces: [
          {
            id: 'sp-home',
            label: 'Home',
            locationId: 'loc-indiranagar',
            address: '100 Feet Road, Indiranagar, Bengaluru',
          },
          {
            id: 'sp-work',
            label: 'Work',
            locationId: 'loc-mgroad',
            address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru',
          },
        ],
      },
      setUser: (user) => set({ user }),
      updateProfile: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      addSavedPlace: (place) =>
        set((state) => ({
          user: state.user
            ? {
                ...state.user,
                savedPlaces: [...state.user.savedPlaces, place],
              }
            : null,
        })),
      removeSavedPlace: (id) =>
        set((state) => ({
          user: state.user
            ? {
                ...state.user,
                savedPlaces: state.user.savedPlaces.filter((p) => p.id !== id),
              }
            : null,
        })),
      logout: () => set({ user: null }),
    }),
    {
      name: 'odotaxi-auth-demo',
    },
  ),
);
