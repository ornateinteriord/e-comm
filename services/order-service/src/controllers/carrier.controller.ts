import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import type {
  CarrierOrderStatus,
  CarrierPackageCategory,
  CarrierQuoteOption,
  CarrierVehicleOptionKey,
  CarrierVehicleRateConfig,
  DeliveryStopLocation,
} from '@ornate/types';
import { CarrierOrder } from '../models/carrier-order.model.js';
import {
  DeliveryAssignment,
  sanitizeAssignmentForPartner,
} from '../models/delivery-assignment.model.js';
import { getDeliverySettings, updateDeliverySettings } from '../models/delivery-settings.model.js';
import { triggerThrottledDispatchSweep } from './delivery.controller.js';
import {
  ACTIVE_DELIVERY_STATUSES,
  DEFAULT_PICKUP_GEOFENCE_METERS,
  calculateHaversineKm,
  canTransitionDelivery,
  generateDeliveryOtp,
  nextDeliveryStatuses,
  validateStopGeofence,
} from '../domain/delivery-lifecycle.js';
import {
  ACTIVE_CARRIER_STATUSES,
  CARRIER_PACKAGE_CATEGORIES,
  CARRIER_VEHICLE_KEYS,
  calculateCarrierFare,
  calculatePackersMoversFare,
  canTransitionCarrier,
  isCarrierOrderStatus,
  isCarrierVehicleKey,
  mergeCarrierRates,
  normalizeIndianPhoneDigits,
  resolveTripScopeFromCities,
  verifyFirebasePhoneIdToken,
} from '../domain/carrier-lifecycle.js';
import {
  cancelActiveAssignmentForCarrierOrder,
  createAssignmentForCarrierOrder,
  fetchEligibleCarrierPartners,
  getAuthDbForCarrier,
  getCarrierOrderQuery,
  syncCarrierOrderDeliveryDetails,
  syncCarrierOrderFromAssignment,
  tryAutoAssignCarrierOrder,
} from '../services/carrier-dispatch.service.js';
import { geocodeStopLocation, isBroadCountryCentroid } from '../utils/geocode.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';
import { triggerDeliveryOtpNotification } from '../utils/notification.client.js';
import { createLogger } from '@ornate/logger';

const log = createLogger('carrier-controller');

async function resolveStopCoords(
  stop: Partial<DeliveryStopLocation>,
): Promise<DeliveryStopLocation> {
  const normalized: DeliveryStopLocation = {
    name: String(stop.name || '').trim(),
    phone: String(stop.phone || '').trim(),
    line1: String(stop.line1 || '').trim(),
    line2: stop.line2 ? String(stop.line2).trim() : '',
    city: String(stop.city || '').trim(),
    state: stop.state ? String(stop.state).trim() : '',
    pincode: String(stop.pincode || '').trim(),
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
    const geo = await geocodeStopLocation(normalized, { timeoutMs: 1400, maxQueries: 3 });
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
          const estimatedDurationMin = Math.max(8, Math.round((route.duration || 0) / 60) + 6);
          return { distanceKm, estimatedDurationMin };
        }
      }
    } catch {
      // Fallback to Haversine below
    }

    const crowKm = calculateHaversineKm(pickup.lat, pickup.lng, drop.lat, drop.lng);
    if (typeof crowKm === 'number') {
      const roadKm = Math.max(0.8, Number((crowKm * 1.25).toFixed(1)));
      const eta = Math.max(10, Math.round(roadKm * 3.2) + 6);
      return { distanceKm: roadKm, estimatedDurationMin: eta };
    }
  }

  return { distanceKm: 5, estimatedDurationMin: 24 };
}

/**
 * POST /api/v1/carrier/quote
 * Public/Customer route: computes distance, ETA, fare per vehicle, and nearby online rider availability.
 */
export async function getCarrierQuote(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawPickup = (req.body?.pickupLocation || {}) as Partial<DeliveryStopLocation>;
    const rawDrop = (req.body?.dropLocation || {}) as Partial<DeliveryStopLocation>;
    const isPackersMovers = Boolean(req.body?.isPackersMovers);
    const pmOptions = (req.body?.packersMoversOptions || {}) as {
      loadSize?: '1bhk' | '2bhk' | '3bhk' | 'office' | 'few_items';
      floorsWithoutLift?: number;
      packingMaterial?: boolean;
    };
    const rawHelper = req.body?.helperBooking as
      | { withHelper?: boolean; helperCount?: number; serviceType?: 'loading' | 'unloading' | 'both' }
      | undefined;

    const [pickup, drop, settings] = await Promise.all([
      resolveStopCoords(rawPickup),
      resolveStopCoords(rawDrop),
      getDeliverySettings(),
    ]);

    const tripScope = resolveTripScopeFromCities(pickup.city, drop.city);
    const { distanceKm, estimatedDurationMin } = await computeRoadDistanceAndEta(pickup, drop);
    const carrierRates = mergeCarrierRates(settings.carrierRates);

    const { candidates: allMatchingPool, nearbyAlternatives: allOtherPool } =
      await fetchEligibleCarrierPartners({
        matchedPartnerVehicles: [],
        pickupLocation: pickup,
        maxRadiusKm: settings.maxAutoAssignRadiusKm,
      });
    const combinedVayGoPool = [...allMatchingPool, ...allOtherPool];

    const vehicles: CarrierQuoteOption[] = CARRIER_VEHICLE_KEYS.filter(
      (k) => carrierRates[k]?.enabled !== false,
    ).map((vehicleKey) => {
      const rate = carrierRates[vehicleKey];
      const helperBooking =
        vehicleKey === 'tata_ace' && rawHelper?.withHelper
          ? {
              withHelper: true,
              helperCount: Math.max(1, Math.min(5, Math.round(rawHelper.helperCount || 1))),
              serviceType: rawHelper.serviceType || 'both',
            }
          : undefined;
      const fare = isPackersMovers
        ? calculatePackersMoversFare({
            config: settings.packersMovers,
            distanceKm,
            tripScope,
            loadSize: pmOptions.loadSize,
            floorsWithoutLift: pmOptions.floorsWithoutLift,
            packingMaterial: Boolean(pmOptions.packingMaterial),
          })
        : calculateCarrierFare({
            rate,
            distanceKm,
            tripScope,
            outstationConfig: settings.vaygoOutstation,
            helperConfig: settings.tataAceHelperFares,
            helperBooking,
          });

      const exactOnline: typeof combinedVayGoPool = [];
      const nearbyAlt: typeof combinedVayGoPool = [];
      for (const c of combinedVayGoPool) {
        if (!c.isOnline || c.isBusy || !c.withinRadius) continue;
        const p = c.partner;
        const vt = p.vehicleType === 'truck' && p.vaygoPreferences?.truckSubType
          ? p.vaygoPreferences.truckSubType
          : p.vehicleType === 'three_wheeler'
            ? 'auto'
            : p.vehicleType === 'mini_truck'
              ? 'tata_ace'
              : p.vehicleType;
        const reasons: string[] = [];
        if (vt !== vehicleKey) reasons.push(`Vehicle: ${vt || 'unknown'}`);
        const pScope = p.vaygoPreferences?.serviceScope || 'within_city';
        if (pScope !== 'both' && pScope !== tripScope) {
          reasons.push(tripScope === 'outstation' ? 'Within city only' : 'Outstation only');
        }
        if (isPackersMovers) {
          if (!p.vaygoPreferences?.packersMoversEnabled) {
            reasons.push('Packers & Movers disabled');
          } else {
            const pmScope = p.vaygoPreferences.packersMoversScope || 'both';
            const needPm = tripScope === 'outstation' ? 'between_city' : 'within_city';
            if (pmScope !== 'both' && pmScope !== needPm) {
              reasons.push(`P&M ${pmScope.replace('_', ' ')} only`);
            }
          }
        }
        if (vehicleKey === 'tata_ace' && helperBooking?.withHelper) {
          const hc = p.vaygoPreferences?.helperConfig;
          if (!hc?.withHelper || (hc.maxHelpers || 0) < 1) {
            reasons.push('Without helper');
          } else {
            if ((hc.maxHelpers || 0) < helperBooking.helperCount) {
              reasons.push(`Up to ${hc.maxHelpers} helper(s)`);
            }
            const pSvc = hc.serviceType || 'both';
            if (pSvc !== 'both' && pSvc !== helperBooking.serviceType) {
              reasons.push(`Offers ${pSvc} only`);
            }
          }
        }
        if (reasons.length === 0) {
          exactOnline.push(c);
        } else {
          nearbyAlt.push({ ...c, mismatchReasons: reasons });
        }
      }

      const nearestKm = exactOnline[0]?.distanceKm;
      const etaAdjustment = vehicleKey === 'mini_3w' ? 1 : vehicleKey === 'auto' ? 3 : vehicleKey === 'tata_ace' ? 5 : 8;
      const noExactMatch = exactOnline.length === 0;

      return {
        vehicleKey,
        label: rate.label,
        subtitle: rate.subtitle,
        capacityKg: rate.capacityKg,
        dimensionsLabel: rate.dimensionsLabel,
        matchedPartnerVehicles: rate.matchedPartnerVehicles,
        distanceKm,
        etaMinutes: estimatedDurationMin + etaAdjustment,
        nearbyRidersCount: exactOnline.length,
        nearestRiderKm: nearestKm,
        baseFarePaise: fare.baseFarePaise,
        distanceFarePaise: fare.distanceFarePaise,
        outstationChargePaise: fare.outstationChargePaise,
        helperFarePaise: fare.helperFarePaise,
        gstPaise: fare.gstPaise,
        totalFarePaise: fare.totalFarePaise,
        noExactMatch,
        noMatchMessage: noExactMatch
          ? nearbyAlt.length > 0
            ? 'No exact match found nearby. Showing closest available VayGo partners below.'
            : 'No matching VayGo partners are currently online near your pickup location.'
          : undefined,
        nearbyAlternatives: noExactMatch
          ? nearbyAlt.slice(0, 5).map((a) => ({
              partnerId: a.partner.partnerId,
              name: a.partner.name,
              vehicleType: String(a.partner.vehicleType || ''),
              truckSubType: a.partner.vaygoPreferences?.truckSubType,
              distanceKm: a.distanceKm,
              isOnline: a.isOnline,
              serviceScope: a.partner.vaygoPreferences?.serviceScope,
              maxHelpers: a.partner.vaygoPreferences?.helperConfig?.maxHelpers,
              helperServiceType: a.partner.vaygoPreferences?.helperConfig?.serviceType,
              packersMoversEnabled: a.partner.vaygoPreferences?.packersMoversEnabled,
              packersMoversScope: a.partner.vaygoPreferences?.packersMoversScope,
              mismatchReasons: a.mismatchReasons || [],
            }))
          : undefined,
      };
    });

    res.json({
      success: true,
      data: {
        tripScope,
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

/**
 * POST /api/v1/carrier/orders
 * Creates a Carrier booking (Razorpay + Wallet only) and auto-assigns nearest matching rider when paid.
 */
const PAYMENT_PENDING_EXPIRY_MS = 30 * 60 * 1000;

async function refundCarrierWalletAndCancelDraft(
  carrierOrder: any,
  reason: string,
  actor: string,
): Promise<void> {
  const now = new Date();
  await cancelActiveAssignmentForCarrierOrder(carrierOrder, reason, actor);

  if (carrierOrder.pricing?.walletAmountPaidPaise > 0 && carrierOrder.paymentStatus !== 'refunded') {
    try {
      const authDb = getAuthDbForCarrier();
      const isObjId = mongoose.Types.ObjectId.isValid(carrierOrder.userId);
      const customer = await authDb.collection('customers').findOneAndUpdate(
        isObjId ? { _id: new mongoose.Types.ObjectId(carrierOrder.userId) } : { userId: carrierOrder.userId },
        { $inc: { walletBalance: carrierOrder.pricing.walletAmountPaidPaise } },
        { returnDocument: 'after' },
      );
      if (customer) {
        const newBal = Number((customer.walletBalance ?? customer.value?.walletBalance) ?? 0);
        await authDb.collection('wallettransactions').insertOne({
          transactionId: `txn_crr_ref_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          userId: String(customer._id || carrierOrder.userId),
          type: 'credit',
          category: 'carrier_refund',
          amount: carrierOrder.pricing.walletAmountPaidPaise,
          amountRupees: Number((carrierOrder.pricing.walletAmountPaidPaise / 100).toFixed(2)),
          balanceAfter: newBal,
          balanceAfterRupees: Number((newBal / 100).toFixed(2)),
          status: 'success',
          referenceId: carrierOrder.bookingCode,
          description: `Wallet refund for cancelled Carrier #${carrierOrder.bookingCode}`,
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch (refundErr) {
      log.error({ refundErr, bookingCode: carrierOrder.bookingCode }, 'Carrier wallet refund failed');
    }
  }

  carrierOrder.status = 'cancelled';
  carrierOrder.cancellationReason = reason;
  carrierOrder.cancelledBy = actor;
  carrierOrder.cancelledAt = now;
  carrierOrder.paymentStatus =
    carrierOrder.paymentStatus === 'paid' || carrierOrder.pricing?.walletAmountPaidPaise > 0
      ? 'refunded'
      : 'failed';
  carrierOrder.trackingHistory.push({
    status: 'cancelled',
    note: reason,
    changedBy: actor,
    timestamp: now.toISOString(),
  });
  carrierOrder.statusHistory.push({
    status: 'cancelled',
    changedBy: actor,
    changedAt: now.toISOString(),
    note: reason,
  });

  await carrierOrder.save();
}

async function expireStalePendingCarrierDrafts(userId: string): Promise<void> {
  const cutoff = new Date(Date.now() - PAYMENT_PENDING_EXPIRY_MS);
  const staleDrafts = await CarrierOrder.find({
    userId,
    status: 'payment_pending',
    createdAt: { $lt: cutoff },
  });
  for (const draft of staleDrafts) {
    await refundCarrierWalletAndCancelDraft(
      draft,
      'Unpaid Carrier booking draft expired after 30 minutes without payment',
      'System',
    );
  }
}

export async function createCarrierBooking(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Please sign in to book E-Shopy VayGo.' },
      });
      return;
    }

    await expireStalePendingCarrierDrafts(userId).catch(() => undefined);

    const existingPending = await CarrierOrder.findOne({
      userId,
      status: 'payment_pending',
    })
      .sort({ createdAt: -1 })
      .lean();
    if (existingPending) {
      res.status(409).json({
        success: false,
        data: { ...existingPending, id: String(existingPending._id) },
        error: {
          code: 'PENDING_PAYMENT_EXISTS',
          message: `You already have an unpaid VayGo booking (#${existingPending.bookingCode}). Complete its payment or cancel it first.`,
        },
      });
      return;
    }

    const {
      vehicleKey,
      pickupLocation: rawPickup,
      dropLocation: rawDrop,
      packageInfo: rawPackage,
      isPackersMovers: rawIsPackersMovers,
      packersMoversOptions: rawPmOptions,
      helperBooking: rawHelperBooking,
      walletAmountToUse = 0,
      paymentMode = 'razorpay',
    } = req.body || {};

    if (!isCarrierVehicleKey(vehicleKey)) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_VEHICLE', message: 'Select a valid VayGo vehicle type.' },
      });
      return;
    }

    if (String(paymentMode).toLowerCase() === 'cod') {
      res.status(422).json({
        success: false,
        error: {
          code: 'PAYMENT_METHOD_NOT_SUPPORTED',
          message: 'E-Shopy VayGo supports Online (Razorpay) and Wallet payments only.',
        },
      });
      return;
    }

    const pickup = await resolveStopCoords(rawPickup || {});
    const drop = await resolveStopCoords(rawDrop || {});

    if (!pickup.name || !pickup.phone || !pickup.line1 || !pickup.city || !pickup.pincode) {
      res.status(422).json({
        success: false,
        error: {
          code: 'INVALID_PICKUP',
          message: 'Complete pickup sender name, phone, street address, city, and pincode.',
        },
      });
      return;
    }

    const receiverDigits = normalizeIndianPhoneDigits(drop.phone);
    if (!drop.name || receiverDigits.length !== 10 || !drop.line1 || !drop.city || !drop.pincode) {
      res.status(422).json({
        success: false,
        error: {
          code: 'INVALID_DROP',
          message: 'Complete receiver name, 10-digit phone number, delivery address, city, and pincode.',
        },
      });
      return;
    }
    drop.phone = receiverDigits;

    const categoryRaw = String(rawPackage?.category || 'other').toLowerCase();
    const category: CarrierPackageCategory = (
      CARRIER_PACKAGE_CATEGORIES as readonly string[]
    ).includes(categoryRaw)
      ? (categoryRaw as CarrierPackageCategory)
      : 'other';
    const description = String(rawPackage?.description || '').trim();
    if (!description) {
      res.status(422).json({
        success: false,
        error: {
          code: 'PACKAGE_DESCRIPTION_REQUIRED',
          message: 'Describe the gift, product, or parcel you are sending.',
        },
      });
      return;
    }

    const settings = await getDeliverySettings();
    const carrierRates = mergeCarrierRates(settings.carrierRates);
    const rate = carrierRates[vehicleKey];
    if (!rate || rate.enabled === false) {
      res.status(422).json({
        success: false,
        error: { code: 'VEHICLE_DISABLED', message: 'Selected vehicle is currently unavailable.' },
      });
      return;
    }

    const tripScope = resolveTripScopeFromCities(pickup.city, drop.city);
    const isPackersMovers = Boolean(rawIsPackersMovers);
    const packersMoversScope = isPackersMovers
      ? tripScope === 'outstation'
        ? 'between_city'
        : 'within_city'
      : undefined;
    const helperBooking =
      vehicleKey === 'tata_ace' && rawHelperBooking?.withHelper
        ? {
            withHelper: true,
            helperCount: Math.max(1, Math.min(5, Math.round(Number(rawHelperBooking.helperCount || 1)))),
            serviceType: (['loading', 'unloading', 'both'].includes(rawHelperBooking.serviceType)
              ? rawHelperBooking.serviceType
              : 'both') as 'loading' | 'unloading' | 'both',
          }
        : undefined;

    const { distanceKm, estimatedDurationMin } = await computeRoadDistanceAndEta(pickup, drop);
    const pmOptions = (rawPmOptions || {}) as {
      loadSize?: '1bhk' | '2bhk' | '3bhk' | 'office' | 'few_items';
      floorsWithoutLift?: number;
      packingMaterial?: boolean;
    };
    const fare = isPackersMovers
      ? calculatePackersMoversFare({
          config: settings.packersMovers,
          distanceKm,
          tripScope,
          loadSize: pmOptions.loadSize,
          floorsWithoutLift: pmOptions.floorsWithoutLift,
          packingMaterial: Boolean(pmOptions.packingMaterial),
        })
      : calculateCarrierFare({
          rate,
          distanceKm,
          tripScope,
          outstationConfig: settings.vaygoOutstation,
          helperConfig: settings.tataAceHelperFares,
          helperBooking,
        });

    const bookingCode = `CRR-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const pickupOtp = generateDeliveryOtp();
    const customerEmail =
      req.user?.email || `${normalizeIndianPhoneDigits(pickup.phone) || 'customer'}@customer.eshopy.biz`;
    const customerName = pickup.name || req.user?.email || 'Customer';

    // Atomic wallet deduction if requested
    const requestedWallet = Math.max(0, Math.round(Number(walletAmountToUse || 0)));
    let walletAmountPaidPaise = 0;
    let isFullyPaidByWallet = false;

    if (requestedWallet > 0) {
      try {
        const authDb = getAuthDbForCarrier();
        const isObjId = mongoose.Types.ObjectId.isValid(userId);
        const customer = await authDb.collection('customers').findOne({
          $or: [
            ...(isObjId ? [{ _id: new mongoose.Types.ObjectId(userId) }] : []),
            { userId },
            { customerId: userId },
            { email: customerEmail.toLowerCase() },
          ],
        });

        if (customer && (customer.walletBalance || 0) > 0) {
          const actualDeduction = Math.min(
            requestedWallet,
            Number(customer.walletBalance || 0),
            fare.totalFarePaise,
          );
          if (actualDeduction > 0) {
            const updateResult = await authDb.collection('customers').findOneAndUpdate(
              { _id: customer._id, walletBalance: { $gte: actualDeduction } },
              { $inc: { walletBalance: -actualDeduction } },
              { returnDocument: 'after' },
            );
            if (updateResult) {
              walletAmountPaidPaise = actualDeduction;
              const newBal = Number(
                (updateResult.walletBalance ?? updateResult.value?.walletBalance) ?? 0,
              );
              await authDb.collection('wallettransactions').insertOne({
                transactionId: `txn_crr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                userId: String(customer._id),
                customerId: customer.customerId || customer.customer_id,
                type: 'debit',
                category: 'carrier_booking',
                amount: actualDeduction,
                amountRupees: Number((actualDeduction / 100).toFixed(2)),
                balanceAfter: newBal,
                balanceAfterRupees: Number((newBal / 100).toFixed(2)),
                status: 'success',
                referenceId: bookingCode,
                description: `Payment for E-Shopy VayGo #${bookingCode}`,
                metadata: { bookingCode },
                createdAt: new Date(),
                updatedAt: new Date(),
              });
              if (walletAmountPaidPaise >= fare.totalFarePaise) {
                isFullyPaidByWallet = true;
              }
            }
          }
        }
      } catch (walletErr) {
        log.error({ walletErr, userId, bookingCode }, 'Carrier wallet deduction failed');
      }
    }

    const gatewayAmountPaise = Math.max(0, fare.totalFarePaise - walletAmountPaidPaise);
    const effectivePaymentMethod = isFullyPaidByWallet
      ? 'Wallet'
      : walletAmountPaidPaise > 0
        ? 'Razorpay + Wallet'
        : 'Razorpay';

    const initialStatus: CarrierOrderStatus = isFullyPaidByWallet
      ? 'searching_rider'
      : 'payment_pending';
    const nowIso = new Date().toISOString();

    const carrierOrder = await CarrierOrder.create({
      bookingCode,
      userId,
      customerEmail,
      customerName,
      customerPhone: normalizeIndianPhoneDigits(pickup.phone) || pickup.phone,
      vehicleKey,
      vehicleLabel: rate.label,
      matchedPartnerVehicles: rate.matchedPartnerVehicles,
      pickupLocation: pickup,
      dropLocation: drop,
      tripScope,
      isPackersMovers,
      packersMoversScope,
      helperBooking: helperBooking
        ? { ...helperBooking, helperFarePaise: fare.helperFarePaise }
        : undefined,
      packageInfo: {
        category,
        description,
        weightLabel: String(rawPackage?.weightLabel || 'Up to 5 kg').trim(),
        isFragile: Boolean(rawPackage?.isFragile),
        deliveryInstructions: rawPackage?.deliveryInstructions
          ? String(rawPackage.deliveryInstructions).trim()
          : undefined,
        declaredValuePaise:
          typeof rawPackage?.declaredValuePaise === 'number' && rawPackage.declaredValuePaise > 0
            ? Math.round(rawPackage.declaredValuePaise)
            : undefined,
      },
      distanceKm,
      estimatedDurationMin,
      pricing: {
        baseFarePaise: fare.baseFarePaise,
        distanceFarePaise: fare.distanceFarePaise,
        outstationChargePaise: fare.outstationChargePaise,
        helperFarePaise: fare.helperFarePaise,
        gstPaise: fare.gstPaise,
        grandTotalPaise: fare.totalFarePaise,
        walletAmountPaidPaise,
        gatewayAmountPaise,
        riderPayoutPaise: fare.riderPayoutPaise,
      },
      paymentStatus: isFullyPaidByWallet ? 'paid' : 'pending',
      paymentMethod: effectivePaymentMethod,
      status: initialStatus,
      pickupOtp,
      pickupOtpVerified: false,
      deliveryOtpVerified: false,
      trackingHistory: [
        {
          status: initialStatus,
          note: isFullyPaidByWallet
            ? 'Booking paid via Wallet. Searching for nearest available rider.'
            : 'Booking created. Awaiting Razorpay payment confirmation.',
          changedBy: customerName,
          timestamp: nowIso,
        },
      ],
      statusHistory: [
        {
          status: initialStatus,
          changedBy: customerName,
          changedAt: nowIso,
          note: isFullyPaidByWallet
            ? `Paid in full via Wallet (₹${(walletAmountPaidPaise / 100).toFixed(2)}).`
            : 'Carrier booking initialized, awaiting online payment.',
        },
      ],
    });

    let autoAssignResult: { assigned: boolean; reason?: string } | null = null;
    if (isFullyPaidByWallet) {
      autoAssignResult = await tryAutoAssignCarrierOrder(carrierOrder, {
        actorLabel: 'Carrier Auto-Assign (Wallet Paid)',
      }).catch((err) => {
        log.warn({ err, bookingCode }, 'Non-blocking carrier auto-assign failed');
        return { assigned: false, reason: 'AUTO_ASSIGN_ERROR' };
      });
    }

    const freshOrder = await CarrierOrder.findById(carrierOrder._id);
    res.status(201).json({
      success: true,
      data: freshOrder || carrierOrder,
      autoAssigned: Boolean(autoAssignResult?.assigned),
      message: isFullyPaidByWallet
        ? autoAssignResult?.assigned
          ? 'Booking confirmed and closest rider assigned!'
          : 'Booking confirmed! Searching for the nearest rider.'
        : 'Booking created. Complete payment via Razorpay to dispatch a rider.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/carrier/orders
 * Lists authenticated customer's Carrier bookings.
 */
export async function listMyCarrierBookings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Sign in required.' } });
      return;
    }

    await expireStalePendingCarrierDrafts(userId).catch(() => undefined);

    const items = await CarrierOrder.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: {
        items: items.map((doc) => ({ ...doc, id: String(doc._id) })),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/carrier/orders/:id
 * Returns full Carrier booking details with live assignment tracking.
 */
export async function getCarrierBookingById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    const isAdmin = ['super_admin', 'admin', 'order_manager', 'support', 'finance_manager'].includes(
      req.user?.role || '',
    );

    let carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id)).lean();
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    if (!isAdmin && carrierOrder.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }

    if (carrierOrder.paymentStatus === 'paid' && carrierOrder.status === 'searching_rider') {
      await triggerThrottledDispatchSweep().catch(() => undefined);
      const refreshed = await CarrierOrder.findById(carrierOrder._id).lean();
      if (refreshed) carrierOrder = refreshed;
    }

    const activeAssignment = await DeliveryAssignment.findOne({
      orderId: String(carrierOrder._id),
      status: { $in: [...ACTIVE_DELIVERY_STATUSES] },
    })
      .select('partnerId assignmentCode status lastKnownLocation pickupLocation dropLocation partnerName partnerPhone vehicleType vehicleNumber pickupOtp pickupOtpVerified deliveryOtp otpVerified podPhotoUrl podSignatureUrl podRecipientName podNotes deliveredAt trackingHistory')
      .lean();

    const latestAssignment =
      activeAssignment ||
      (await DeliveryAssignment.findOne({ orderId: String(carrierOrder._id) })
        .sort({ createdAt: -1 })
        .select('partnerId assignmentCode status lastKnownLocation pickupLocation dropLocation partnerName partnerPhone vehicleType vehicleNumber pickupOtp pickupOtpVerified deliveryOtp otpVerified podPhotoUrl podSignatureUrl podRecipientName podNotes deliveredAt trackingHistory')
        .lean());

    let hydratedAssignment: any = latestAssignment;
    if (
      hydratedAssignment?.partnerId &&
      !['delivered', 'cancelled', 'failed'].includes(String(carrierOrder.status || ''))
    ) {
      const authDb = getAuthDbForCarrier();
      const partnerLocDoc = await authDb
        .collection('delivery_partners')
        .findOne(
          { partnerId: hydratedAssignment.partnerId },
          { projection: { currentLocation: 1 } },
        )
        .catch(() => null);
      const assignLoc = hydratedAssignment.lastKnownLocation;
      const partnerLoc = partnerLocDoc?.currentLocation;
      const assignMs = assignLoc?.updatedAt ? Date.parse(String(assignLoc.updatedAt)) : 0;
      const partnerMs = partnerLoc?.updatedAt ? Date.parse(String(partnerLoc.updatedAt)) : 0;
      const bestLoc =
        partnerLoc?.lat && (!assignLoc?.lat || (Number.isFinite(partnerMs) && partnerMs >= (Number.isFinite(assignMs) ? assignMs : 0)))
          ? partnerLoc
          : assignLoc?.lat
            ? assignLoc
            : partnerLoc?.lat
              ? partnerLoc
              : undefined;
      if (bestLoc) {
        hydratedAssignment = {
          ...hydratedAssignment,
          lastKnownLocation: bestLoc,
        };
      }
    }

    const showPickupOtp =
      !carrierOrder.pickupOtpVerified &&
      !hydratedAssignment?.pickupOtpVerified &&
      !['picked_up', 'in_transit', 'arrived_drop', 'delivered', 'cancelled', 'failed'].includes(
        carrierOrder.status,
      );
    const resolvedPickupOtp = showPickupOtp
      ? hydratedAssignment?.pickupOtp || carrierOrder.pickupOtp
      : undefined;

    const showDeliveryOtp =
      Boolean(hydratedAssignment?.deliveryOtp) &&
      !hydratedAssignment?.otpVerified &&
      ['picked_up', 'in_transit', 'arrived_drop'].includes(carrierOrder.status);

    res.json({
      success: true,
      data: {
        ...carrierOrder,
        id: String(carrierOrder._id),
        pickupOtp: resolvedPickupOtp,
        deliveryOtp: showDeliveryOtp ? hydratedAssignment?.deliveryOtp : undefined,
        activeAssignment: hydratedAssignment
          ? {
              ...hydratedAssignment,
              id: String(hydratedAssignment._id),
              pickupOtp: resolvedPickupOtp,
              deliveryOtp: showDeliveryOtp ? hydratedAssignment.deliveryOtp : undefined,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/carrier/orders/:id/verify-pickup-otp
 * Sender verifies the 4-digit Pickup OTP shown by the rider to unlock transit & receiver drop address.
 */
export async function verifyCarrierPickupOtp(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    const submittedOtp = String(req.body?.otp ?? '').replace(/\D/g, '').trim();
    if (submittedOtp.length !== 4) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_OTP_FORMAT', message: 'Enter the 4-digit Pickup OTP shown on your rider’s screen.' },
      });
      return;
    }

    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id));
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    if (carrierOrder.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only the sender can verify pickup handover.' } });
      return;
    }

    if (['cancelled', 'delivered', 'failed'].includes(carrierOrder.status)) {
      res.status(409).json({
        success: false,
        error: { code: 'INVALID_STATE', message: `Cannot verify pickup in '${carrierOrder.status}' state.` },
      });
      return;
    }

    const assignment = await DeliveryAssignment.findOne({
      orderId: String(carrierOrder._id),
      status: { $in: [...ACTIVE_DELIVERY_STATUSES] },
    });

    if (!assignment) {
      res.status(404).json({
        success: false,
        error: { code: 'NO_ACTIVE_ASSIGNMENT', message: 'No active rider is assigned yet.' },
      });
      return;
    }

    if (assignment.status === 'assigned') {
      res.status(409).json({
        success: false,
        error: { code: 'RIDER_NOT_ACCEPTED', message: 'Wait for the rider to accept the booking first.' },
      });
      return;
    }

    if (assignment.pickupOtpVerified || ['picked_up', 'in_transit', 'arrived_customer', 'delivered'].includes(assignment.status)) {
      res.status(409).json({
        success: false,
        error: { code: 'ALREADY_PICKED_UP', message: 'Pickup handover has already been confirmed.' },
      });
      return;
    }

    const expectedOtp = String(assignment.pickupOtp || carrierOrder.pickupOtp || '').replace(/\D/g, '').trim();
    if (!expectedOtp || submittedOtp !== expectedOtp) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_PICKUP_OTP', message: 'Incorrect 4-digit Pickup OTP. Check the code on the rider’s app.' },
      });
      return;
    }

    const now = new Date();
    const actor = carrierOrder.customerName || 'Sender';
    assignment.pickupOtpVerified = true;
    assignment.pickupOtpVerifiedAt = now;
    assignment.pickupOtpVerifiedBy = actor;
    assignment.arrivedPickupAt = assignment.arrivedPickupAt || now;
    assignment.pickedUpAt = now;
    assignment.status = 'picked_up';
    assignment.trackingHistory.push({
      status: 'picked_up',
      note: `Pickup OTP verified by sender (${actor}); parcel handed over to ${assignment.partnerName}`,
      changedBy: actor,
      timestamp: now.toISOString(),
    });

    carrierOrder.pickupOtpVerified = true;
    carrierOrder.pickupOtpVerifiedAt = now;
    carrierOrder.status = 'picked_up';
    syncCarrierOrderDeliveryDetails(carrierOrder, assignment);
    carrierOrder.trackingHistory.push({
      status: 'picked_up',
      note: `Sender confirmed handover to ${assignment.partnerName}. In transit to receiver.`,
      changedBy: actor,
      timestamp: now.toISOString(),
    });
    carrierOrder.statusHistory.push({
      status: 'picked_up',
      changedBy: actor,
      changedAt: now.toISOString(),
      note: 'Pickup OTP verified by sender.',
    });

    await Promise.all([assignment.save(), carrierOrder.save()]);

    res.json({
      success: true,
      data: carrierOrder,
      message: 'Pickup handover verified! Your parcel is now on the way.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/carrier/orders/:id/cancel
 * Customer cancels booking before pickup; refunds wallet portion if applicable.
 */
export async function cancelCarrierBooking(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id));
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    if (carrierOrder.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }

    if (['picked_up', 'in_transit', 'arrived_drop', 'delivered'].includes(carrierOrder.status)) {
      res.status(409).json({
        success: false,
        error: {
          code: 'CANNOT_CANCEL_AFTER_PICKUP',
          message: 'Parcel has already been picked up and cannot be cancelled directly.',
        },
      });
      return;
    }

    if (carrierOrder.status === 'cancelled') {
      res.json({ success: true, data: carrierOrder, message: 'Booking already cancelled.' });
      return;
    }

    const reason = String(req.body?.reason || 'Cancelled by customer').trim();
    const actor = carrierOrder.customerName || 'Customer';

    await refundCarrierWalletAndCancelDraft(carrierOrder, reason, actor);
    res.json({ success: true, data: carrierOrder, message: 'Carrier booking cancelled.' });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// ADMIN CARRIER MANAGEMENT ENDPOINTS
// ==========================================

export async function adminListCarrierOrders(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = String(req.query.status || '').trim();
    const vehicleKey = String(req.query.vehicleKey || '').trim();
    const paymentStatus = String(req.query.paymentStatus || '').trim();
    const search = String(req.query.search || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

    const filter: Record<string, unknown> = {};
    if (status && status !== 'all' && isCarrierOrderStatus(status)) {
      filter.status = status;
    } else if (!status || status === 'all') {
      filter.status = { $ne: 'payment_pending' };
    }
    if (vehicleKey && vehicleKey !== 'all' && isCarrierVehicleKey(vehicleKey)) {
      filter.vehicleKey = vehicleKey;
    }
    if (paymentStatus && paymentStatus !== 'all') {
      filter.paymentStatus = paymentStatus;
    }
    const dateCond = buildDateRangeCondition(
      req.query.dateFrom ?? req.query.startDate,
      req.query.dateTo ?? req.query.endDate,
    );
    if (dateCond) {
      filter.createdAt = dateCond;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { bookingCode: regex },
        { customerName: regex },
        { customerPhone: regex },
        { 'pickupLocation.name': regex },
        { 'pickupLocation.phone': regex },
        { 'dropLocation.name': regex },
        { 'dropLocation.phone': regex },
        { 'deliveryDetails.partnerId': regex },
        { 'deliveryDetails.partnerName': regex },
      ];
    }

    const [items, allCounts] = await Promise.all([
      CarrierOrder.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      CarrierOrder.aggregate([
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
      paymentPending: 0,
      searchingRider: 0,
      activeInTransit: 0,
      delivered: 0,
      cancelled: 0,
      totalRevenuePaise: 0,
    };
    for (const row of allCounts as Array<{ _id: string; count: number; revenuePaise: number }>) {
      if (row._id === 'payment_pending') {
        summary.paymentPending += row.count;
        continue;
      }
      summary.total += row.count;
      summary.totalRevenuePaise += row.revenuePaise || 0;
      if (row._id === 'searching_rider') summary.searchingRider += row.count;
      if (['rider_assigned', 'rider_accepted', 'arrived_pickup', 'picked_up', 'in_transit', 'arrived_drop'].includes(row._id)) {
        summary.activeInTransit += row.count;
      }
      if (row._id === 'delivered') summary.delivered += row.count;
      if (row._id === 'cancelled' || row._id === 'failed') summary.cancelled += row.count;
    }

    res.json({
      success: true,
      data: {
        items: items.map((doc) => ({ ...doc, id: String(doc._id) })),
        summary,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminGetCarrierCandidates(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id)).lean();
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    const { candidates, nearbyAlternatives } = await fetchEligibleCarrierPartners({
      matchedPartnerVehicles: carrierOrder.matchedPartnerVehicles,
      pickupLocation: carrierOrder.pickupLocation,
      maxRadiusKm: 100,
      vehicleKey: carrierOrder.vehicleKey,
      tripScope: carrierOrder.tripScope,
      isPackersMovers: carrierOrder.isPackersMovers,
      packersMoversScope: carrierOrder.packersMoversScope,
      withHelper: carrierOrder.helperBooking?.withHelper,
      helperCount: carrierOrder.helperBooking?.helperCount,
      helperServiceType: carrierOrder.helperBooking?.serviceType,
    });

    const serializeCandidate = (c: (typeof candidates)[number]) => ({
      id: String(c.partner._id),
      partnerId: c.partner.partnerId,
      name: c.partner.name,
      mobileNumber: c.partner.mobileNumber,
      vehicleType: c.partner.vehicleType || 'auto',
      vehicleNumber: c.partner.vehicleNumber || '',
      vaygoPreferences: c.partner.vaygoPreferences,
      availabilityStatus: c.partner.availabilityStatus || 'offline',
      rating: c.partner.rating ?? 5,
      totalDeliveries: c.partner.totalDeliveries ?? 0,
      distanceKm: c.distanceKm,
      isOnline: c.isOnline,
      isBusy: c.isBusy,
      busyOrderNumber: c.busyOrderNumber,
      isGpsFresh: c.isFresh,
      preferenceMatches: c.preferenceMatches,
      mismatchReasons: c.mismatchReasons,
    });

    res.json({
      success: true,
      data: {
        bookingCode: carrierOrder.bookingCode,
        vehicleKey: carrierOrder.vehicleKey,
        vehicleLabel: carrierOrder.vehicleLabel,
        tripScope: carrierOrder.tripScope || 'within_city',
        isPackersMovers: Boolean(carrierOrder.isPackersMovers),
        helperBooking: carrierOrder.helperBooking,
        pickupLocation: carrierOrder.pickupLocation,
        noExactMatch: candidates.length === 0,
        noMatchMessage:
          candidates.length === 0
            ? nearbyAlternatives.length > 0
              ? 'No exact match found. Showing nearby available VayGo partners with mismatch details.'
              : 'No active VayGo partners found nearby.'
            : undefined,
        candidates: candidates.map(serializeCandidate),
        nearbyAlternatives: nearbyAlternatives.map(serializeCandidate),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminAssignCarrierRider(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const requestedPartnerId = String(req.body?.partnerId || '').trim();
    if (!requestedPartnerId) {
      res.status(422).json({ success: false, error: { code: 'PARTNER_REQUIRED', message: 'partnerId is required.' } });
      return;
    }

    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id));
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    if (['delivered', 'cancelled', 'failed'].includes(carrierOrder.status)) {
      res.status(409).json({
        success: false,
        error: { code: 'TERMINAL_STATE', message: `Cannot assign rider in '${carrierOrder.status}' status.` },
      });
      return;
    }

    const authDb = getAuthDbForCarrier();
    const partner = await authDb.collection('delivery_partners').findOne({
      $or: [
        { partnerId: requestedPartnerId },
        ...(mongoose.Types.ObjectId.isValid(requestedPartnerId)
          ? [{ _id: new mongoose.Types.ObjectId(requestedPartnerId) }]
          : []),
      ],
    });

    if (!partner) {
      res.status(404).json({ success: false, error: { code: 'PARTNER_NOT_FOUND', message: 'VayGo partner not found.' } });
      return;
    }

    if (partner.partnerProgram !== 'vaygo') {
      res.status(400).json({
        success: false,
        error: {
          code: 'PROGRAM_MISMATCH',
          message: 'E-Shopy VayGo orders can ONLY be assigned to VayGo partners (not E-Shopy Riders).',
        },
      });
      return;
    }

    const actor = req.user?.email || 'Admin';
    await cancelActiveAssignmentForCarrierOrder(
      carrierOrder,
      `Reassigned by ${actor}`,
      actor,
    );

    const assignment = await createAssignmentForCarrierOrder({
      carrierOrder,
      partner: partner as any,
      actorLabel: actor,
      checkPartnerBusy: true,
    });

    res.json({
      success: true,
      data: {
        carrierOrder,
        assignment,
      },
      message: `Assigned ${partner.name} (${partner.partnerId}) to ${carrierOrder.bookingCode}.`,
    });
  } catch (err: any) {
    if (err?.statusCode) {
      res.status(err.statusCode).json({
        success: false,
        error: { code: err.code || 'ASSIGN_FAILED', message: err.message },
      });
      return;
    }
    next(err);
  }
}

export async function adminAutoAssignCarrierOrders(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const pendingOrders = await CarrierOrder.find({
      paymentStatus: 'paid',
      status: 'searching_rider',
    }).sort({ createdAt: 1 });

    const busyPartnerIds = new Set<string>();
    let assignedCount = 0;
    const failures: Array<{ bookingCode: string; reason: string }> = [];

    for (const order of pendingOrders) {
      const result = await tryAutoAssignCarrierOrder(order, {
        actorLabel: 'Admin Batch Carrier Auto-Assign',
        busyPartnerIds,
      });
      if (result.assigned) {
        assignedCount++;
      } else {
        failures.push({ bookingCode: order.bookingCode, reason: result.reason || 'UNAVAILABLE' });
      }
    }

    res.json({
      success: true,
      data: {
        processed: pendingOrders.length,
        assignedCount,
        failures,
      },
      message: `Auto-assigned ${assignedCount} of ${pendingOrders.length} pending Carrier booking(s).`,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateCarrierStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { status, note } = req.body || {};
    if (!isCarrierOrderStatus(status)) {
      res.status(422).json({ success: false, error: { code: 'INVALID_STATUS', message: 'Invalid Carrier status.' } });
      return;
    }

    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id));
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Carrier booking not found.' } });
      return;
    }

    if (!canTransitionCarrier(carrierOrder.status, status)) {
      res.status(409).json({
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot move Carrier booking from '${carrierOrder.status}' to '${status}'.`,
        },
      });
      return;
    }

    const actor = req.user?.email || 'Admin';
    const now = new Date();
    if (status === 'cancelled' || status === 'failed') {
      await cancelActiveAssignmentForCarrierOrder(
        carrierOrder,
        String(note || `Marked ${status} by ${actor}`),
        actor,
      );
      carrierOrder.cancelledBy = actor;
      carrierOrder.cancelledAt = now;
      carrierOrder.cancellationReason = String(note || `Marked ${status} by Admin`);
    }

    carrierOrder.status = status;
    if (status === 'delivered') carrierOrder.deliveredAt = now;
    carrierOrder.statusHistory.push({
      status,
      changedBy: actor,
      changedAt: now.toISOString(),
      note: String(note || `Status updated to ${status.replace(/_/g, ' ')} by ${actor}`),
    });
    carrierOrder.trackingHistory.push({
      status,
      note: String(note || `Admin updated status to ${status.replace(/_/g, ' ')}`),
      changedBy: actor,
      timestamp: now.toISOString(),
    });

    await carrierOrder.save();
    res.json({ success: true, data: carrierOrder, message: 'Carrier status updated.' });
  } catch (err) {
    next(err);
  }
}

export async function adminGetCarrierSettings(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await getDeliverySettings();
    res.json({
      success: true,
      data: {
        carrierRates: mergeCarrierRates(settings.carrierRates),
        tataAceHelperFares: settings.tataAceHelperFares,
        vaygoOutstation: settings.vaygoOutstation,
        packersMovers: settings.packersMovers,
        ecommerceShipping: settings.ecommerceShipping,
        maxAutoAssignRadiusKm: settings.maxAutoAssignRadiusKm,
        updatedBy: settings.updatedBy,
        updatedAt: settings.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateCarrierSettings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const carrierRates = req.body?.carrierRates as
      | Partial<Record<CarrierVehicleOptionKey, Partial<CarrierVehicleRateConfig>>>
      | undefined;

    const updated = await updateDeliverySettings({
      carrierRates,
      tataAceHelperFares: req.body?.tataAceHelperFares,
      vaygoOutstation: req.body?.vaygoOutstation,
      packersMovers: req.body?.packersMovers,
      ecommerceShipping: req.body?.ecommerceShipping,
      maxAutoAssignRadiusKm: req.body?.maxAutoAssignRadiusKm,
      updatedBy: req.user?.email || 'Admin',
    });

    res.json({
      success: true,
      data: {
        carrierRates: updated.carrierRates,
        tataAceHelperFares: updated.tataAceHelperFares,
        vaygoOutstation: updated.vaygoOutstation,
        packersMovers: updated.packersMovers,
        ecommerceShipping: updated.ecommerceShipping,
        maxAutoAssignRadiusKm: updated.maxAutoAssignRadiusKm,
        updatedBy: updated.updatedBy,
        updatedAt: updated.updatedAt,
      },
      message: 'VayGo pricing & fare settings updated.',
    });
  } catch (err) {
    next(err);
  }
}

// ==========================================
// RAZORPAY CONFIRMATION & VAYGO PARTNER ENDPOINTS
// ==========================================

function verifyCarrierRazorpaySignature(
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
  return { ok: expected === signature, paymentRef: paymentId };
}

/**
 * POST /api/v1/carrier/orders/:id/confirm-payment
 * Verifies Razorpay signature and auto-dispatches nearest matching VayGo partner.
 */
export async function confirmCarrierOrderPayment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.user?.userId;
    const carrierOrder = await CarrierOrder.findOne(getCarrierOrderQuery(req.params.id));
    if (!carrierOrder) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'VayGo booking not found.' } });
      return;
    }
    if (carrierOrder.userId !== userId) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      return;
    }
    if (carrierOrder.paymentStatus === 'paid') {
      res.json({ success: true, data: carrierOrder, message: 'Payment already confirmed.' });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    let verification = verifyCarrierRazorpaySignature(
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
    carrierOrder.paymentStatus = 'paid';
    carrierOrder.paymentReference = verification.paymentRef;
    carrierOrder.gatewayOrderId = razorpay_order_id;
    carrierOrder.status = 'searching_rider';
    carrierOrder.trackingHistory.push({
      status: 'searching_rider',
      note: `Prepaid payment confirmed (${verification.paymentRef}). Searching for nearest VayGo partner.`,
      changedBy: 'Razorpay',
      timestamp: nowIso,
    });
    carrierOrder.statusHistory.push({
      status: 'searching_rider',
      changedBy: 'Razorpay',
      changedAt: nowIso,
      note: 'Razorpay payment verified.',
    });
    await carrierOrder.save();

    const assign = await tryAutoAssignCarrierOrder(carrierOrder, {
      actorLabel: 'VayGo Auto-Assign (Razorpay Paid)',
    }).catch((err) => {
      log.warn({ err, bookingCode: carrierOrder.bookingCode }, 'VayGo auto-assign failed after payment');
      return { assigned: false, reason: 'AUTO_ASSIGN_ERROR' };
    });

    const fresh = await CarrierOrder.findById(carrierOrder._id);
    res.json({
      success: true,
      data: fresh || carrierOrder,
      autoAssigned: Boolean(assign.assigned),
      message: assign.assigned
        ? 'Payment verified and closest VayGo partner assigned!'
        : 'Payment verified! Searching for the nearest VayGo partner.',
    });
  } catch (err) {
    next(err);
  }
}

async function resolveVayGoPartnerForRequest(req: Request, res: Response) {
  if (!req.user || req.user.role !== 'delivery_partner') {
    res.status(403).json({
      success: false,
      error: { code: 'VAYGO_PARTNER_REQUIRED', message: 'VayGo partner account required.' },
    });
    return null;
  }
  const authDb = getAuthDbForCarrier();
  const lookupOr: Record<string, unknown>[] = [];
  if (req.user.deliveryPartnerId) lookupOr.push({ partnerId: req.user.deliveryPartnerId });
  if (mongoose.Types.ObjectId.isValid(req.user.userId)) {
    lookupOr.push({ _id: new mongoose.Types.ObjectId(req.user.userId) });
  }
  const partner = await authDb.collection('delivery_partners').findOne(
    lookupOr.length > 0 ? { $or: lookupOr } : { partnerId: req.user.userId },
  );
  if (!partner || partner.partnerProgram !== 'vaygo') {
    res.status(403).json({
      success: false,
      error: {
        code: 'PROGRAM_MISMATCH',
        message: 'This endpoint is strictly restricted to VayGo fleet partners.',
      },
    });
    return null;
  }
  if (
    partner.activeSessionId &&
    (!req.user?.sessionId || partner.activeSessionId !== req.user.sessionId)
  ) {
    res.status(401).json({
      success: false,
      error: {
        code: 'SESSION_REVOKED',
        message: 'Your session is no longer active on this device. Please sign in again.',
      },
    });
    return null;
  }
  if (partner.status !== 'active' || !partner.isActive) {
    res.status(403).json({
      success: false,
      error: {
        code: 'ACCOUNT_NOT_ACTIVE',
        message: 'Your VayGo partner account is pending Admin approval or suspended.',
      },
    });
    return null;
  }
  return partner;
}

export async function listVayGoPartnerAssignments(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partner = await resolveVayGoPartnerForRequest(req, res);
    if (!partner) return;

    if (partner.availabilityStatus === 'online') {
      await triggerThrottledDispatchSweep({ force: req.query.sweep === '1' }).catch(() => undefined);
    }

    const items = await DeliveryAssignment.find({
      partnerId: partner.partnerId,
      taskType: 'carrier',
    })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      data: {
        items: items.map((d) => sanitizeAssignmentForPartner(d)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptVayGoPartnerAssignment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partner = await resolveVayGoPartnerForRequest(req, res);
    if (!partner) return;

    if (partner.kycStatus !== 'verified') {
      res.status(403).json({
        success: false,
        error: {
          code: 'KYC_NOT_VERIFIED',
          message: 'Complete KYC verification before accepting VayGo bookings.',
        },
      });
      return;
    }

    if (partner.availabilityStatus === 'offline') {
      res.status(403).json({
        success: false,
        error: {
          code: 'RIDER_OFFLINE',
          message: 'Go Online with live GPS before accepting a booking.',
        },
      });
      return;
    }

    const bodyLat = typeof req.body?.lat === 'number' && !Number.isNaN(req.body.lat) ? req.body.lat : undefined;
    const bodyLng = typeof req.body?.lng === 'number' && !Number.isNaN(req.body.lng) ? req.body.lng : undefined;
    const hasLiveGps =
      (typeof bodyLat === 'number' && typeof bodyLng === 'number') ||
      (typeof partner.currentLocation?.lat === 'number' &&
        typeof partner.currentLocation?.lng === 'number');

    if (!hasLiveGps) {
      res.status(422).json({
        success: false,
        error: {
          code: 'GPS_REQUIRED',
          message: 'Live GPS location is required before accepting VayGo bookings.',
        },
      });
      return;
    }

    const id = String(req.params.id || '');
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: new mongoose.Types.ObjectId(id), partnerId: partner.partnerId, taskType: 'carrier' }
      : { assignmentCode: id, partnerId: partner.partnerId, taskType: 'carrier' };

    const assignment = await DeliveryAssignment.findOne(query);
    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'VayGo assignment not found.' } });
      return;
    }
    if (assignment.status !== 'assigned') {
      res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: `Cannot accept in '${assignment.status}' state.` } });
      return;
    }

    const otherActive = await DeliveryAssignment.findOne({
      partnerId: partner.partnerId,
      _id: { $ne: assignment._id },
      status: { $in: [...ACTIVE_DELIVERY_STATUSES] },
    })
      .select('orderNumber')
      .lean();
    if (otherActive) {
      res.status(409).json({
        success: false,
        error: {
          code: 'ACTIVE_TRIP_IN_PROGRESS',
          message: `Complete your active trip (#${otherActive.orderNumber}) before accepting another booking.`,
        },
      });
      return;
    }

    const now = new Date();
    assignment.status = 'accepted';
    assignment.acceptedAt = now;
    if (typeof bodyLat === 'number' && typeof bodyLng === 'number') {
      assignment.lastKnownLocation = { lat: bodyLat, lng: bodyLng, updatedAt: now.toISOString() };
    }
    assignment.trackingHistory.push({
      status: 'accepted',
      note: `Accepted by VayGo partner ${partner.name}`,
      lat: bodyLat,
      lng: bodyLng,
      changedBy: partner.name,
      timestamp: now.toISOString(),
    });
    await assignment.save();

    await syncCarrierOrderFromAssignment({
      assignment,
      nextAssignmentStatus: 'accepted',
      actor: partner.name,
      note: `VayGo partner ${partner.name} accepted your booking.`,
      lat: bodyLat,
      lng: bodyLng,
    });

    const authDb = getAuthDbForCarrier();
    await authDb
      .collection('delivery_partners')
      .updateOne(
        { _id: partner._id },
        {
          $set: {
            availabilityStatus: 'on_delivery',
            lastActiveAt: now,
            ...(typeof bodyLat === 'number' && typeof bodyLng === 'number'
              ? { currentLocation: { lat: bodyLat, lng: bodyLng, updatedAt: now.toISOString() } }
              : {}),
          },
        },
      )
      .catch(() => undefined);

    res.json({
      success: true,
      data: sanitizeAssignmentForPartner(assignment),
      message: 'Booking accepted! Navigate to pickup.',
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectVayGoPartnerAssignment(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partner = await resolveVayGoPartnerForRequest(req, res);
    if (!partner) return;

    const id = String(req.params.id || '');
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: new mongoose.Types.ObjectId(id), partnerId: partner.partnerId, taskType: 'carrier' }
      : { assignmentCode: id, partnerId: partner.partnerId, taskType: 'carrier' };

    const assignment = await DeliveryAssignment.findOne(query);
    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'VayGo assignment not found.' } });
      return;
    }
    if (!['assigned', 'accepted'].includes(assignment.status)) {
      res.status(409).json({ success: false, error: { code: 'INVALID_STATE', message: 'Cannot reject after pickup.' } });
      return;
    }

    const now = new Date();
    const reason = String(req.body?.reason || 'Declined by VayGo partner').trim();
    assignment.status = 'cancelled';
    assignment.cancelledAt = now;
    assignment.failureReason = reason;
    assignment.trackingHistory.push({
      status: 'cancelled',
      note: reason,
      changedBy: partner.name,
      timestamp: now.toISOString(),
    });
    await assignment.save();

    const carrierOrder = await syncCarrierOrderFromAssignment({
      assignment,
      nextAssignmentStatus: 'cancelled',
      actor: partner.name,
      note: `Declined by ${partner.name}; searching next VayGo partner.`,
    });

    const authDb = getAuthDbForCarrier();
    await authDb
      .collection('delivery_partners')
      .updateOne(
        { _id: partner._id },
        { $set: { availabilityStatus: 'online', lastActiveAt: now } },
      )
      .catch(() => undefined);

    if (carrierOrder) {
      await tryAutoAssignCarrierOrder(carrierOrder, { actorLabel: 'VayGo Re-Dispatch' }).catch(() => undefined);
    }

    res.json({ success: true, message: 'Booking declined and returned to dispatch.' });
  } catch (err) {
    next(err);
  }
}

export async function updateVayGoPartnerAssignmentStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partner = await resolveVayGoPartnerForRequest(req, res);
    if (!partner) return;

    const {
      status,
      pickupOtp,
      deliveryOtp,
      firebaseIdToken,
      otp,
      photoUrl,
      signatureDataUrl,
      recipientName,
      note,
      reason,
      lat,
      lng,
    } = req.body || {};

    const allowed: Array<
      'arrived_pickup' | 'picked_up' | 'in_transit' | 'arrived_customer' | 'delivered' | 'failed'
    > = ['arrived_pickup', 'picked_up', 'in_transit', 'arrived_customer', 'delivered', 'failed'];

    if (!allowed.includes(status)) {
      res.status(422).json({
        success: false,
        error: { code: 'INVALID_STATUS', message: 'Invalid VayGo trip status transition.' },
      });
      return;
    }

    const id = String(req.params.id || '');
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: new mongoose.Types.ObjectId(id), partnerId: partner.partnerId, taskType: 'carrier' }
      : { assignmentCode: id, partnerId: partner.partnerId, taskType: 'carrier' };

    const assignment = await DeliveryAssignment.findOne(query);
    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'VayGo assignment not found.' } });
      return;
    }

    if (!canTransitionDelivery(assignment.status, status)) {
      res.status(409).json({
        success: false,
        error: {
          code: 'INVALID_TRANSITION',
          message: `Cannot move trip from '${assignment.status.replace(/_/g, ' ')}' to '${String(status).replace(/_/g, ' ')}'.`,
          details: { allowed: nextDeliveryStatuses(assignment.status) },
        },
      });
      return;
    }

    const carrierCheck = await CarrierOrder.findOne(getCarrierOrderQuery(assignment.orderId))
      .select('status')
      .lean();
    if (carrierCheck?.status === 'cancelled') {
      res.status(409).json({
        success: false,
        error: { code: 'ORDER_CANCELLED', message: 'This VayGo booking was cancelled.' },
      });
      return;
    }

    if (status === 'failed' && !String(reason || note || '').trim()) {
      res.status(422).json({
        success: false,
        error: { code: 'REASON_REQUIRED', message: 'Please provide an issue reason.' },
      });
      return;
    }

    // Strict Pickup OTP validation before parcel collection / transit
    if (status === 'picked_up' && !assignment.pickupOtpVerified) {
      const code = String(pickupOtp || '').replace(/\D/g, '').trim();
      if (code.length !== 4) {
        res.status(422).json({
          success: false,
          error: {
            code: 'PICKUP_OTP_REQUIRED',
            message: 'Ask the sender for the 4-digit Pickup OTP shown on their screen.',
          },
        });
        return;
      }
      const expected = String(assignment.pickupOtp || '').replace(/\D/g, '').trim();
      if (!expected || code !== expected) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_PICKUP_OTP',
            message: 'Incorrect 4-digit Pickup OTP. Confirm the code with the sender.',
          },
        });
        return;
      }
      assignment.pickupOtpVerified = true;
      assignment.pickupOtpVerifiedAt = new Date();
      assignment.pickupOtpVerifiedBy = partner.name || partner.partnerId;
    } else if (
      (status === 'in_transit' || status === 'arrived_customer' || status === 'delivered') &&
      !assignment.pickupOtpVerified
    ) {
      res.status(403).json({
        success: false,
        error: {
          code: 'PICKUP_OTP_NOT_VERIFIED',
          message: 'Collect and verify the 4-digit Pickup OTP from the sender first.',
        },
      });
      return;
    }

    // Geocode pickup / drop coords lazily if missing so geofence checks accurately
    if ((status === 'arrived_pickup' || status === 'picked_up') && assignment.pickupLocation) {
      const pIsCentroid = isBroadCountryCentroid(assignment.pickupLocation.lat, assignment.pickupLocation.lng);
      if (typeof assignment.pickupLocation.lat !== 'number' || typeof assignment.pickupLocation.lng !== 'number' || pIsCentroid) {
        const geo = await geocodeStopLocation(assignment.pickupLocation, { timeoutMs: 1100, maxQueries: 2 });
        if (geo) {
          assignment.pickupLocation.lat = geo.lat;
          assignment.pickupLocation.lng = geo.lng;
        }
      }
    } else if ((status === 'arrived_customer' || status === 'delivered') && assignment.dropLocation) {
      const dIsCentroid = isBroadCountryCentroid(assignment.dropLocation.lat, assignment.dropLocation.lng);
      if (typeof assignment.dropLocation.lat !== 'number' || typeof assignment.dropLocation.lng !== 'number' || dIsCentroid) {
        const geo = await geocodeStopLocation(assignment.dropLocation, { timeoutMs: 1100, maxQueries: 2 });
        if (geo) {
          assignment.dropLocation.lat = geo.lat;
          assignment.dropLocation.lng = geo.lng;
        }
      }
    }

    // Enforce GPS + 300m stop geofence (same rule as E-Shopy Delivery)
    const parsedLat = typeof lat === 'number' && !Number.isNaN(lat) ? lat : undefined;
    const parsedLng = typeof lng === 'number' && !Number.isNaN(lng) ? lng : undefined;
    const radiusEnv = Number(
      status === 'arrived_customer' || status === 'delivered'
        ? process.env.VAYGO_DROP_RADIUS_METERS ?? process.env.DELIVERY_CUSTOMER_RADIUS_METERS ?? process.env.DELIVERY_PICKUP_RADIUS_METERS
        : process.env.VAYGO_PICKUP_RADIUS_METERS ?? process.env.DELIVERY_PICKUP_RADIUS_METERS,
    );
    const maxRadiusMeters =
      Number.isFinite(radiusEnv) && radiusEnv > 0
        ? radiusEnv
        : DEFAULT_PICKUP_GEOFENCE_METERS;

    const geofence = validateStopGeofence({
      status,
      riderLat: parsedLat,
      riderLng: parsedLng,
      pickupLat: assignment.pickupLocation?.lat,
      pickupLng: assignment.pickupLocation?.lng,
      pickupName: assignment.pickupLocation?.name,
      pickupLine1: assignment.pickupLocation?.line1,
      dropLat: assignment.dropLocation?.lat,
      dropLng: assignment.dropLocation?.lng,
      dropName: assignment.dropLocation?.name,
      dropLine1: assignment.dropLocation?.line1,
      maxRadiusMeters,
      requirePickupCoords: true,
    });
    if (!geofence.ok) {
      res.status(422).json({
        success: false,
        error: {
          code: geofence.code,
          message: geofence.message,
          details: {
            distanceMeters: geofence.distanceMeters,
            maxRadiusMeters: geofence.maxRadiusMeters,
          },
        },
      });
      return;
    }

    // Strict Delivery Verification on completion (Firebase 6-digit SMS OTP or fallback 4-digit PIN)
    if (status === 'delivered') {
      const submittedToken = String(firebaseIdToken || '').trim();
      const submittedDeliveryOtp = String(deliveryOtp ?? otp ?? '').replace(/\D/g, '').trim();
      const expectedDeliveryOtp = String(assignment.deliveryOtp ?? '').replace(/\D/g, '').trim();

      if (submittedToken) {
        const fbVerify = await verifyFirebasePhoneIdToken(
          submittedToken,
          assignment.dropLocation?.phone,
        );
        if (!fbVerify.ok) {
          res.status(400).json({
            success: false,
            error: {
              code: fbVerify.code || 'INVALID_FIREBASE_OTP',
              message: fbVerify.message || 'Receiver Firebase SMS OTP verification failed.',
            },
          });
          return;
        }
        assignment.firebaseVerifiedUid = fbVerify.uid;
        assignment.firebaseVerifiedPhone = fbVerify.phoneNumber;
      } else if (expectedDeliveryOtp && submittedDeliveryOtp) {
        if (submittedDeliveryOtp.length !== 4 || submittedDeliveryOtp !== expectedDeliveryOtp) {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_OTP',
              message: 'Incorrect 4-digit Delivery OTP. Confirm with the customer/receiver.',
            },
          });
          return;
        }
      } else if (assignment.firebaseOtpRequired) {
        res.status(422).json({
          success: false,
          error: {
            code: 'FIREBASE_OTP_REQUIRED',
            message: 'Send and verify the 6-digit Firebase SMS OTP on the receiver phone first.',
          },
        });
        return;
      } else if (expectedDeliveryOtp) {
        res.status(422).json({
          success: false,
          error: {
            code: 'DELIVERY_OTP_REQUIRED',
            message: 'Enter the 4-digit Delivery Handover OTP from the booking customer.',
          },
        });
        return;
      }

      assignment.otpVerified = true;
      assignment.podPhotoUrl = photoUrl || assignment.podPhotoUrl;
      assignment.podSignatureUrl = signatureDataUrl || assignment.podSignatureUrl;
      assignment.podRecipientName = String(recipientName || assignment.dropLocation?.name || '').trim();
      assignment.podNotes = note ? String(note).trim() : assignment.podNotes;
    }

    const now = new Date();
    assignment.status = status;
    if (status === 'arrived_pickup') assignment.arrivedPickupAt = now;
    if (status === 'picked_up') assignment.pickedUpAt = now;
    if (status === 'arrived_customer') assignment.arrivedCustomerAt = now;
    if (status === 'delivered') assignment.deliveredAt = now;
    if (status === 'failed') {
      assignment.failedAt = now;
      assignment.failureReason = String(reason || note).trim();
    }

    if (typeof parsedLat === 'number' && typeof parsedLng === 'number') {
      assignment.lastKnownLocation = { lat: parsedLat, lng: parsedLng, updatedAt: now.toISOString() };
    }

    assignment.trackingHistory.push({
      status,
      note: String(note || reason || `VayGo status: ${status.replace(/_/g, ' ')}`),
      lat: parsedLat,
      lng: parsedLng,
      changedBy: partner.name,
      timestamp: now.toISOString(),
    });
    await assignment.save();

    await syncCarrierOrderFromAssignment({
      assignment,
      nextAssignmentStatus: status,
      actor: partner.name,
      note: String(note || reason || `Trip updated to ${status.replace(/_/g, ' ')}`),
      lat: parsedLat,
      lng: parsedLng,
    });

    // Notify receiver via normal SMS + WhatsApp with 4-digit Drop PIN when pickup is verified
    if (status === 'picked_up' && assignment.deliveryOtp && assignment.dropLocation?.phone) {
      void triggerDeliveryOtpNotification({
        phone: assignment.dropLocation.phone,
        name: assignment.dropLocation.name || 'Receiver',
        orderNumber: assignment.orderNumber,
        otp: assignment.deliveryOtp,
        partnerName: partner.name,
        assignmentCode: assignment.assignmentCode,
      });
    }

    if (status === 'delivered' || status === 'failed') {
      const authDb = getAuthDbForCarrier();
      await authDb
        .collection('delivery_partners')
        .updateOne(
          { _id: partner._id },
          {
            ...(status === 'delivered'
              ? {
                  $inc: {
                    totalDeliveries: 1,
                    totalEarningsPaise: assignment.payoutPaise || 0,
                  },
                }
              : {}),
            $set: {
              availabilityStatus: 'online',
              lastActiveAt: now,
              ...(typeof parsedLat === 'number' && typeof parsedLng === 'number'
                ? { currentLocation: { lat: parsedLat, lng: parsedLng, updatedAt: now.toISOString() } }
                : {}),
            },
          },
        )
        .catch(() => undefined);
      void triggerThrottledDispatchSweep({ force: true });
    } else if (typeof parsedLat === 'number' && typeof parsedLng === 'number') {
      const authDb = getAuthDbForCarrier();
      await authDb
        .collection('delivery_partners')
        .updateOne(
          { _id: partner._id },
          { $set: { currentLocation: { lat: parsedLat, lng: parsedLng, updatedAt: now.toISOString() }, lastActiveAt: now } },
        )
        .catch(() => undefined);
    }

    res.json({
      success: true,
      data: sanitizeAssignmentForPartner(assignment),
      message: `Trip updated to ${status.replace(/_/g, ' ')}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateVayGoPartnerAssignmentLocation(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const partner = await resolveVayGoPartnerForRequest(req, res);
    if (!partner) return;

    const { lat, lng, formattedAddress } = req.body || {};
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      res.status(422).json({ success: false, error: { code: 'INVALID_COORDS', message: 'Valid lat and lng required.' } });
      return;
    }

    const id = String(req.params.id || '');
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { _id: new mongoose.Types.ObjectId(id), partnerId: partner.partnerId, taskType: 'carrier' }
      : { assignmentCode: id, partnerId: partner.partnerId, taskType: 'carrier' };

    const assignment = await DeliveryAssignment.findOne(query);
    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'VayGo assignment not found.' } });
      return;
    }

    const loc = { lat, lng, formattedAddress, updatedAt: new Date().toISOString() };
    assignment.lastKnownLocation = loc;
    await assignment.save();

    await CarrierOrder.updateOne(
      { _id: mongoose.Types.ObjectId.isValid(assignment.orderId) ? new mongoose.Types.ObjectId(assignment.orderId) : undefined },
      { $set: { 'deliveryDetails.lastKnownLocation': loc } },
    ).catch(() => undefined);

    const authDb = getAuthDbForCarrier();
    await authDb
      .collection('delivery_partners')
      .updateOne(
        { _id: partner._id },
        { $set: { currentLocation: loc, lastActiveAt: new Date() } },
      )
      .catch(() => undefined);

    res.json({ success: true, data: { location: loc } });
  } catch (err) {
    next(err);
  }
}
