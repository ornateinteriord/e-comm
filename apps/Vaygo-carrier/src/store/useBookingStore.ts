import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CARRIER_LOCATIONS, CITIES, GOODS_CATEGORIES } from '@/data/locations';
import { INITIAL_SHIPMENT_HISTORY } from '@/data/rides';
import {
  CarrierLocation,
  FareEstimate,
  PaymentMethod,
  ScheduleMode,
  ServiceType,
  ShipmentBooking,
  ShipmentStatus,
  VehicleClassId,
} from '@/types/booking';

interface BookingState {
  selectedCity: string;
  serviceType: ServiceType;
  pickup: CarrierLocation | null;
  drop: CarrierLocation | null;
  intermediateStop: CarrierLocation | null;
  goodsType: string;
  goodsWeightKg: number;
  helperRequired: boolean;
  protectionCover: boolean;
  scheduleMode: ScheduleMode;
  scheduledAt: string;
  promoCode: string;
  selectedVehicleId: VehicleClassId;
  paymentMethod: PaymentMethod;
  estimates: FareEstimate[];
  offlineFallback: boolean;
  activeBooking: ShipmentBooking | null;
  shipmentHistory: ShipmentBooking[];

  setSelectedCity: (city: string) => void;
  setServiceType: (type: ServiceType) => void;
  setPickup: (loc: CarrierLocation | null) => void;
  setDrop: (loc: CarrierLocation | null) => void;
  setIntermediateStop: (loc: CarrierLocation | null) => void;
  swapLocations: () => void;
  setGoodsType: (goods: string) => void;
  setGoodsWeightKg: (kg: number) => void;
  setHelperRequired: (val: boolean) => void;
  setProtectionCover: (val: boolean) => void;
  setScheduleMode: (mode: ScheduleMode) => void;
  setScheduledAt: (dt: string) => void;
  setPromoCode: (code: string) => void;
  setSelectedVehicleId: (id: VehicleClassId) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setEstimates: (estimates: FareEstimate[], offlineFallback: boolean) => void;
  setActiveBooking: (booking: ShipmentBooking | null) => void;
  addBookingToHistory: (booking: ShipmentBooking) => void;
  updateActiveBookingStatus: (status: ShipmentStatus) => void;
  cancelBooking: (bookingId: string) => void;
  rebookFromHistory: (record: ShipmentBooking) => void;
  resetFlow: () => void;
}

export const useBookingStore = create<BookingState>()(
  persist(
    (set) => ({
      selectedCity: CITIES[0],
      serviceType: 'intracity',
      pickup: CARRIER_LOCATIONS[0],
      drop: CARRIER_LOCATIONS[2],
      intermediateStop: null,
      goodsType: GOODS_CATEGORIES[0],
      goodsWeightKg: 250,
      helperRequired: false,
      protectionCover: true,
      scheduleMode: 'now',
      scheduledAt: '',
      promoCode: '',
      selectedVehicleId: 'mini_truck',
      paymentMethod: 'upi',
      estimates: [],
      offlineFallback: false,
      activeBooking: null,
      shipmentHistory: INITIAL_SHIPMENT_HISTORY,

      setSelectedCity: (selectedCity) => set({ selectedCity }),
      setServiceType: (serviceType) => set({ serviceType, estimates: [] }),
      setPickup: (pickup) => set({ pickup, estimates: [] }),
      setDrop: (drop) => set({ drop, estimates: [] }),
      setIntermediateStop: (intermediateStop) => set({ intermediateStop, estimates: [] }),
      swapLocations: () =>
        set((state) => ({
          pickup: state.drop,
          drop: state.pickup,
          estimates: [],
        })),
      setGoodsType: (goodsType) => set({ goodsType }),
      setGoodsWeightKg: (goodsWeightKg) => set({ goodsWeightKg }),
      setHelperRequired: (helperRequired) => set({ helperRequired, estimates: [] }),
      setProtectionCover: (protectionCover) => set({ protectionCover, estimates: [] }),
      setScheduleMode: (scheduleMode) => set({ scheduleMode }),
      setScheduledAt: (scheduledAt) => set({ scheduledAt }),
      setPromoCode: (promoCode) => set({ promoCode }),
      setSelectedVehicleId: (selectedVehicleId) => set({ selectedVehicleId }),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setEstimates: (estimates, offlineFallback) => set({ estimates, offlineFallback }),
      setActiveBooking: (activeBooking) => set({ activeBooking }),
      addBookingToHistory: (booking) =>
        set((state) => ({ shipmentHistory: [booking, ...state.shipmentHistory] })),
      updateActiveBookingStatus: (status) =>
        set((state) => {
          if (!state.activeBooking) return state;
          const updated: ShipmentBooking = { ...state.activeBooking, status };
          return {
            activeBooking: updated,
            shipmentHistory: state.shipmentHistory.map((r) => (r.id === updated.id ? updated : r)),
          };
        }),
      cancelBooking: (bookingId) =>
        set((state) => ({
          activeBooking:
            state.activeBooking?.id === bookingId
              ? { ...state.activeBooking, status: 'cancelled' }
              : state.activeBooking,
          shipmentHistory: state.shipmentHistory.map((r) =>
            r.id === bookingId ? { ...r, status: 'cancelled' } : r,
          ),
        })),
      rebookFromHistory: (record) =>
        set({
          serviceType: record.serviceType,
          pickup: record.pickup,
          drop: record.drop,
          intermediateStop: record.intermediateStop ?? null,
          goodsType: record.goodsType,
          goodsWeightKg: record.goodsWeightKg,
          helperRequired: record.helperRequired,
          protectionCover: record.protectionCover,
          selectedVehicleId: record.vehicle.id,
          paymentMethod: record.paymentMethod,
          scheduleMode: 'now',
          activeBooking: null,
          estimates: [],
        }),
      resetFlow: () => set({ activeBooking: null, estimates: [] }),
    }),
    { name: 'vaygo-carrier-booking-demo' },
  ),
);
