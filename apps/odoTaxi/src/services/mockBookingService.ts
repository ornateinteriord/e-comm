import { MOCK_LOCATIONS } from '@/data/locations';
import { MOCK_DRIVERS } from '@/data/rides';
import { VEHICLE_OPTIONS } from '@/data/vehicles';
import {
  BookingRecord,
  CreateBookingInput,
  FareEstimate,
  MockLocation,
  RentalPackage,
  RideStatus,
  TripType,
} from '@/types/booking';
import { apiRequest } from './apiClient';
import { IBookingService } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function computeDistanceKm(a: MockLocation, b: MockLocation): number {
  const dx = (a.mapX - b.mapX) / 38;
  const dy = (a.mapY - b.mapY) / 38;
  const raw = Math.sqrt(dx * dx + dy * dy) * 1.35;
  return Math.max(2.2, Math.round(raw * 10) / 10);
}

export class MockBookingService implements IBookingService {
  async searchLocations(query: string): Promise<MockLocation[]> {
    try {
      const res = await apiRequest<{ locations: MockLocation[] }>(
        `/api/odotaxi/locations?q=${encodeURIComponent(query)}`,
      );
      return res.locations;
    } catch {
      await delay(120);
      const q = query.trim().toLowerCase();
      if (!q) return MOCK_LOCATIONS;
      return MOCK_LOCATIONS.filter(
        (loc) =>
          loc.name.toLowerCase().includes(q) ||
          loc.area.toLowerCase().includes(q) ||
          loc.address.toLowerCase().includes(q),
      );
    }
  }

  async estimateFares(params: {
    tripType: TripType;
    pickup: MockLocation;
    drop: MockLocation;
    rentalPackage?: RentalPackage;
    outstationRoundTrip?: boolean;
    promoCode?: string;
  }): Promise<FareEstimate[]> {
    try {
      const res = await apiRequest<{ estimates: FareEstimate[] }>(
        '/api/odotaxi/fares/estimate',
        {
          method: 'POST',
          body: JSON.stringify(params),
        },
      );
      return res.estimates;
    } catch {
      await delay(300);
      const { tripType, pickup, drop, rentalPackage, outstationRoundTrip, promoCode } = params;
      const baseDist = computeDistanceKm(pickup, drop);
      const promoValid = promoCode?.trim().toUpperCase() === 'ODOLIME';

      return VEHICLE_OPTIONS.map((v) => {
        let distanceKm = baseDist;
        let durationMins = Math.max(9, Math.round(baseDist * 3.1));
        let distanceFare = Math.round(distanceKm * v.perKmRate + durationMins * v.perMinRate);
        let baseFare = v.baseFare;

        if (tripType === 'rental' && rentalPackage) {
          distanceKm = rentalPackage.includedKm;
          durationMins = rentalPackage.hours * 60;
          baseFare = Math.round(v.baseFare * 2.4 * rentalPackage.multiplier);
          distanceFare = Math.round(rentalPackage.includedKm * v.perKmRate * 0.75);
        } else if (tripType === 'outstation') {
          const multiplier = outstationRoundTrip ? 1.85 : 1.05;
          distanceKm = Math.round(Math.max(baseDist * 4.5, 65) * (outstationRoundTrip ? 2 : 1));
          durationMins = Math.round(distanceKm * 1.35);
          baseFare = Math.round(v.baseFare * 3.2);
          distanceFare = Math.round(distanceKm * v.perKmRate * multiplier * 0.85);
        }

        const platformFee = Math.round((baseFare + distanceFare) * 0.06);
        const rawTotal = baseFare + distanceFare + platformFee;
        const discount = promoValid ? Math.min(75, Math.round(rawTotal * 0.15)) : 0;

        return {
          vehicleId: v.id,
          distanceKm,
          durationMins,
          etaMins: v.etaMins,
          baseFare,
          distanceFare,
          platformFee,
          discount,
          totalFare: Math.max(v.baseFare, rawTotal - discount),
        };
      });
    }
  }

  async createBooking(input: CreateBookingInput): Promise<BookingRecord> {
    try {
      const res = await apiRequest<{ booking: BookingRecord }>('/api/odotaxi/bookings', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.booking;
    } catch {
      await delay(500);
      const driver =
        MOCK_DRIVERS[Math.floor(Math.random() * MOCK_DRIVERS.length)] ?? MOCK_DRIVERS[0];
      const id = `ODO-${Math.floor(10000 + Math.random() * 89999)}`;
      const ridePin = String(Math.floor(1000 + Math.random() * 9000));

      return {
        id,
        tripType: input.tripType,
        pickup: input.pickup,
        drop: input.drop,
        vehicle: input.vehicle,
        fare: input.fare,
        scheduleMode: input.scheduleMode,
        scheduledAt: input.scheduledAt,
        rentalPackage: input.rentalPackage,
        outstationRoundTrip: input.outstationRoundTrip,
        paymentMethod: input.paymentMethod,
        status: input.scheduleMode === 'later' ? 'driver_assigned' : 'searching',
        ridePin,
        driver,
        createdAt: new Date().toISOString(),
        isSimulated: true,
      };
    }
  }

  async updateRideStatus(bookingId: string, status: RideStatus): Promise<BookingRecord | null> {
    try {
      const res = await apiRequest<{ booking: BookingRecord }>(
        `/api/odotaxi/bookings/${encodeURIComponent(bookingId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
      return res.booking;
    } catch {
      await delay(120);
      return null;
    }
  }
}

export const bookingService: IBookingService = new MockBookingService();
