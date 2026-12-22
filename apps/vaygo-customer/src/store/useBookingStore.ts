import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { StopLocation } from '@/components/map/MapLibreRouteMap';

interface VayGoBookingDraftState {
  serviceMode: 'trucks' | 'packers';
  tripScope: 'within_city' | 'outstation';
  pickup: StopLocation;
  drop: StopLocation;
  selectedKey: string;
  withHelper: boolean;
  helperCount: number;
  helperServiceType: 'loading' | 'unloading' | 'both';
  loadSize: 'few_items' | '1bhk' | '2bhk' | '3bhk' | 'office';
  floorsWithoutLift: number;
  packingMaterial: boolean;
  packageDescription: string;
  setServiceMode: (v: 'trucks' | 'packers') => void;
  setTripScope: (v: 'within_city' | 'outstation') => void;
  setPickup: (next: StopLocation | ((prev: StopLocation) => StopLocation)) => void;
  setDrop: (next: StopLocation | ((prev: StopLocation) => StopLocation)) => void;
  swapStops: () => void;
  setSelectedKey: (k: string) => void;
  setHelperOptions: (patch: { withHelper?: boolean; helperCount?: number; helperServiceType?: 'loading' | 'unloading' | 'both' }) => void;
  setPackersOptions: (patch: { loadSize?: 'few_items' | '1bhk' | '2bhk' | '3bhk' | 'office'; floorsWithoutLift?: number; packingMaterial?: boolean }) => void;
  setPackageDescription: (v: string) => void;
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

export const useBookingStore = create<VayGoBookingDraftState>()(
  persist(
    (set) => ({
      serviceMode: 'trucks',
      tripScope: 'within_city',
      pickup: emptyStop(),
      drop: emptyStop(),
      selectedKey: '',
      withHelper: false,
      helperCount: 1,
      helperServiceType: 'both',
      loadSize: '1bhk',
      floorsWithoutLift: 0,
      packingMaterial: true,
      packageDescription: '',
      setServiceMode: (serviceMode) => set({ serviceMode }),
      setTripScope: (tripScope) => set({ tripScope }),
      setPickup: (next) =>
        set((s) => ({ pickup: typeof next === 'function' ? next(s.pickup) : next })),
      setDrop: (next) =>
        set((s) => ({ drop: typeof next === 'function' ? next(s.drop) : next })),
      swapStops: () =>
        set((s) => ({
          pickup: { ...s.drop, name: s.pickup.name, phone: s.pickup.phone },
          drop: { ...s.pickup, name: s.drop.name, phone: s.drop.phone },
        })),
      setSelectedKey: (selectedKey) => set({ selectedKey }),
      setHelperOptions: (patch) => set((s) => ({ ...s, ...patch })),
      setPackersOptions: (patch) => set((s) => ({ ...s, ...patch })),
      setPackageDescription: (packageDescription) => set({ packageDescription }),
      resetDraft: () =>
        set({
          serviceMode: 'trucks',
          tripScope: 'within_city',
          pickup: emptyStop(),
          drop: emptyStop(),
          selectedKey: '',
          withHelper: false,
          helperCount: 1,
          helperServiceType: 'both',
          loadSize: '1bhk',
          floorsWithoutLift: 0,
          packingMaterial: true,
          packageDescription: '',
        }),
    }),
    { name: 'vaygo-booking-draft-v1' },
  ),
);
