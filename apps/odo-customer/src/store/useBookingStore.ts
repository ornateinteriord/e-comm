import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StopLocation } from '@/components/map/MapLibreRouteMap';

interface OdoBookingDraftState {
  pickup: StopLocation;
  drop: StopLocation;
  selectedType: string;
  setPickup: (next: StopLocation | ((prev: StopLocation) => StopLocation)) => void;
  setDrop: (next: StopLocation | ((prev: StopLocation) => StopLocation)) => void;
  swapStops: () => void;
  setSelectedType: (t: string) => void;
  resetDraft: () => void;
}

const emptyStop = (): StopLocation => ({
  name: '',
  phone: '',
  line1: '',
  city: '',
  state: '',
  pincode: '',
});

export const useBookingStore = create<OdoBookingDraftState>()(
  persist(
    (set) => ({
      pickup: emptyStop(),
      drop: emptyStop(),
      selectedType: '',
      setPickup: (next) =>
        set((s) => ({ pickup: typeof next === 'function' ? next(s.pickup) : next })),
      setDrop: (next) =>
        set((s) => ({ drop: typeof next === 'function' ? next(s.drop) : next })),
      swapStops: () =>
        set((s) => ({
          pickup: { ...s.drop, name: s.pickup.name, phone: s.pickup.phone },
          drop: { ...s.pickup, name: s.drop.name, phone: s.drop.phone },
        })),
      setSelectedType: (selectedType) => set({ selectedType }),
      resetDraft: () =>
        set({
          pickup: emptyStop(),
          drop: emptyStop(),
          selectedType: '',
        }),
    }),
    { name: 'odotaxi-booking-draft-v1' },
  ),
);
