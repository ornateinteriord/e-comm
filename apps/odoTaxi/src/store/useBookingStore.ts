import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { MOCK_LOCATIONS } from '@/data/locations';
import { RENTAL_PACKAGES } from '@/data/packages';
import { INITIAL_RIDE_HISTORY } from '@/data/rides';
import {
  BookingRecord,
  FareEstimate,
  MockLocation,
  PaymentMethod,
  RentalPackage,
  RideStatus,
  ScheduleMode,
  TripType,
  VehicleId,
} from '@/types/booking';

interface BookingState {
  tripType: TripType;
  pickup: MockLocation | null;
  drop: MockLocation | null;
  scheduleMode: ScheduleMode;
  scheduledAt: string;
  rentalPackage: RentalPackage;
  outstationRoundTrip: boolean;
  promoCode: string;
  selectedVehicleId: VehicleId;
  paymentMethod: PaymentMethod;
  estimates: FareEstimate[];
  activeBooking: BookingRecord | null;
  rideHistory: BookingRecord[];

  setTripType: (tripType: TripType) => void;
  setPickup: (loc: MockLocation | null) => void;
  setDrop: (loc: MockLocation | null) => void;
  swapLocations: () => void;
  setScheduleMode: (mode: ScheduleMode) => void;
  setScheduledAt: (dt: string) => void;
  setRentalPackage: (pkg: RentalPackage) => void;
  setOutstationRoundTrip: (roundTrip: boolean) => void;
  setPromoCode: (code: string) => void;
  setSelectedVehicleId: (id: VehicleId) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setEstimates: (estimates: FareEstimate[]) => void;
  setActiveBooking: (booking: BookingRecord | null) => void;
  addBookingToHistory: (booking: BookingRecord) => void;
  updateActiveBookingStatus: (status: RideStatus) => void;
  cancelBooking: (bookingId: string) => void;
  rebookFromHistory: (record: BookingRecord) => void;
  resetFlow: () => void;
}

export const useBookingStore = create<BookingState>()(
  persist(
    (set) => ({
      tripType: 'city',
      pickup: MOCK_LOCATIONS[0],
      drop: MOCK_LOCATIONS[2],
      scheduleMode: 'now',
      scheduledAt: '',
      rentalPackage: RENTAL_PACKAGES[1],
      outstationRoundTrip: false,
      promoCode: '',
      selectedVehicleId: 'mini',
      paymentMethod: 'upi',
      estimates: [],
      activeBooking: null,
      rideHistory: INITIAL_RIDE_HISTORY,

      setTripType: (tripType) => set({ tripType, estimates: [] }),
      setPickup: (pickup) => set({ pickup, estimates: [] }),
      setDrop: (drop) => set({ drop, estimates: [] }),
      swapLocations: () =>
        set((state) => ({
          pickup: state.drop,
          drop: state.pickup,
          estimates: [],
        })),
      setScheduleMode: (scheduleMode) => set({ scheduleMode }),
      setScheduledAt: (scheduledAt) => set({ scheduledAt }),
      setRentalPackage: (rentalPackage) => set({ rentalPackage, estimates: [] }),
      setOutstationRoundTrip: (outstationRoundTrip) => set({ outstationRoundTrip, estimates: [] }),
      setPromoCode: (promoCode) => set({ promoCode }),
      setSelectedVehicleId: (selectedVehicleId) => set({ selectedVehicleId }),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setEstimates: (estimates) => set({ estimates }),
      setActiveBooking: (activeBooking) => set({ activeBooking }),
      addBookingToHistory: (booking) =>
        set((state) => ({
          rideHistory: [booking, ...state.rideHistory],
        })),
      updateActiveBookingStatus: (status) =>
        set((state) => {
          if (!state.activeBooking) return state;
          const updated: BookingRecord = { ...state.activeBooking, status };
          return {
            activeBooking: updated,
            rideHistory: state.rideHistory.map((r) => (r.id === updated.id ? updated : r)),
          };
        }),
      cancelBooking: (bookingId) =>
        set((state) => ({
          activeBooking:
            state.activeBooking?.id === bookingId
              ? { ...state.activeBooking, status: 'cancelled' }
              : state.activeBooking,
          rideHistory: state.rideHistory.map((r) =>
            r.id === bookingId ? { ...r, status: 'cancelled' } : r,
          ),
        })),
      rebookFromHistory: (record) =>
        set({
          tripType: record.tripType,
          pickup: record.pickup,
          drop: record.drop,
          selectedVehicleId: record.vehicle.id,
          paymentMethod: record.paymentMethod,
          scheduleMode: 'now',
          activeBooking: null,
          estimates: [],
        }),
      resetFlow: () =>
        set({
          activeBooking: null,
          estimates: [],
        }),
    }),
    {
      name: 'odotaxi-booking-demo',
    },
  ),
);
