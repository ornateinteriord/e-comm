import { Request, Response } from 'express';
import { createLogger } from '@ornate/logger';
import {
  MobilityBooking,
  MobilityBrand,
  VaygoPackersQuote,
} from '../models/mobility-booking.model.js';
import { getDeliverySettings } from '../models/delivery-settings.model.js';

const log = createLogger('mobility-booking-controller');

const NOTIFICATION_SERVICE_URL = (
  process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:4010'
).replace(/\/+$/, '');

const PAYMENT_SERVICE_URL = (
  process.env.PAYMENT_SERVICE_URL || 'http://localhost:4007'
).replace(/\/+$/, '');

interface MapPoint {
  mapX: number;
  mapY: number;
}

const ODOTAXI_DRIVERS = [
  { id: 'drv-101', name: 'Raghavendra K.', rating: 4.92, tripsCount: 1840, vehicleModel: 'White Suzuki Swift Dzire', plateNumber: 'KA-03-MZ-4821', phoneMasked: '+91 98*** **410' },
  { id: 'drv-102', name: 'Karthik Rao', rating: 4.86, tripsCount: 1120, vehicleModel: 'Lime-Black Bajaj RE Auto', plateNumber: 'KA-05-AD-9034', phoneMasked: '+91 97*** **218' },
  { id: 'drv-103', name: 'Arjun Menon', rating: 4.95, tripsCount: 2390, vehicleModel: 'Silver Toyota Innova Crysta', plateNumber: 'KA-01-NV-7712', phoneMasked: '+91 99*** **885' },
  { id: 'drv-104', name: 'Suresh Gowda', rating: 4.81, tripsCount: 740, vehicleModel: 'Black Ather 450X', plateNumber: 'KA-04-EV-1190', phoneMasked: '+91 96*** **632' },
];

const VAYGO_PARTNERS = [
  { id: 'prt-201', name: 'Mahesh Yadav', rating: 4.91, deliveriesCount: 1420, vehicleModel: 'Tata Ace Gold Diesel', plateNumber: 'KA-02-C-8841', phoneMasked: '+91 98*** **312' },
  { id: 'prt-202', name: 'Vikram Singh', rating: 4.87, deliveriesCount: 980, vehicleModel: 'Mahindra Bolero Pik-Up 8ft', plateNumber: 'KA-01-AG-5190', phoneMasked: '+91 97*** **745' },
  { id: 'prt-203', name: 'Imran Pasha', rating: 4.94, deliveriesCount: 2150, vehicleModel: 'Piaggio Ape Xtra LDX', plateNumber: 'KA-05-D-3029', phoneMasked: '+91 99*** **104' },
  { id: 'prt-204', name: 'Deepak Nair', rating: 4.85, deliveriesCount: 640, vehicleModel: 'Eicher Pro 14ft Container', plateNumber: 'KA-53-B-9914', phoneMasked: '+91 96*** **558' },
];

function fireAndForgetPost(baseUrl: string, path: string, payload: Record<string, unknown>): void {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .catch((err) => {
      log.debug({ err: err?.message, path }, 'Mobility side-effect skipped (non-blocking)');
    })
    .finally(() => clearTimeout(timeout));
}

function computeOdoDistanceKm(a: MapPoint, b: MapPoint): number {
  const dx = (a.mapX - b.mapX) / 38;
  const dy = (a.mapY - b.mapY) / 38;
  const raw = Math.sqrt(dx * dx + dy * dy) * 1.35;
  return Math.max(2.2, Math.round(raw * 10) / 10);
}

function computeVaygoDistanceKm(a: MapPoint, b: MapPoint, stop?: MapPoint | null): number {
  const seg = (p1: MapPoint, p2: MapPoint) => {
    const dx = (p1.mapX - p2.mapX) / 36;
    const dy = (p1.mapY - p2.mapY) / 36;
    return Math.sqrt(dx * dx + dy * dy) * 1.45;
  };
  const total = stop ? seg(a, stop) + seg(stop, b) : seg(a, b);
  return Math.max(2.5, Math.round(total * 10) / 10);
}

export async function estimateOdoTaxiFares(req: Request, res: Response): Promise<void> {
  const { tripType, pickup, drop, rentalPackage, outstationRoundTrip, promoCode } = req.body ?? {};
  if (!pickup || !drop) {
    res.status(400).json({ error: 'pickup and drop are required' });
    return;
  }

  const settings = await getDeliverySettings();
  const keyMap = [
    { id: 'bike', cfg: settings.taxiRates.bike_taxi, etaMins: 2 },
    { id: 'auto', cfg: settings.taxiRates.auto, etaMins: 3 },
    { id: 'mini', cfg: settings.taxiRates.hatchback, etaMins: 4 },
    { id: 'sedan', cfg: settings.taxiRates.sedan, etaMins: 5 },
    { id: 'suv', cfg: settings.taxiRates.suv, etaMins: 7 },
  ];

  const baseDist = computeOdoDistanceKm(pickup, drop);
  const promoValid = String(promoCode ?? '').trim().toUpperCase() === 'ODOLIME';

  const estimates = keyMap.map(({ id, cfg, etaMins }) => {
    const baseFareNum = Math.round((cfg?.baseFarePaise || 0) / 100);
    const perKmRate = Math.round((cfg?.perKmPaise || 0) / 100);
    let distanceKm = baseDist;
    let durationMins = Math.max(9, Math.round(baseDist * 3.1));
    let distanceFare = Math.round(Math.max(0, distanceKm - (cfg?.baseDistanceKm || 0)) * perKmRate);
    let baseFare = baseFareNum;

    if (tripType === 'rental' && rentalPackage) {
      distanceKm = Number(rentalPackage.includedKm ?? 20);
      durationMins = Number(rentalPackage.hours ?? 2) * 60;
      baseFare = Math.round(baseFareNum * 2.4 * Number(rentalPackage.multiplier ?? 1));
      distanceFare = Math.round(distanceKm * perKmRate * 0.75);
    } else if (tripType === 'outstation') {
      const multiplier = outstationRoundTrip ? 1.85 : 1.05;
      distanceKm = Math.round(Math.max(baseDist * 4.5, 65) * (outstationRoundTrip ? 2 : 1));
      durationMins = Math.round(distanceKm * 1.35);
      baseFare = Math.round(baseFareNum * 3.2);
      distanceFare = Math.round(distanceKm * perKmRate * multiplier * 0.85);
    }

    const platformFee = Math.round((baseFare + distanceFare) * ((cfg?.gstPercent ?? 5) / 100));
    const rawTotal = baseFare + distanceFare + platformFee;
    const discount = promoValid ? Math.min(75, Math.round(rawTotal * 0.15)) : 0;

    return {
      vehicleId: id,
      distanceKm,
      durationMins,
      etaMins,
      baseFare,
      distanceFare,
      platformFee,
      discount,
      totalFare: Math.max(baseFareNum, rawTotal - discount),
    };
  });

  res.json({ estimates });
}

export async function estimateVaygoFares(req: Request, res: Response): Promise<void> {
  const {
    serviceType,
    pickup,
    drop,
    intermediateStop,
    helperRequired,
    protectionCover,
    promoCode,
  } = req.body ?? {};
  if (!pickup || !drop) {
    res.status(400).json({ error: 'pickup and drop are required.' });
    return;
  }

  const settings = await getDeliverySettings();
  const helperBaseFee = Math.round((settings.tataAceHelperFares?.loadingOrUnloadingFarePaise || 0) / 100);
  const keyMap = [
    { id: 'three_wheeler', cfg: settings.carrierRates.auto, etaMins: 6 },
    { id: 'mini_truck', cfg: settings.carrierRates.tata_ace, etaMins: 8 },
    { id: 'pickup_8ft', cfg: settings.carrierRates.pickup_8ft, etaMins: 11 },
    { id: 'container_14ft', cfg: settings.carrierRates.truck_14ft, etaMins: 16 },
  ];

  const baseDist = computeVaygoDistanceKm(pickup, drop, intermediateStop);
  const promoValid = String(promoCode ?? '').trim().toUpperCase() === 'VAYGO15';

  const estimates = keyMap.map(({ id, cfg, etaMins }) => {
    const multiplier =
      serviceType === 'intercity' ? settings.vaygoOutstation.perKmMultiplier || 1 : 1;
    const distanceKm = Math.round(baseDist * 10) / 10;
    const durationMins = Math.max(12, Math.round(distanceKm * 2.8));
    const baseFare = Math.round((cfg?.baseFarePaise || 0) / 100);
    const perKmRate = Math.round(((cfg?.perKmPaise || 0) * multiplier) / 100);
    const distanceFare = Math.round(Math.max(0, distanceKm - (cfg?.baseDistanceKm || 0)) * perKmRate);
    const helperCharge = helperRequired && id === 'mini_truck' ? helperBaseFee : 0;
    const protectionFee = protectionCover ? 35 : 0;
    const platformFee = Math.round((baseFare + distanceFare) * ((cfg?.gstPercent ?? 5) / 100));
    const rawTotal = baseFare + distanceFare + helperCharge + protectionFee + platformFee;
    const discount = promoValid ? Math.min(180, Math.round(rawTotal * 0.15)) : 0;

    return {
      vehicleId: id,
      distanceKm,
      durationMins,
      etaMins,
      baseFare,
      distanceFare,
      helperCharge,
      protectionFee,
      platformFee,
      discount,
      totalFare: Math.max(baseFare, rawTotal - discount),
    };
  });

  res.json({ estimates });
}

export function listMobilityBookingsHandler(brand: MobilityBrand) {
  return async (_req: Request, res: Response): Promise<void> => {
    try {
      const docs = await MobilityBooking.find({ brand }).sort({ createdAt: -1 }).limit(200);
      res.json({ bookings: docs.map((d) => d.toJSON()) });
    } catch (err) {
      log.error({ err, brand }, 'Failed to list mobility bookings');
      res.status(500).json({ error: 'Failed to load bookings.' });
    }
  };
}

export function createMobilityBookingHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const input = (req.body ?? {}) as Record<string, unknown>;
      if (!input.pickup || !input.drop || !input.vehicle || !input.fare) {
        res.status(400).json({
          error:
            brand === 'odotaxi'
              ? 'Invalid booking payload'
              : 'Invalid shipment booking payload.',
        });
        return;
      }

      const isOdo = brand === 'odotaxi';
      const bookingId = `${isOdo ? 'ODO' : 'VGO'}-${Math.floor(10000 + Math.random() * 89999)}`;
      const status =
        input.scheduleMode === 'later'
          ? isOdo
            ? 'driver_assigned'
            : 'partner_assigned'
          : 'searching';
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      const assignee = isOdo
        ? ODOTAXI_DRIVERS[Math.floor(Math.random() * ODOTAXI_DRIVERS.length)] ?? ODOTAXI_DRIVERS[0]
        : VAYGO_PARTNERS[Math.floor(Math.random() * VAYGO_PARTNERS.length)] ?? VAYGO_PARTNERS[0];
      const createdAtIso = new Date().toISOString();

      const payload: Record<string, unknown> = {
        ...input,
        ...(isOdo ? { ridePin: pin, driver: assignee } : { pickupPin: pin, partner: assignee }),
        isSimulated: true,
      };

      const doc = await MobilityBooking.create({
        brand,
        bookingId,
        status,
        payload,
        createdAtIso,
      });

      const fareObj = (input.fare ?? {}) as Record<string, unknown>;
      const totalFareRupees = Number(fareObj.totalFare ?? 0);

      fireAndForgetPost(PAYMENT_SERVICE_URL, '/api/v1/payments/mobility-record', {
        brand,
        bookingId,
        amountRupees: totalFareRupees,
        method: String(input.paymentMethod ?? 'upi'),
        userId: input.userId ? String(input.userId) : undefined,
      });

      fireAndForgetPost(NOTIFICATION_SERVICE_URL, '/api/v1/notifications/mobility-event', {
        brand,
        eventType: 'booking_created',
        referenceId: bookingId,
        metadata: { status, totalFare: totalFareRupees },
      });

      res.status(201).json({ booking: doc.toJSON() });
    } catch (err) {
      log.error({ err, brand }, 'Failed to create mobility booking');
      res.status(500).json({ error: 'Failed to create booking.' });
    }
  };
}

export function updateMobilityBookingStatusHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { status } = req.body ?? {};
      const found = await MobilityBooking.findOneAndUpdate(
        { brand, bookingId: id },
        { $set: { status: String(status ?? '') } },
        { new: true },
      );
      if (!found) {
        res.status(404).json({
          error: brand === 'odotaxi' ? 'Booking not found' : 'Shipment booking not found.',
        });
        return;
      }

      fireAndForgetPost(NOTIFICATION_SERVICE_URL, '/api/v1/notifications/mobility-event', {
        brand,
        eventType: 'booking_status_updated',
        referenceId: found.bookingId,
        metadata: { status: found.status },
      });

      res.json({ booking: found.toJSON() });
    } catch (err) {
      log.error({ err, brand }, 'Failed to update mobility booking status');
      res.status(500).json({ error: 'Failed to update booking status.' });
    }
  };
}

export async function createVaygoPackersQuote(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { moveSize, pickupFloor, dropFloor, hasLiftPickup, hasLiftDrop, packingTier, phone } =
      body;
    if (!moveSize || !phone) {
      res.status(400).json({ error: 'Move size and phone number are required.' });
      return;
    }

    const baseMap: Record<string, number> = {
      '1BHK': 3400,
      '2BHK': 5800,
      '3BHK': 8900,
      Villa: 14500,
      Office: 11200,
    };
    const moveSizeStr = String(moveSize);
    const base = baseMap[moveSizeStr] ?? 4500;
    const floorPenalty =
      (hasLiftPickup ? 0 : Number(pickupFloor ?? 0) * 350) +
      (hasLiftDrop ? 0 : Number(dropFloor ?? 0) * 350);
    const tierMult = packingTier === 'premium' ? 1.32 : 1;
    const estimatedMin = Math.round((base + floorPenalty) * tierMult);

    const quote = {
      quoteId: `PKR-${Math.floor(100000 + Math.random() * 899999)}`,
      estimatedMin,
      estimatedMax: Math.round(estimatedMin * 1.18),
      assignedCrewSize: moveSizeStr === '1BHK' ? 2 : moveSizeStr === '2BHK' ? 3 : 5,
      recommendedTruck:
        moveSizeStr === '1BHK' ? 'Mini Truck / 8ft Pickup' : '14ft / 17ft Container Truck',
      message: 'Simulated Packers & Movers quote generated by order-service.',
    };

    await VaygoPackersQuote.create({
      ...quote,
      input: body,
      createdAtIso: new Date().toISOString(),
    });

    res.status(201).json(quote);
  } catch (err) {
    log.error({ err }, 'Failed to create Vaygo packers quote');
    res.status(500).json({ error: 'Failed to generate quote.' });
  }
}
