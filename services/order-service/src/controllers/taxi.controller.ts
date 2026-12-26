import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import type {
  DeliveryGeoPoint,
  DeliveryStopLocation,
  TaxiRideStatus,
  TaxiVehicleRateConfig,
  TaxiVehicleType,
} from '@ornate/types';
import {
  TAXI_VEHICLE_KEYS,
  calculateTaxiFare,
  mergeTaxiRates,
  TaxiRide,
  ITaxiRide,
} from '../models/taxi-ride.model.js';
import { getDeliverySettings, updateDeliverySettings } from '../models/delivery-settings.model.js';
import {
  DEFAULT_PICKUP_GEOFENCE_METERS,
  calculateHaversineKm,
  formatDropAreaLabel,
  generateDeliveryOtp,
  maskDropLocationUntilPickup,
  validateStopGeofence,
} from '../domain/delivery-lifecycle.js';
import { createThrottledDispatchSweeper, isOnlinePartnerStale } from '../services/dispatch-engine.service.js';
import { geocodeStopLocation, isBroadCountryCentroid } from '../utils/geocode.js';
import { createLogger } from '@ornate/logger';

const log = createLogger('taxi-controller');

const ACTIVE_TAXI_STATUSES: readonly TaxiRideStatus[] = [
  'searching_driver',
  'driver_assigned',
  'driver_accepted',
  'arrived_pickup',
  'in_progress',
] as const;

const TAXI_TRANSITIONS: Record<TaxiRideStatus, readonly TaxiRideStatus[]> = {
  payment_pending: ['searching_driver', 'cancelled'],
  searching_driver: ['driver_assigned', 'cancelled'],
  driver_assigned: ['driver_accepted', 'searching_driver', 'cancelled'],
  driver_accepted: ['arrived_pickup', 'searching_driver', 'cancelled'],
  arrived_pickup: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

function sanitizeRideForPartner(ride: Record<string, any>) {
  const obj: Record<string, any> = { ...ride, id: ride.id || String(ride._id) };
  delete obj.startOtp;

  const unlocked = Boolean(
    ride.startOtpVerified || ride.status === 'in_progress' || ride.status === 'completed',
  );
  obj.isDropLocked = !unlocked;
  if (ride.dropLocation) {
    obj.dropAreaLabel = formatDropAreaLabel(ride.dropLocation);
    if (!unlocked) {
      obj.dropLocation = {
        ...maskDropLocationUntilPickup(ride.dropLocation),
        name: 'Drop Destination Locked',
        line1: 'Drop address unlocks after verifying passenger Start PIN',
      };
    }
  }
  return obj;
}

function getAuthDb() {
  const conn = mongoose.connection as unknown as {
    getClient?: () => { db: (name: string) => mongoose.mongo.Db };
    client?: { db: (name: string) => mongoose.mongo.Db };
    useDb: (name: string) => { db?: mongoose.mongo.Db };
  };
  const dbName = process.env.AUTH_DB_NAME ?? 'ornate_auth';
  const client = typeof conn.getClient === 'function' ? conn.getClient() : conn.client;
  return client ? client.db(dbName) : conn.useDb(dbName).db!;
}

function getTaxiRideQuery(idOrCode: string | string[] | undefined) {
  const id = Array.isArray(idOrCode) ? idOrCode[0] : String(idOrCode || '');
  return mongoose.Types.ObjectId.isValid(id)
    ? { $or: [{ _id: new mongoose.Types.ObjectId(id) }, { rideCode: id }] }
    : { rideCode: id };
}

function isTaxiVehicleType(value: unknown): value is TaxiVehicleType {
  return (
    typeof value === 'string' &&
    (TAXI_VEHICLE_KEYS as readonly string[]).includes(value)
  );
}

function verifyRazorpaySignature(
  orderId?: string,
  paymentId?: string,
  signature?: string,
): { ok: boolean; paymentRef: string } {
  const keyId = process.env.RAZORPAY_KEY_ID ?? '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? '';
  const isMock = !keySecret || keySecret.includes('mock') || keyId.includes('mock') || keyId.includes('XXXX');

  if (isMock) {
    return {
      ok: true,
      paymentRef: paymentId || `pay_test_${Date.now()}`,
    };
  }

  if (!orderId || !paymentId || !signature) {
    return { ok: false, paymentRef: '' };
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return {
    ok: expected === signature,
    paymentRef: paymentId,
  };
}

async function resolveStopCoords(stop: Partial<DeliveryStopLocation>): Promise<DeliveryStopLocation> {
  const normalized: DeliveryStopLocation = {
    name: String(stop.name || '').trim() || 'Passenger',
    phone: String(stop.phone || '').trim() || '0000000000',
    line1: String(stop.line1 || '').trim(),
    line2: stop.line2 ? String(stop.line2).trim() : '',
    city: String(stop.city || '').trim() || 'Local',
    state: stop.state ? String(stop.state).trim() : '',
    pincode: String(stop.pincode || '').trim() || '000000',
    lat:
      typeof stop.lat === 'number' && Number.isFinite(stop.lat) && !isBroadCountryCentroid(stop.lat, stop.lng)
        ? stop.lat
        : undefined,
    lng:
      typeof stop.lng === 'number' && Number.isFinite(stop.lng) && !isBroadCountryCentroid(stop.lat, stop.lng)
        ? stop.lng
        : undefined,
  };

  if (typeof normalized.lat !== 'number' || typeof normalized.lng !== 'number') {
    const geo = await geocodeStopLocation(normalized, { timeoutMs: 1400, maxQueries: 2 });
    if (geo) {
      normalized.lat = geo.lat;
      normalized.lng = geo.lng;
    }
  }
  return normalized;
}

async function computeRoadDistanceAndEta(
  pickup: DeliveryStopLocation,
  drop: DeliveryStopLocation,
): Promise<{ distanceKm: number; estimatedDurationMin: number }> {
  if (
    typeof pickup.lat === 'number' &&
    typeof pickup.lng === 'number' &&
    typeof drop.lat === 'number' &&
    typeof drop.lng === 'number'
  ) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1800);
      const url = `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${drop.lng},${drop.lat}?overview=false`;
      const resp = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as {
          routes?: Array<{ distance?: number; duration?: number }>;
        };
        const route = json?.routes?.[0];
        if (typeof route?.distance === 'number' && route.distance > 0) {
          const distanceKm = Math.max(0.5, Number((route.distance / 1000).toFixed(1)));
          const estimatedDurationMin = Math.max(5, Math.round((route.duration || 0) / 60) + 2);
          return { distanceKm, estimatedDurationMin };
        }
      }
    } catch {
      // Fallback to Haversine below
    }

    const crowKm = calculateHaversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng);
    if (typeof crowKm === 'number') {
      const roadKm = Math.max(0.8, Number((crowKm * 1.25).toFixed(1)));
      const eta = Math.max(6, Math.round(roadKm * 2.8) + 3);
      return { distanceKm: roadKm, estimatedDurationMin: eta };
    }
  }

  return { distanceKm: 5, estimatedDurationMin: 16 };
}

interface TaxiPartnerDoc {
  _id: mongoose.Types.ObjectId;
  partnerId: string;
  name: string;
  email?: string;
  mobileNumber: string;
  vehicleType: TaxiVehicleType;
  vehicleModel?: string;
  vehicleNumber: string;
  city?: string;
  status: string;
  isActive: boolean;
  availabilityStatus?: string;
  rating?: number;
  totalTrips?: number;
  currentLocation?: DeliveryGeoPoint;
  lastActiveAt?: Date | string;
}

async function fetchEligibleTaxiDrivers(params: {
  vehicleType?: TaxiVehicleType;
  pickupLocation: DeliveryStopLocation;
  maxRadiusKm?: number;
  declinedPartnerIds?: string[];
}) {
  const authDb = getAuthDb();
  const [partners, activeRides] = await Promise.all([
    authDb
      .collection('delivery_partners')
      .find({ status: 'active', isActive: true, kycStatus: 'verified', partnerProgram: 'taxi' })
      .toArray() as unknown as Promise<TaxiPartnerDoc[]>,
    TaxiRide.find({ status: { $in: [...ACTIVE_TAXI_STATUSES] } })
      .select('driverDetails.partnerId rideCode')
      .lean(),
  ]);

  const busyMap = new Map<string, string>();
  for (const r of activeRides) {
    const pid = r.driverDetails?.partnerId;
    if (pid) busyMap.set(pid, r.rideCode);
  }

  // Keep online ODOO partners online until they explicitly toggle offline themselves
  const declined = new Set(params.declinedPartnerIds || []);
  const radiusKm = params.maxRadiusKm ?? 25;

  const ranked = partners
    .map((p) => {
      const dist =
        typeof params.pickupLocation.lat === 'number' &&
        typeof params.pickupLocation.lng === 'number' &&
        typeof p.currentLocation?.lat === 'number' &&
        typeof p.currentLocation?.lng === 'number'
          ? calculateHaversineKm(
              p.currentLocation.lat,
              p.currentLocation.lng,
              params.pickupLocation.lat,
              params.pickupLocation.lng,
            )
          : undefined;
      const isOnline = p.availabilityStatus === 'online';
      const isBusy = busyMap.has(p.partnerId);
      const isDeclined = declined.has(p.partnerId);
      const matchesVehicle = !params.vehicleType || p.vehicleType === params.vehicleType;
      const withinRadius = typeof dist !== 'number' ? true : dist <= radiusKm;
      const eligible = isOnline && !isBusy && !isDeclined && matchesVehicle && withinRadius;

      return {
        partner: p,
        distanceKm: typeof dist === 'number' ? Number(dist.toFixed(1)) : undefined,
        isOnline,
        isBusy,
        busyRideCode: busyMap.get(p.partnerId),
        matchesVehicle,
        withinRadius,
        eligible,
      };
    })
    .sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      if (a.matchesVehicle !== b.matchesVehicle) return a.matchesVehicle ? -1 : 1;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      const da = a.distanceKm ?? 9999;
      const db = b.distanceKm ?? 9999;
      return da - db;
    });

  return ranked;
}

async function tryAutoAssignTaxiDriver(
  ride: ITaxiRide,
  actorLabel = 'Taxi Auto-Assign',
): Promise<{ assigned: boolean; reason?: string }> {
  if (ride.paymentStatus !== 'paid') {
    return { assigned: false, reason: 'PAYMENT_NOT_CONFIRMED' };
  }
  if (ride.status !== 'searching_driver') {
    return { assigned: false, reason: 'INVALID_STATUS' };
  }

  const settings = await getDeliverySettings();
  const ranked = await fetchEligibleTaxiDrivers({
    vehicleType: ride.vehicleType,
    pickupLocation: ride.pickupLocation,
    maxRadiusKm: settings.maxAutoAssignRadiusKm || 25,
    declinedPartnerIds: ride.declinedPartnerIds || [],
  });

  const candidate = ranked.find((c) => c.eligible);
  if (!candidate) {
    return { assigned: false, reason: 'NO_ONLINE_DRIVERS' };
  }

  const nowIso = new Date().toISOString();
  const p = candidate.partner;
  ride.status = 'driver_assigned';
  ride.driverDetails = {
    partnerId: p.partnerId,
    partnerMongoId: String(p._id),
    name: p.name,
    phone: p.mobileNumber,
    vehicleType: p.vehicleType,
    vehicleModel: p.vehicleModel,
    vehicleNumber: p.vehicleNumber,
    rating: p.rating ?? 5,
    lastKnownLocation: p.currentLocation,
    assignedAt: nowIso,
  };
  ride.markModified('driverDetails');
  ride.statusHistory.push({
    status: 'driver_assigned',
    changedBy: actorLabel,
    changedAt: nowIso,
    note: `Assigned ${p.name} (${p.partnerId}) · ${p.vehicleNumber}`,
  });
  await ride.save();

  const authDb = getAuthDb();
  await authDb
    .collection('delivery_partners')
    .updateOne(
      { _id: p._id },
      { $set: { availabilityStatus: 'on_ride', lastActiveAt: new Date() } },
    )
    .catch(() => undefined);

  return { assigned: true };
}

async function sweepPendingTaxiRidesInternal(): Promise<void> {
  const pendingRides = await TaxiRide.find({
    paymentStatus: 'paid',
    status: 'searching_driver',
  })
    .sort({ createdAt: 1 })
    .limit(20);

  for (const ride of pendingRides) {
    await tryAutoAssignTaxiDriver(ride, 'ODOO Auto-Dispatch Sweeper').catch(() => undefined);
  }
}

export const triggerThrottledTaxiSweep = createThrottledDispatchSweeper(
  sweepPendingTaxiRidesInternal,
  15_000,
);

async function releaseTaxiDriver(partnerId?: string, partnerMongoId?: string) {
  if (!partnerId && !partnerMongoId) return;
  const authDb = getAuthDb();
  await authDb
    .collection('delivery_partners')
    .updateOne(
      partnerMongoId && mongoose.Types.ObjectId.isValid(partnerMongoId)
        ? { _id: new mongoose.Types.ObjectId(partnerMongoId) }
        : { partnerId, partnerProgram: 'taxi' },
      { $set: { availabilityStatus: 'online', lastActiveAt: new Date() } },
    )
    .catch(() => undefined);
}

// ==========================================
// CUSTOMER ENDPOINTS
// ==========================================

export async function getTaxiQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawPickup = (req.body?.pickupLocation || {}) as Partial<DeliveryStopLocation>;
    const rawDrop = (req.body?.dropLocation || {}) as Partial<DeliveryStopLocation>;

    const [pickup, drop, settings] = await Promise.all([
      resolveStopCoords(rawPickup),
      resolveStopCoords(rawDrop),
      getDeliverySettings(),
    ]);

    const { distanceKm, estimatedDurationMin } = await computeRoadDistanceAndEta(pickup, drop);
    const taxiRates = mergeTaxiRates(settings.taxiRates);
    const rankedAll = await fetchEligibleTaxiDrivers({
      pickupLocation: pickup,
      maxRadiusKm: settings.maxAutoAssignRadiusKm || 25,
    });

    const vehicles = TAXI_VEHICLE_KEYS.filter((k) => k !== 'bike_taxi' && taxiRates[k]?.enabled !== false).map((key) => {
      const rate = taxiRates[key];
      const fare = calculateTaxiFare(rate, distanceKm);
      const onlineMatches = rankedAll.filter((c) => c.eligible && c.partner.vehicleType === key);
      const nearestDriverKm = onlineMatches[0]?.distanceKm;
      const etaMinutes =
        typeof nearestDriverKm === 'number'
          ? Math.max(2, Math.round(nearestDriverKm * 3) + 1)
          : key === 'bike_taxi'
            ? 3
            : key === 'auto'
              ? 4
              : 6;

      return {
        vehicleType: key,
        label: rate.label,
        subtitle: rate.subtitle,
        seats: rate.seats,
        distanceKm,
        etaMinutes,
        estimatedTripMinutes: estimatedDurationMin,
        nearbyDriversCount: onlineMatches.length,
        nearestDriverKm,
        noExactMatch: onlineMatches.length === 0,
        noMatchMessage:
          onlineMatches.length === 0
            ? 'No drivers online for this category right now. You can still book and we will assign the next available driver.'
            : undefined,
        baseFarePaise: fare.baseFarePaise,
        distanceFarePaise: fare.distanceFarePaise,
        gstPaise: fare.gstPaise,
        totalFarePaise: fare.totalFarePaise,
      };
    });

    res.json({
      success: true,
      data: {
        distanceKm,
        estimatedDurationMin,
        pickupLocation: pickup,
        dropLocation: drop,
        vehicles,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createTaxiRide(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Please sign in to book a ride.' } });
      return;
    }

    const { vehicleType, pickupLocation: rawPickup, dropLocation: rawDrop } = req.body || {};
    if (!isTaxiVehicleType(vehicleType) || vehicleType === 'bike_taxi') {
      res.status(422).json({ success: false, error: { code: 'INVALID_VEHICLE', message: 'Select a valid taxi vehicle type (Auto, Mini, Sedan, SUV, or Luxury).' } });
      return;
    }

    const [pickup, drop, settings] = await Promise.all([
      resolveStopCoords(rawPickup || {}),
      resolveStopCoords(rawDrop || {}),
      getDeliverySettings(),
    ]);

    if (!pickup.line1 || !drop.line1) {
      res.status(422).json({
        success: false,
        error: { code: 'LOCATIONS_REQUIRED', message: 'Both pickup and drop locations are required.' },
      });
      return;
    }

    const taxiRates = mergeTaxiRates(settings.taxiRates);
    const rate = taxiRates[vehicleType];
    if (!rate || rate.enabled === false) {
      res.status(422).json({ success: false, error: { code: 'VEHICLE_DISABLED', message: 'Selected vehicle category is unavailable.' } });
      return;
    }

    const { distanceKm, estimatedDurationMin } = await computeRoadDistanceAndEta(pickup, drop);
    const fare = calculateTaxiFare(rate, distanceKm);
    const rideCode = `ODO-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const startOtp = generateDeliveryOtp();
    const nowIso = new Date().toISOString();

    const ride = await TaxiRide.create({
      rideCode,
      userId,
      customerName: pickup.name || req.user?.email || 'Passenger',
      customerEmail: req.user?.email || `${pickup.phone}@customer.odootaxi.com`,
      customerPhone: pickup.phone,
      vehicleType,
      vehicleLabel: rate.label,
      pickupLocation: pickup,
      dropLocation: drop,
      distanceKm,
      estimatedDurationMin,
      pricing: {
        baseFarePaise: fare.baseFarePaise,
        distanceFarePaise: fare.distanceFarePaise,
        gstPaise: fare.gstPaise,
        grandTotalPaise: fare.totalFarePaise,
        driverPayoutPaise: fare.driverPayoutPaise,
      },
      paymentStatus: 'pending',
      paymentMethod: 'Razorpay',
      status: 'payment_pending',
      startOtp,
      startOtpVerified: false,
      declinedPartnerIds: [],
      statusHistory: [
        {
          status: 'payment_pending',
          changedBy: pickup.name || 'Passenger',
          changedAt: nowIso,
          note: 'Ride created. Complete Razorpay prepaid payment to dispatch a driver.',
        },
      ],
    });

    res.status(201).json({
      success: true,
      data: ride,
      message: 'Ride created. Complete payment via Razorpay to find your driver.',
    });
  } catch (err) {
    next(err);
  }
}

export async function confirmTaxiRidePayment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Ride not found.' } });
      return;
    }
    if (ride.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }

    if (ride.paymentStatus === 'paid') {
      res.json({ success: true, data: ride, message: 'Payment already confirmed.' });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    let verification = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    );
    if (!verification.ok && razorpay_order_id) {
      try {
        const paymentServiceUrl = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:4007').replace(/\/+$/, '');
        const checkResp = await fetch(`${paymentServiceUrl}/api/v1/payments/check-razorpay-status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ razorpayOrderId: String(razorpay_order_id) }),
        });
        const checkJson = (await checkResp.json().catch(() => null)) as {
          success?: boolean;
          data?: { paid?: boolean; paymentId?: string };
        } | null;
        if (checkJson?.success && checkJson?.data?.paid) {
          verification = {
            ok: true,
            paymentRef: checkJson.data.paymentId || String(razorpay_payment_id || razorpay_order_id),
          };
        }
      } catch (verifyErr) {
        log.warn({ err: verifyErr, razorpay_order_id }, 'Server-side Razorpay status fallback failed');
      }
    }
    if (!verification.ok) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PAYMENT_SIGNATURE', message: 'Razorpay payment verification failed.' },
      });
      return;
    }

    const nowIso = new Date().toISOString();
    ride.paymentStatus = 'paid';
    ride.paymentReference = verification.paymentRef;
    ride.gatewayOrderId = razorpay_order_id;
    ride.status = 'searching_driver';
    ride.statusHistory.push({
      status: 'searching_driver',
      changedBy: 'Razorpay',
      changedAt: nowIso,
      note: `Prepaid payment confirmed (${verification.paymentRef}). Searching nearest driver.`,
    });
    await ride.save();

    const assign = await tryAutoAssignTaxiDriver(ride, 'ODOO Auto-Dispatch').catch((err) => {
      log.warn({ err, rideCode: ride.rideCode }, 'Taxi auto-assign failed');
      return { assigned: false, reason: 'DISPATCH_ERROR' };
    });

    const fresh = await TaxiRide.findById(ride._id);
    res.json({
      success: true,
      data: fresh || ride,
      autoAssigned: Boolean(assign.assigned),
      message: assign.assigned
        ? 'Payment verified and nearest driver assigned!'
        : 'Payment verified! Searching for the nearest available driver.',
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyTaxiRides(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } });
      return;
    }
    const items = await TaxiRide.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
    res.json({
      success: true,
      data: { items: items.map((d) => ({ ...d, id: String(d._id) })) },
    });
  } catch (err) {
    next(err);
  }
}

export async function getTaxiRideById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    let ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id)).lean();
    if (!ride) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Ride not found.' } });
      return;
    }

    const role = req.user?.role || '';
    const isAdmin = ['super_admin', 'admin', 'order_manager', 'support', 'finance_manager'].includes(role);
    const isDriver = role === 'taxi_partner' && ride.driverDetails?.partnerId === req.user?.taxiPartnerId;
    const isOwner = ride.userId === req.user?.userId;

    if (!isAdmin && !isDriver && !isOwner) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }

    if (ride.paymentStatus === 'paid' && ride.status === 'searching_driver') {
      await triggerThrottledTaxiSweep().catch(() => undefined);
      const refreshed = await TaxiRide.findById(ride._id).lean();
      if (refreshed) ride = refreshed;
    }

    let hydratedRide: any = { ...ride, id: String(ride._id) };
    const partnerId = hydratedRide.driverDetails?.partnerId;
    if (partnerId && !['completed', 'cancelled'].includes(String(hydratedRide.status || ''))) {
      const authDb = getAuthDb();
      const partnerLocDoc = await authDb
        .collection('delivery_partners')
        .findOne({ partnerId, partnerProgram: 'taxi' }, { projection: { currentLocation: 1 } })
        .catch(() => null);
      const rideLoc = hydratedRide.driverDetails?.lastKnownLocation;
      const partnerLoc = partnerLocDoc?.currentLocation;
      const rideMs = rideLoc?.updatedAt ? Date.parse(String(rideLoc.updatedAt)) : 0;
      const partnerMs = partnerLoc?.updatedAt ? Date.parse(String(partnerLoc.updatedAt)) : 0;
      const bestLoc =
        partnerLoc?.lat && (!rideLoc?.lat || (Number.isFinite(partnerMs) && partnerMs >= (Number.isFinite(rideMs) ? rideMs : 0)))
          ? partnerLoc
          : rideLoc?.lat
            ? rideLoc
            : partnerLoc?.lat
              ? partnerLoc
              : undefined;
      if (bestLoc && hydratedRide.driverDetails) {
        hydratedRide = {
          ...hydratedRide,
          driverDetails: {
            ...hydratedRide.driverDetails,
            lastKnownLocation: bestLoc,
            currentLocation: bestLoc,
          },
        };
      }
    }

    res.json({ success: true, data: hydratedRide });
  } catch (err) {
    next(err);
  }
}

export async function cancelTaxiRide(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Ride not found.' } });
      return;
    }
    if (ride.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }
    if (['in_progress', 'completed'].includes(ride.status)) {
      res.status(409).json({
        success: false,
        error: { code: 'CANNOT_CANCEL', message: 'Ride is already in progress or completed.' },
      });
      return;
    }
    if (ride.status === 'cancelled') {
      res.json({ success: true, data: ride, message: 'Ride already cancelled.' });
      return;
    }

    const prevPartnerId = ride.driverDetails?.partnerId;
    const prevMongoId = ride.driverDetails?.partnerMongoId;
    const now = new Date();
    const reason = String(req.body?.reason || 'Cancelled by passenger').trim();
    ride.status = 'cancelled';
    ride.cancellationReason = reason;
    ride.cancelledBy = ride.customerName;
    ride.cancelledAt = now;
    if (ride.paymentStatus === 'paid') {
      ride.paymentStatus = 'refunded';
    }
    ride.statusHistory.push({
      status: 'cancelled',
      changedBy: ride.customerName,
      changedAt: now.toISOString(),
      note: reason,
    });
    await ride.save();

    await releaseTaxiDriver(prevPartnerId, prevMongoId);
    res.json({ success: true, data: ride, message: 'Ride cancelled.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// TAXI PARTNER ENDPOINTS
// ==========================================

function ensureTaxiPartner(req: Request, res: Response): string | null {
  if (!req.user || req.user.role !== 'taxi_partner' || !req.user.taxiPartnerId) {
    res.status(403).json({
      success: false,
      error: { code: 'TAXI_PARTNER_REQUIRED', message: 'Taxi partner account required.' },
    });
    return null;
  }
  return req.user.taxiPartnerId;
}

export async function listPartnerTaxiRides(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partnerId = ensureTaxiPartner(req, res);
    if (!partnerId) return;

    const authDb = getAuthDb();
    const partnerDoc = await authDb
      .collection('delivery_partners')
      .findOne({ partnerId, partnerProgram: 'taxi' }, { projection: { availabilityStatus: 1 } });
    if (partnerDoc?.availabilityStatus === 'online') {
      await triggerThrottledTaxiSweep({ force: req.query.sweep === '1' }).catch(() => undefined);
    }

    const items = await TaxiRide.find({ 'driverDetails.partnerId': partnerId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: { items: items.map((d) => sanitizeRideForPartner(d)) },
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptPartnerTaxiRide(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partnerId = ensureTaxiPartner(req, res);
    if (!partnerId) return;

    const authDb = getAuthDb();
    const partnerDoc = await authDb
      .collection('delivery_partners')
      .findOne({ partnerId, partnerProgram: 'taxi' });

    if (!partnerDoc || partnerDoc.status !== 'active' || !partnerDoc.isActive) {
      res.status(403).json({
        success: false,
        error: { code: 'ACCOUNT_NOT_ACTIVE', message: 'Your driver account is pending approval or inactive.' },
      });
      return;
    }
    if (partnerDoc.kycStatus !== 'verified') {
      res.status(403).json({
        success: false,
        error: { code: 'KYC_NOT_VERIFIED', message: 'Complete KYC verification before accepting rides.' },
      });
      return;
    }
    if (partnerDoc.availabilityStatus === 'offline') {
      res.status(403).json({
        success: false,
        error: { code: 'DRIVER_OFFLINE', message: 'Go Online with live GPS before accepting rides.' },
      });
      return;
    }

    const bodyLat = typeof req.body?.lat === 'number' && !Number.isNaN(req.body.lat) ? req.body.lat : undefined;
    const bodyLng = typeof req.body?.lng === 'number' && !Number.isNaN(req.body.lng) ? req.body.lng : undefined;
    const hasLiveGps =
      (typeof bodyLat === 'number' && typeof bodyLng === 'number') ||
      (typeof partnerDoc.currentLocation?.lat === 'number' &&
        typeof partnerDoc.currentLocation?.lng === 'number');
    if (!hasLiveGps) {
      res.status(422).json({
        success: false,
        error: { code: 'GPS_REQUIRED', message: 'Live GPS location is required before accepting rides.' },
      });
      return;
    }

    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride || ride.driverDetails?.partnerId !== partnerId) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned ride not found.' } });
      return;
    }
    if (ride.status !== 'driver_assigned') {
      res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: `Cannot accept ride in '${ride.status}' state.` } });
      return;
    }

    const otherActiveRide = await TaxiRide.findOne({
      'driverDetails.partnerId': partnerId,
      _id: { $ne: ride._id },
      status: { $in: [...ACTIVE_TAXI_STATUSES] },
    })
      .select('rideCode')
      .lean();
    if (otherActiveRide) {
      res.status(409).json({
        success: false,
        error: {
          code: 'ACTIVE_RIDE_IN_PROGRESS',
          message: `Complete your active ride (#${otherActiveRide.rideCode}) before accepting another ride.`,
        },
      });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    ride.status = 'driver_accepted';
    ride.driverDetails.acceptedAt = nowIso;
    if (typeof bodyLat === 'number' && typeof bodyLng === 'number') {
      ride.driverDetails.lastKnownLocation = { lat: bodyLat, lng: bodyLng, updatedAt: nowIso };
    }
    ride.markModified('driverDetails');
    ride.statusHistory.push({
      status: 'driver_accepted',
      changedBy: ride.driverDetails.name,
      changedAt: nowIso,
      note: 'Driver accepted the ride.',
    });
    await ride.save();

    await authDb
      .collection('delivery_partners')
      .updateOne(
        { _id: partnerDoc._id },
        {
          $set: {
            availabilityStatus: 'on_ride',
            lastActiveAt: now,
            ...(typeof bodyLat === 'number' && typeof bodyLng === 'number'
              ? { currentLocation: { lat: bodyLat, lng: bodyLng, updatedAt: nowIso } }
              : {}),
          },
        },
      )
      .catch(() => undefined);

    res.json({
      success: true,
      data: sanitizeRideForPartner(ride.toObject()),
      message: 'Ride accepted! Navigate to pickup.',
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectPartnerTaxiRide(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const partnerId = ensureTaxiPartner(req, res);
    if (!partnerId) return;

    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride || ride.driverDetails?.partnerId !== partnerId) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned ride not found.' } });
      return;
    }
    if (!['driver_assigned', 'driver_accepted'].includes(ride.status)) {
      res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: 'Ride cannot be rejected at this stage.' } });
      return;
    }

    const mongoId = ride.driverDetails.partnerMongoId;
    const nowIso = new Date().toISOString();
    ride.declinedPartnerIds = Array.from(new Set([...(ride.declinedPartnerIds || []), partnerId]));
    ride.driverDetails = undefined;
    ride.status = 'searching_driver';
    ride.statusHistory.push({
      status: 'searching_driver',
      changedBy: partnerId,
      changedAt: nowIso,
      note: String(req.body?.reason || 'Driver declined; searching for next nearest driver.'),
    });
    await ride.save();

    await releaseTaxiDriver(partnerId, mongoId);
    const reAssign = await tryAutoAssignTaxiDriver(ride, 'ODOO Re-Dispatch').catch(() => ({
      assigned: false,
    }));

    res.json({
      success: true,
      reAssigned: Boolean(reAssign.assigned),
      message: 'Ride declined and returned to dispatch.',
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePartnerTaxiRideStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partnerId = ensureTaxiPartner(req, res);
    if (!partnerId) return;

    const { status, startOtp, reason, lat, lng } = req.body || {};
    const allowedNext: TaxiRideStatus[] = ['arrived_pickup', 'in_progress', 'completed', 'cancelled'];
    if (!allowedNext.includes(status)) {
      res.status(422).json({ success: false, error: { code: 'INVALID_STATUS', message: 'Invalid status transition.' } });
      return;
    }

    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride || ride.driverDetails?.partnerId !== partnerId) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned ride not found.' } });
      return;
    }

    if (!TAXI_TRANSITIONS[ride.status]?.includes(status)) {
      res.status(409).json({
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot move ride from '${ride.status.replace(/_/g, ' ')}' to '${String(status).replace(/_/g, ' ')}'.`,
        },
      });
      return;
    }

    if (status === 'cancelled') {
      const cleanReason = String(reason || '').trim();
      if (!cleanReason) {
        res.status(422).json({
          success: false,
          error: { code: 'REASON_REQUIRED', message: 'Enter a cancellation reason (e.g. Passenger no-show).' },
        });
        return;
      }
      if (ride.status === 'in_progress') {
        res.status(409).json({
          success: false,
          error: { code: 'INVALID_STATE', message: 'Cannot cancel a ride already in progress.' },
        });
        return;
      }
    }

    // Lazily resolve stop coordinates if missing before running geofence checks
    if ((status === 'arrived_pickup' || status === 'in_progress') && ride.pickupLocation) {
      const pIsCentroid = isBroadCountryCentroid(ride.pickupLocation.lat, ride.pickupLocation.lng);
      if (typeof ride.pickupLocation.lat !== 'number' || typeof ride.pickupLocation.lng !== 'number' || pIsCentroid) {
        const geo = await geocodeStopLocation(ride.pickupLocation, { timeoutMs: 1100, maxQueries: 2 });
        if (geo) {
          ride.pickupLocation.lat = geo.lat;
          ride.pickupLocation.lng = geo.lng;
          ride.markModified('pickupLocation');
        }
      }
    } else if (status === 'completed' && ride.dropLocation) {
      const dIsCentroid = isBroadCountryCentroid(ride.dropLocation.lat, ride.dropLocation.lng);
      if (typeof ride.dropLocation.lat !== 'number' || typeof ride.dropLocation.lng !== 'number' || dIsCentroid) {
        const geo = await geocodeStopLocation(ride.dropLocation, { timeoutMs: 1100, maxQueries: 2 });
        if (geo) {
          ride.dropLocation.lat = geo.lat;
          ride.dropLocation.lng = geo.lng;
          ride.markModified('dropLocation');
        }
      }
    }

    // Enforce GPS + 300m stop geofence for arrived_pickup, in_progress (pickup), and completed (drop)
    const parsedLat = typeof lat === 'number' && !Number.isNaN(lat) ? lat : undefined;
    const parsedLng = typeof lng === 'number' && !Number.isNaN(lng) ? lng : undefined;
    if (status === 'arrived_pickup' || status === 'in_progress' || status === 'completed') {
      const radiusEnv = Number(
        status === 'completed'
          ? process.env.TAXI_DROP_RADIUS_METERS ?? process.env.DELIVERY_CUSTOMER_RADIUS_METERS ?? process.env.DELIVERY_PICKUP_RADIUS_METERS
          : process.env.TAXI_PICKUP_RADIUS_METERS ?? process.env.DELIVERY_PICKUP_RADIUS_METERS,
      );
      const maxRadiusMeters =
        Number.isFinite(radiusEnv) && radiusEnv > 0
          ? radiusEnv
          : DEFAULT_PICKUP_GEOFENCE_METERS;

      const mappedStatus =
        status === 'arrived_pickup'
          ? 'arrived_pickup'
          : status === 'in_progress'
            ? 'picked_up'
            : 'delivered';

      const geofence = validateStopGeofence({
        status: mappedStatus,
        riderLat: parsedLat,
        riderLng: parsedLng,
        pickupLat: ride.pickupLocation?.lat,
        pickupLng: ride.pickupLocation?.lng,
        pickupName: 'pickup point',
        pickupLine1: ride.pickupLocation?.line1,
        dropLat: ride.dropLocation?.lat,
        dropLng: ride.dropLocation?.lng,
        dropName: 'drop destination',
        dropLine1: ride.dropLocation?.line1,
        maxRadiusMeters,
        requirePickupCoords: true,
      });

      if (!geofence.ok) {
        res.status(422).json({
          success: false,
          error: {
            code: geofence.code,
            message: geofence.message
              .replace(/the pickup store/g, 'the passenger pickup point')
              .replace(/the customer address/g, 'the drop destination')
              .replace(/pickup store/g, 'pickup point'),
            details: {
              distanceMeters: geofence.distanceMeters,
              maxRadiusMeters: geofence.maxRadiusMeters,
            },
          },
        });
        return;
      }
    }

    if (status === 'in_progress') {
      const submittedOtp = String(startOtp || '').replace(/\D/g, '').trim();
      if (submittedOtp !== String(ride.startOtp || '').trim()) {
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_START_OTP', message: 'Enter the 4-digit Start-Ride OTP shown by the passenger.' },
        });
        return;
      }
      ride.startOtpVerified = true;
      ride.driverDetails.startedAt = new Date().toISOString();
    }

    const now = new Date();
    const nowIso = now.toISOString();
    ride.status = status;

    if (typeof parsedLat === 'number' && typeof parsedLng === 'number') {
      ride.driverDetails.lastKnownLocation = { lat: parsedLat, lng: parsedLng, updatedAt: nowIso };
    }

    if (status === 'arrived_pickup') {
      ride.driverDetails.arrivedAt = nowIso;
    }
    if (status === 'completed') {
      ride.completedAt = now;
      ride.driverDetails.completedAt = nowIso;
    }
    if (status === 'cancelled') {
      const cleanReason = String(reason || '').trim();
      ride.cancellationReason = cleanReason;
      ride.cancelledBy = ride.driverDetails.name || partnerId;
      ride.cancelledAt = now;
      if (ride.paymentStatus === 'paid') {
        ride.paymentStatus = 'refunded';
      }
    }

    ride.markModified('driverDetails');
    ride.statusHistory.push({
      status,
      changedBy: ride.driverDetails.name,
      changedAt: nowIso,
      note:
        status === 'arrived_pickup'
          ? 'Driver arrived at pickup location.'
          : status === 'in_progress'
            ? 'Start OTP verified. Trip started.'
            : status === 'cancelled'
              ? `Driver reported issue: ${String(reason || '').trim()}`
              : 'Trip completed successfully.',
    });
    await ride.save();

    const authDb = getAuthDb();
    if (status === 'completed' || status === 'cancelled') {
      await authDb
        .collection('delivery_partners')
        .updateOne(
          mongoose.Types.ObjectId.isValid(ride.driverDetails.partnerMongoId)
            ? { _id: new mongoose.Types.ObjectId(ride.driverDetails.partnerMongoId) }
            : { partnerId, partnerProgram: 'taxi' },
          {
            ...(status === 'completed'
              ? {
                  $inc: {
                    totalTrips: 1,
                    totalEarningsPaise: ride.pricing.driverPayoutPaise || 0,
                  },
                }
              : {}),
            $set: {
              availabilityStatus: 'online',
              lastActiveAt: now,
              ...(typeof parsedLat === 'number' && typeof parsedLng === 'number'
                ? { currentLocation: { lat: parsedLat, lng: parsedLng, updatedAt: nowIso } }
                : {}),
            },
          },
        )
        .catch(() => undefined);
      void triggerThrottledTaxiSweep({ force: true });
    } else if (typeof parsedLat === 'number' && typeof parsedLng === 'number') {
      await authDb
        .collection('delivery_partners')
        .updateOne(
          { partnerId, partnerProgram: 'taxi' },
          { $set: { currentLocation: { lat: parsedLat, lng: parsedLng, updatedAt: nowIso }, lastActiveAt: now } },
        )
        .catch(() => undefined);
    }

    res.json({
      success: true,
      data: sanitizeRideForPartner(ride.toObject()),
      message: `Ride updated to ${status.replace(/_/g, ' ')}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePartnerTaxiLocation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partnerId = ensureTaxiPartner(req, res);
    if (!partnerId) return;

    const { lat, lng, formattedAddress } = req.body || {};
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      res.status(422).json({ success: false, error: { code: 'INVALID_COORDS', message: 'Valid lat and lng required.' } });
      return;
    }

    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride || ride.driverDetails?.partnerId !== partnerId) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned ride not found.' } });
      return;
    }

    const loc: DeliveryGeoPoint = {
      lat,
      lng,
      formattedAddress,
      updatedAt: new Date().toISOString(),
    };
    ride.driverDetails.lastKnownLocation = loc;
    ride.markModified('driverDetails');
    await ride.save();

    const authDb = getAuthDb();
    await authDb
      .collection('delivery_partners')
      .updateOne(
        { partnerId, partnerProgram: 'taxi' },
        { $set: { currentLocation: loc, lastActiveAt: new Date() } },
      )
      .catch(() => undefined);

    res.json({ success: true, data: { location: loc } });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// ADMIN ENDPOINTS
// ==========================================

export async function adminListTaxiRides(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = String(req.query.status || '').trim();
    const vehicleType = String(req.query.vehicleType || '').trim();
    const search = String(req.query.search || '').trim();

    const filter: Record<string, unknown> = {};
    if (status && status !== 'all') filter.status = status;
    if (vehicleType && vehicleType !== 'all' && isTaxiVehicleType(vehicleType)) {
      filter.vehicleType = vehicleType;
    }
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { rideCode: rx },
        { customerName: rx },
        { customerPhone: rx },
        { 'driverDetails.name': rx },
        { 'driverDetails.partnerId': rx },
        { 'driverDetails.vehicleNumber': rx },
      ];
    }

    const [items, counts] = await Promise.all([
      TaxiRide.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
      TaxiRide.aggregate([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            revenuePaise: {
              $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$pricing.grandTotalPaise', 0] },
            },
          },
        },
      ]),
    ]);

    const summary = {
      total: 0,
      searching: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
      totalRevenuePaise: 0,
    };
    for (const row of counts as Array<{ _id: string; count: number; revenuePaise: number }>) {
      summary.total += row.count;
      summary.totalRevenuePaise += row.revenuePaise || 0;
      if (row._id === 'searching_driver') summary.searching += row.count;
      if (['driver_assigned', 'driver_accepted', 'arrived_pickup', 'in_progress'].includes(row._id)) {
        summary.active += row.count;
      }
      if (row._id === 'completed') summary.completed += row.count;
      if (row._id === 'cancelled') summary.cancelled += row.count;
    }

    res.json({
      success: true,
      data: {
        items: items.map((d) => ({ ...d, id: String(d._id) })),
        summary,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminGetTaxiSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await getDeliverySettings();
    res.json({
      success: true,
      data: {
        taxiRates: mergeTaxiRates(settings.taxiRates),
        maxAutoAssignRadiusKm: settings.maxAutoAssignRadiusKm,
        updatedBy: settings.updatedBy,
        updatedAt: settings.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateTaxiSettings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const taxiRates = req.body?.taxiRates as
      | Partial<Record<TaxiVehicleType, Partial<TaxiVehicleRateConfig>>>
      | undefined;

    const updated = await updateDeliverySettings({
      taxiRates,
      maxAutoAssignRadiusKm: req.body?.maxAutoAssignRadiusKm,
      updatedBy: req.user?.email || 'Admin',
    });

    res.json({
      success: true,
      data: {
        taxiRates: updated.taxiRates,
        maxAutoAssignRadiusKm: updated.maxAutoAssignRadiusKm,
        updatedBy: updated.updatedBy,
        updatedAt: updated.updatedAt,
      },
      message: 'ODOO Taxi fare settings updated.',
    });
  } catch (err) {
    next(err);
  }
}

export async function adminAssignTaxiDriver(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partnerId = String(req.body?.partnerId || '').trim();
    if (!partnerId) {
      res.status(422).json({ success: false, error: { code: 'PARTNER_REQUIRED', message: 'partnerId is required.' } });
      return;
    }

    const ride = await TaxiRide.findOne(getTaxiRideQuery(req.params.id));
    if (!ride) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Ride not found.' } });
      return;
    }
    if (['completed', 'cancelled'].includes(ride.status)) {
      res.status(409).json({ success: false, error: { code: 'TERMINAL_STATE', message: `Cannot assign driver in '${ride.status}' state.` } });
      return;
    }

    const authDb = getAuthDb();
    const partner = (await authDb.collection('delivery_partners').findOne({
      partnerProgram: 'taxi',
      $or: [
        { partnerId },
        ...(mongoose.Types.ObjectId.isValid(partnerId) ? [{ _id: new mongoose.Types.ObjectId(partnerId) }] : []),
      ],
    })) as unknown as TaxiPartnerDoc | null;

    if (!partner) {
      res.status(404).json({ success: false, error: { code: 'PARTNER_NOT_FOUND', message: 'Taxi partner not found.' } });
      return;
    }

    if (ride.driverDetails?.partnerId) {
      await releaseTaxiDriver(ride.driverDetails.partnerId, ride.driverDetails.partnerMongoId);
    }

    const nowIso = new Date().toISOString();
    ride.status = 'driver_assigned';
    ride.driverDetails = {
      partnerId: partner.partnerId,
      partnerMongoId: String(partner._id),
      name: partner.name,
      phone: partner.mobileNumber,
      vehicleType: partner.vehicleType,
      vehicleModel: partner.vehicleModel,
      vehicleNumber: partner.vehicleNumber,
      rating: partner.rating ?? 5,
      lastKnownLocation: partner.currentLocation,
      assignedAt: nowIso,
    };
    ride.markModified('driverDetails');
    ride.statusHistory.push({
      status: 'driver_assigned',
      changedBy: req.user?.email || 'Admin',
      changedAt: nowIso,
      note: `Manually assigned ${partner.name} (${partner.partnerId})`,
    });
    await ride.save();

    await authDb
      .collection('delivery_partners')
      .updateOne(
        { _id: partner._id },
        { $set: { availabilityStatus: 'on_ride', lastActiveAt: new Date() } },
      )
      .catch(() => undefined);

    res.json({
      success: true,
      data: ride,
      message: `Assigned ${partner.name} (${partner.partnerId}) to ${ride.rideCode}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminListTaxiDrivers(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authDb = getAuthDb();
    const drivers = await authDb
      .collection('delivery_partners')
      .find({ status: 'active', isActive: true, partnerProgram: 'taxi' })
      .project({ passwordHash: 0 })
      .sort({ availabilityStatus: -1, createdAt: -1 })
      .limit(200)
      .toArray();
    res.json({ success: true, data: { items: drivers } });
  } catch (err) {
    next(err);
  }
}
