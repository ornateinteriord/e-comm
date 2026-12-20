import { CARRIER_LOCATIONS } from '@/data/locations';
import { MOCK_PARTNERS } from '@/data/rides';
import { CARRIER_VEHICLES } from '@/data/vehicles';
import {
  CarrierLocation,
  CreateShipmentInput,
  FareEstimate,
  PackersQuoteInput,
  PackersQuoteResponse,
  ServiceType,
  ShipmentBooking,
  ShipmentStatus,
} from '@/types/booking';
import { apiRequest } from './apiClient';
import { IVaygoBookingService, ServiceResult } from './interfaces';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function computeDistanceKm(
  a: CarrierLocation,
  b: CarrierLocation,
  stop?: CarrierLocation | null,
): number {
  const seg = (p1: CarrierLocation, p2: CarrierLocation) => {
    const dx = (p1.mapX - p2.mapX) / 36;
    const dy = (p1.mapY - p2.mapY) / 36;
    return Math.sqrt(dx * dx + dy * dy) * 1.45;
  };
  const total = stop ? seg(a, stop) + seg(stop, b) : seg(a, b);
  return Math.max(2.5, Math.round(total * 10) / 10);
}

export class VaygoBookingService implements IVaygoBookingService {
  async searchLocations(query: string): Promise<ServiceResult<CarrierLocation[]>> {
    try {
      const res = await apiRequest<{ locations: CarrierLocation[] }>(
        `/api/vaygo/locations?q=${encodeURIComponent(query)}`,
      );
      return { data: res.locations, offlineFallback: false };
    } catch {
      await delay(100);
      const q = query.trim().toLowerCase();
      const filtered = q
        ? CARRIER_LOCATIONS.filter(
            (l) =>
              l.name.toLowerCase().includes(q) ||
              l.area.toLowerCase().includes(q) ||
              l.address.toLowerCase().includes(q),
          )
        : CARRIER_LOCATIONS;
      return { data: filtered, offlineFallback: true };
    }
  }

  async estimateFares(params: {
    serviceType: ServiceType;
    pickup: CarrierLocation;
    drop: CarrierLocation;
    intermediateStop?: CarrierLocation | null;
    helperRequired: boolean;
    protectionCover: boolean;
    promoCode?: string;
  }): Promise<ServiceResult<FareEstimate[]>> {
    try {
      const res = await apiRequest<{ estimates: FareEstimate[] }>('/api/vaygo/fares/estimate', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      return { data: res.estimates, offlineFallback: false };
    } catch {
      await delay(280);
      const { serviceType, pickup, drop, intermediateStop, helperRequired, protectionCover, promoCode } = params;
      const baseDist = computeDistanceKm(pickup, drop, intermediateStop);
      const promoValid = promoCode?.trim().toUpperCase() === 'VAYGO15';

      const estimates: FareEstimate[] = CARRIER_VEHICLES.map((v) => {
        const multiplier = serviceType === 'intercity' ? 2.6 : serviceType === 'packers' ? 1.8 : 1;
        const distanceKm = Math.round(baseDist * multiplier * 10) / 10;
        const durationMins = Math.max(12, Math.round(distanceKm * 2.8));
        const baseFare = v.baseFare;
        const distanceFare = Math.round(distanceKm * v.perKmRate);
        const helperCharge = helperRequired ? v.helperFee : 0;
        const protectionFee = protectionCover ? 35 : 0;
        const platformFee = Math.round((baseFare + distanceFare) * 0.05);
        const rawTotal = baseFare + distanceFare + helperCharge + protectionFee + platformFee;
        const discount = promoValid ? Math.min(180, Math.round(rawTotal * 0.15)) : 0;

        return {
          vehicleId: v.id,
          distanceKm,
          durationMins,
          etaMins: v.etaMins,
          baseFare,
          distanceFare,
          helperCharge,
          protectionFee,
          platformFee,
          discount,
          totalFare: Math.max(v.baseFare, rawTotal - discount),
        };
      });

      return { data: estimates, offlineFallback: true };
    }
  }

  async createBooking(input: CreateShipmentInput): Promise<ServiceResult<ShipmentBooking>> {
    try {
      const res = await apiRequest<{ booking: ShipmentBooking }>('/api/vaygo/bookings', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res.booking, offlineFallback: false };
    } catch {
      await delay(450);
      const partner =
        MOCK_PARTNERS[Math.floor(Math.random() * MOCK_PARTNERS.length)] ?? MOCK_PARTNERS[0];
      const booking: ShipmentBooking = {
        id: `VGO-${Math.floor(10000 + Math.random() * 89999)}`,
        ...input,
        status: input.scheduleMode === 'later' ? 'partner_assigned' : 'searching',
        pickupPin: String(Math.floor(1000 + Math.random() * 9000)),
        partner,
        createdAt: new Date().toISOString(),
        isSimulated: true,
      };
      return { data: booking, offlineFallback: true };
    }
  }

  async updateStatus(
    bookingId: string,
    status: ShipmentStatus,
  ): Promise<ServiceResult<ShipmentBooking | null>> {
    try {
      const res = await apiRequest<{ booking: ShipmentBooking }>(
        `/api/vaygo/bookings/${encodeURIComponent(bookingId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
      return { data: res.booking, offlineFallback: false };
    } catch {
      await delay(100);
      return { data: null, offlineFallback: true };
    }
  }

  async requestPackersQuote(
    input: PackersQuoteInput,
  ): Promise<ServiceResult<PackersQuoteResponse>> {
    try {
      const res = await apiRequest<PackersQuoteResponse>('/api/vaygo/packers-quote', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return { data: res, offlineFallback: false };
    } catch {
      await delay(380);
      const baseMap = {
        '1BHK': 3400,
        '2BHK': 5800,
        '3BHK': 8900,
        Villa: 14500,
        Office: 11200,
      };
      const base = baseMap[input.moveSize] ?? 4500;
      const floorPenalty =
        (input.hasLiftPickup ? 0 : input.pickupFloor * 350) +
        (input.hasLiftDrop ? 0 : input.dropFloor * 350);
      const tierMult = input.packingTier === 'premium' ? 1.32 : 1;
      const estimatedMin = Math.round((base + floorPenalty) * tierMult);

      return {
        data: {
          quoteId: `PKR-${Math.floor(100000 + Math.random() * 899999)}`,
          estimatedMin,
          estimatedMax: Math.round(estimatedMin * 1.18),
          assignedCrewSize: input.moveSize === '1BHK' ? 2 : input.moveSize === '2BHK' ? 3 : 5,
          recommendedTruck:
            input.moveSize === '1BHK' ? 'Mini Truck / 8ft Pickup' : '14ft / 17ft Container Truck',
          message: 'Simulated Packers & Movers quote generated locally (offline demo mode).',
        },
        offlineFallback: true,
      };
    }
  }
}

export const vaygoBookingService: IVaygoBookingService = new VaygoBookingService();
