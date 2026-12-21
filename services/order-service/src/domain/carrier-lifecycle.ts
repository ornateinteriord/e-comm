import type {
  CarrierHelperBooking,
  CarrierOrderStatus,
  CarrierPackageCategory,
  CarrierVehicleOptionKey,
  CarrierVehicleRateConfig,
  DeliveryAssignmentStatus,
  DeliveryVehicleType,
  EcommerceShippingConfig,
  HelperServiceType,
  PackersMoversFareConfig,
  TataAceHelperFareConfig,
  VayGoOutstationFareConfig,
} from '@ornate/types';

export const CARRIER_VEHICLE_KEYS: readonly CarrierVehicleOptionKey[] = [
  'mini_3w',
  'auto',
  'tata_ace',
  'pickup_8ft',
  'pickup_9ft',
  'tata_407',
  'truck_14ft',
  'truck_17ft',
  'truck_19ft',
  'truck_22ft',
] as const;

export const TRUCK_SUB_TYPES = [
  'pickup_8ft',
  'pickup_9ft',
  'tata_407',
  'truck_14ft',
  'truck_17ft',
  'truck_19ft',
  'truck_22ft',
] as const;

/**
 * Determines trip scope strictly by comparing normalized pickup city and drop city.
 */
export function resolveTripScopeFromCities(
  pickupCity?: string | null,
  dropCity?: string | null,
): 'within_city' | 'outstation' {
  const p = String(pickupCity || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const d = String(dropCity || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (p && d && p !== d) return 'outstation';
  return 'within_city';
}

export const CARRIER_PACKAGE_CATEGORIES: readonly CarrierPackageCategory[] = [
  'gift',
  'documents',
  'electronics',
  'apparel',
  'groceries',
  'household',
  'other',
] as const;

export const CARRIER_ORDER_STATUSES: readonly CarrierOrderStatus[] = [
  'payment_pending',
  'searching_rider',
  'rider_assigned',
  'rider_accepted',
  'arrived_pickup',
  'picked_up',
  'in_transit',
  'arrived_drop',
  'delivered',
  'failed',
  'cancelled',
] as const;

export const ACTIVE_CARRIER_STATUSES: readonly CarrierOrderStatus[] = [
  'searching_rider',
  'rider_assigned',
  'rider_accepted',
  'arrived_pickup',
  'picked_up',
  'in_transit',
  'arrived_drop',
] as const;

export const TERMINAL_CARRIER_STATUSES: readonly CarrierOrderStatus[] = [
  'delivered',
  'failed',
  'cancelled',
] as const;

const CARRIER_TRANSITIONS: Record<CarrierOrderStatus, readonly CarrierOrderStatus[]> = {
  payment_pending: ['searching_rider', 'cancelled', 'failed'],
  searching_rider: ['rider_assigned', 'cancelled', 'failed'],
  rider_assigned: ['rider_accepted', 'searching_rider', 'cancelled', 'failed'],
  rider_accepted: ['arrived_pickup', 'picked_up', 'searching_rider', 'cancelled', 'failed'],
  arrived_pickup: ['picked_up', 'cancelled', 'failed'],
  picked_up: ['in_transit', 'arrived_drop', 'failed', 'cancelled'],
  in_transit: ['arrived_drop', 'delivered', 'failed', 'cancelled'],
  arrived_drop: ['delivered', 'failed'],
  delivered: [],
  failed: [],
  cancelled: [],
};

export function canTransitionCarrier(
  from: CarrierOrderStatus,
  to: CarrierOrderStatus,
): boolean {
  if (from === to) return true;
  return CARRIER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isCarrierOrderStatus(value: unknown): value is CarrierOrderStatus {
  return (
    typeof value === 'string' &&
    (CARRIER_ORDER_STATUSES as readonly string[]).includes(value)
  );
}

export function isCarrierVehicleKey(value: unknown): value is CarrierVehicleOptionKey {
  return (
    typeof value === 'string' &&
    (CARRIER_VEHICLE_KEYS as readonly string[]).includes(value)
  );
}

export function mapAssignmentStatusToCarrierStatus(
  status: DeliveryAssignmentStatus,
): CarrierOrderStatus {
  switch (status) {
    case 'assigned':
      return 'rider_assigned';
    case 'accepted':
      return 'rider_accepted';
    case 'arrived_pickup':
      return 'arrived_pickup';
    case 'picked_up':
      return 'picked_up';
    case 'in_transit':
      return 'in_transit';
    case 'arrived_customer':
      return 'arrived_drop';
    case 'delivered':
      return 'delivered';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'searching_rider';
    default:
      return 'rider_assigned';
  }
}

export const DEFAULT_CARRIER_VEHICLE_RATES: Record<
  CarrierVehicleOptionKey,
  CarrierVehicleRateConfig
> = {
  mini_3w: {
    vehicleKey: 'mini_3w',
    label: 'Mini 3W',
    subtitle: 'Mini 3-Wheeler · Small parcels, boxes & quick city drops',
    capacityKg: 90,
    dimensionsLabel: '95 × 70 × 65 cm',
    matchedPartnerVehicles: ['mini_3w'],
    enabled: true,
    baseFarePaise: 9900,
    baseDistanceKm: 2,
    perKmPaise: 1600,
    minFarePaise: 9900,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  auto: {
    vehicleKey: 'auto',
    label: '3 Wheeler',
    subtitle: '3-Wheeler Cargo · Appliances, cartons & medium loads',
    capacityKg: 500,
    dimensionsLabel: '165 × 125 × 115 cm',
    matchedPartnerVehicles: ['auto', 'three_wheeler'],
    enabled: true,
    baseFarePaise: 14900,
    baseDistanceKm: 2,
    perKmPaise: 2200,
    minFarePaise: 14900,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  tata_ace: {
    vehicleKey: 'tata_ace',
    label: 'Tata Ace',
    subtitle: 'Mini Truck · Furniture, shop goods & helper option (up to 5)',
    capacityKg: 750,
    dimensionsLabel: '215 × 140 × 150 cm',
    matchedPartnerVehicles: ['tata_ace', 'mini_truck'],
    enabled: true,
    baseFarePaise: 29700,
    baseDistanceKm: 2,
    perKmPaise: 3200,
    minFarePaise: 29700,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  pickup_8ft: {
    vehicleKey: 'pickup_8ft',
    label: 'Pickup 8ft',
    subtitle: 'Truck · 8ft cargo bed for heavy commercial loads',
    capacityKg: 1200,
    dimensionsLabel: '245 × 150 × 150 cm',
    matchedPartnerVehicles: ['pickup_8ft'],
    enabled: true,
    baseFarePaise: 43100,
    baseDistanceKm: 3,
    perKmPaise: 3800,
    minFarePaise: 43100,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  pickup_9ft: {
    vehicleKey: 'pickup_9ft',
    label: 'Pickup 9ft',
    subtitle: 'Truck · 9ft cargo bed for bulk goods & machinery',
    capacityKg: 1700,
    dimensionsLabel: '275 × 165 × 165 cm',
    matchedPartnerVehicles: ['pickup_9ft'],
    enabled: true,
    baseFarePaise: 58600,
    baseDistanceKm: 3,
    perKmPaise: 4400,
    minFarePaise: 58600,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  tata_407: {
    vehicleKey: 'tata_407',
    label: 'Tata 407',
    subtitle: 'Truck · Medium commercial truck for large shifts',
    capacityKg: 2500,
    dimensionsLabel: '305 × 180 × 180 cm',
    matchedPartnerVehicles: ['tata_407'],
    enabled: true,
    baseFarePaise: 77800,
    baseDistanceKm: 3,
    perKmPaise: 5200,
    minFarePaise: 77800,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  truck_14ft: {
    vehicleKey: 'truck_14ft',
    label: '14ft Truck',
    subtitle: 'Heavy Truck · Intercity freight & factory pallets',
    capacityKg: 3500,
    dimensionsLabel: '425 × 195 × 195 cm',
    matchedPartnerVehicles: ['truck_14ft'],
    enabled: true,
    baseFarePaise: 174300,
    baseDistanceKm: 5,
    perKmPaise: 6500,
    minFarePaise: 174300,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  truck_17ft: {
    vehicleKey: 'truck_17ft',
    label: '17ft Truck',
    subtitle: 'Heavy Truck · Warehouse & multi-city cargo',
    capacityKg: 4500,
    dimensionsLabel: '520 × 210 × 210 cm',
    matchedPartnerVehicles: ['truck_17ft'],
    enabled: true,
    baseFarePaise: 227500,
    baseDistanceKm: 5,
    perKmPaise: 7500,
    minFarePaise: 227500,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  truck_19ft: {
    vehicleKey: 'truck_19ft',
    label: '19ft Truck',
    subtitle: 'Heavy Truck · Large industrial consignments',
    capacityKg: 6000,
    dimensionsLabel: '580 × 215 × 215 cm',
    matchedPartnerVehicles: ['truck_19ft'],
    enabled: true,
    baseFarePaise: 307500,
    baseDistanceKm: 5,
    perKmPaise: 8500,
    minFarePaise: 307500,
    gstPercent: 5,
    riderSharePercent: 80,
  },
  truck_22ft: {
    vehicleKey: 'truck_22ft',
    label: '22ft Truck',
    subtitle: 'Heavy Truck · Full-load container & bulk freight',
    capacityKg: 7000,
    dimensionsLabel: '670 × 225 × 225 cm',
    matchedPartnerVehicles: ['truck_22ft'],
    enabled: true,
    baseFarePaise: 357500,
    baseDistanceKm: 5,
    perKmPaise: 9500,
    minFarePaise: 357500,
    gstPercent: 5,
    riderSharePercent: 80,
  },
};

export const DEFAULT_TATA_ACE_HELPER_FARES: TataAceHelperFareConfig = {
  enabled: true,
  maxHelpers: 5,
  loadingOrUnloadingFarePaise: 25000, // ₹250
  bothFarePaise: 40000, // ₹400
  chargeMode: 'per_helper',
  riderSharePercent: 100,
};

export const DEFAULT_VAYGO_OUTSTATION_FARES: VayGoOutstationFareConfig = {
  perKmMultiplier: 1.25,
  minOutstationKm: 0,
  driverBataPaise: 0,
  returnChargePercent: 0,
};

export const DEFAULT_PACKERS_MOVERS_FARES: PackersMoversFareConfig = {
  enabled: true,
  withinCityBaseFarePaise: 149900, // ₹1499
  withinCityPerKmPaise: 4500, // ₹45/km
  betweenCityBaseFarePaise: 399900, // ₹3999
  betweenCityPerKmPaise: 6500, // ₹65/km
  packingMaterialFeePaise: 99900, // ₹999
  floorChargePerFloorPaise: 25000, // ₹250/floor
  gstPercent: 18,
  riderSharePercent: 80,
};

export const DEFAULT_ECOMMERCE_SHIPPING: EcommerceShippingConfig = {
  freeShippingThresholdPaise: 50000, // ₹500
  flatShippingFeePaise: 5000, // ₹50
  codConvenienceFeePaise: 0,
};

export function mergeTataAceHelperFares(
  raw?: Partial<TataAceHelperFareConfig> | null,
): TataAceHelperFareConfig {
  const b = DEFAULT_TATA_ACE_HELPER_FARES;
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : b.enabled,
    maxHelpers:
      typeof raw?.maxHelpers === 'number' && Number.isFinite(raw.maxHelpers)
        ? Math.max(1, Math.min(5, Math.round(raw.maxHelpers)))
        : b.maxHelpers,
    loadingOrUnloadingFarePaise:
      typeof raw?.loadingOrUnloadingFarePaise === 'number' && raw.loadingOrUnloadingFarePaise >= 0
        ? Math.round(raw.loadingOrUnloadingFarePaise)
        : b.loadingOrUnloadingFarePaise,
    bothFarePaise:
      typeof raw?.bothFarePaise === 'number' && raw.bothFarePaise >= 0
        ? Math.round(raw.bothFarePaise)
        : b.bothFarePaise,
    chargeMode: raw?.chargeMode === 'flat' ? 'flat' : 'per_helper',
    riderSharePercent:
      typeof raw?.riderSharePercent === 'number' && raw.riderSharePercent >= 0 && raw.riderSharePercent <= 100
        ? Number(raw.riderSharePercent)
        : b.riderSharePercent,
  };
}

export function mergeVayGoOutstationFares(
  raw?: Partial<VayGoOutstationFareConfig> | null,
): VayGoOutstationFareConfig {
  const b = DEFAULT_VAYGO_OUTSTATION_FARES;
  return {
    perKmMultiplier:
      typeof raw?.perKmMultiplier === 'number' && raw.perKmMultiplier >= 1
        ? Number(raw.perKmMultiplier.toFixed(2))
        : b.perKmMultiplier,
    minOutstationKm:
      typeof raw?.minOutstationKm === 'number' && raw.minOutstationKm >= 0
        ? Math.round(raw.minOutstationKm)
        : b.minOutstationKm,
    driverBataPaise:
      typeof raw?.driverBataPaise === 'number' && raw.driverBataPaise >= 0
        ? Math.round(raw.driverBataPaise)
        : b.driverBataPaise,
    returnChargePercent:
      typeof raw?.returnChargePercent === 'number' && raw.returnChargePercent >= 0 && raw.returnChargePercent <= 100
        ? Number(raw.returnChargePercent)
        : b.returnChargePercent,
  };
}

export function mergePackersMoversFares(
  raw?: Partial<PackersMoversFareConfig> | null,
): PackersMoversFareConfig {
  const b = DEFAULT_PACKERS_MOVERS_FARES;
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : b.enabled,
    withinCityBaseFarePaise:
      typeof raw?.withinCityBaseFarePaise === 'number' && raw.withinCityBaseFarePaise >= 0
        ? Math.round(raw.withinCityBaseFarePaise)
        : b.withinCityBaseFarePaise,
    withinCityPerKmPaise:
      typeof raw?.withinCityPerKmPaise === 'number' && raw.withinCityPerKmPaise >= 0
        ? Math.round(raw.withinCityPerKmPaise)
        : b.withinCityPerKmPaise,
    betweenCityBaseFarePaise:
      typeof raw?.betweenCityBaseFarePaise === 'number' && raw.betweenCityBaseFarePaise >= 0
        ? Math.round(raw.betweenCityBaseFarePaise)
        : b.betweenCityBaseFarePaise,
    betweenCityPerKmPaise:
      typeof raw?.betweenCityPerKmPaise === 'number' && raw.betweenCityPerKmPaise >= 0
        ? Math.round(raw.betweenCityPerKmPaise)
        : b.betweenCityPerKmPaise,
    packingMaterialFeePaise:
      typeof raw?.packingMaterialFeePaise === 'number' && raw.packingMaterialFeePaise >= 0
        ? Math.round(raw.packingMaterialFeePaise)
        : b.packingMaterialFeePaise,
    floorChargePerFloorPaise:
      typeof raw?.floorChargePerFloorPaise === 'number' && raw.floorChargePerFloorPaise >= 0
        ? Math.round(raw.floorChargePerFloorPaise)
        : b.floorChargePerFloorPaise,
    gstPercent:
      typeof raw?.gstPercent === 'number' && raw.gstPercent >= 0 ? Number(raw.gstPercent) : b.gstPercent,
    riderSharePercent:
      typeof raw?.riderSharePercent === 'number' && raw.riderSharePercent > 0 && raw.riderSharePercent <= 100
        ? Number(raw.riderSharePercent)
        : b.riderSharePercent,
  };
}

export function mergeEcommerceShipping(
  raw?: Partial<EcommerceShippingConfig> | null,
): EcommerceShippingConfig {
  const b = DEFAULT_ECOMMERCE_SHIPPING;
  return {
    freeShippingThresholdPaise:
      typeof raw?.freeShippingThresholdPaise === 'number' && raw.freeShippingThresholdPaise >= 0
        ? Math.round(raw.freeShippingThresholdPaise)
        : b.freeShippingThresholdPaise,
    flatShippingFeePaise:
      typeof raw?.flatShippingFeePaise === 'number' && raw.flatShippingFeePaise >= 0
        ? Math.round(raw.flatShippingFeePaise)
        : b.flatShippingFeePaise,
    codConvenienceFeePaise:
      typeof raw?.codConvenienceFeePaise === 'number' && raw.codConvenienceFeePaise >= 0
        ? Math.round(raw.codConvenienceFeePaise)
        : b.codConvenienceFeePaise,
  };
}

export function mergeCarrierRates(
  raw?: Partial<Record<CarrierVehicleOptionKey, Partial<CarrierVehicleRateConfig>>> | null,
): Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig> {
  const result = {} as Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig>;
  for (const key of CARRIER_VEHICLE_KEYS) {
    const base = DEFAULT_CARRIER_VEHICLE_RATES[key];
    const override = raw?.[key];
    result[key] = {
      ...base,
      ...(override || {}),
      vehicleKey: key,
      matchedPartnerVehicles:
        Array.isArray(override?.matchedPartnerVehicles) &&
        override.matchedPartnerVehicles.length > 0
          ? (override.matchedPartnerVehicles as DeliveryVehicleType[])
          : base.matchedPartnerVehicles,
      baseFarePaise:
        typeof override?.baseFarePaise === 'number' && override.baseFarePaise >= 0
          ? Math.round(override.baseFarePaise)
          : base.baseFarePaise,
      baseDistanceKm:
        typeof override?.baseDistanceKm === 'number' && override.baseDistanceKm >= 0
          ? Number(override.baseDistanceKm)
          : base.baseDistanceKm,
      perKmPaise:
        typeof override?.perKmPaise === 'number' && override.perKmPaise >= 0
          ? Math.round(override.perKmPaise)
          : base.perKmPaise,
      minFarePaise:
        typeof override?.minFarePaise === 'number' && override.minFarePaise >= 0
          ? Math.round(override.minFarePaise)
          : base.minFarePaise,
      gstPercent:
        typeof override?.gstPercent === 'number' && override.gstPercent >= 0
          ? Number(override.gstPercent)
          : base.gstPercent,
      riderSharePercent:
        typeof override?.riderSharePercent === 'number' &&
        override.riderSharePercent > 0 &&
        override.riderSharePercent <= 100
          ? Number(override.riderSharePercent)
          : base.riderSharePercent,
    };
  }
  return result;
}

export function calculateTataAceHelperFarePaise(params: {
  helperConfig: TataAceHelperFareConfig;
  withHelper: boolean;
  helperCount: number;
  serviceType?: HelperServiceType;
}): number {
  if (!params.withHelper || !params.helperConfig.enabled) return 0;
  const count = Math.max(1, Math.min(Math.min(5, params.helperConfig.maxHelpers), Math.round(params.helperCount || 1)));
  const unitFare =
    params.serviceType === 'both'
      ? params.helperConfig.bothFarePaise
      : params.helperConfig.loadingOrUnloadingFarePaise;
  return params.helperConfig.chargeMode === 'flat' ? unitFare : unitFare * count;
}

export function calculateCarrierFare(params: {
  rate: CarrierVehicleRateConfig;
  distanceKm: number;
  tripScope?: 'within_city' | 'outstation';
  outstationConfig?: VayGoOutstationFareConfig;
  helperConfig?: TataAceHelperFareConfig;
  helperBooking?: Pick<CarrierHelperBooking, 'withHelper' | 'helperCount' | 'serviceType'>;
}): {
  baseFarePaise: number;
  distanceFarePaise: number;
  outstationChargePaise: number;
  helperFarePaise: number;
  gstPaise: number;
  totalFarePaise: number;
  riderPayoutPaise: number;
} {
  const { rate } = params;
  const isOutstation = params.tripScope === 'outstation';
  const outstationCfg = params.outstationConfig
    ? mergeVayGoOutstationFares(params.outstationConfig)
    : DEFAULT_VAYGO_OUTSTATION_FARES;

  const rawDistance = Math.max(0.5, Number(params.distanceKm || 1));
  const safeDistance = isOutstation
    ? Math.max(rawDistance, outstationCfg.minOutstationKm || 0)
    : rawDistance;
  const extraKm = Math.max(0, safeDistance - rate.baseDistanceKm);
  const perKmEffective = isOutstation
    ? Math.round(rate.perKmPaise * outstationCfg.perKmMultiplier)
    : rate.perKmPaise;
  const rawDistanceFarePaise = Math.round(extraKm * perKmEffective);

  const corePreTax = Math.max(rate.minFarePaise, rate.baseFarePaise + rawDistanceFarePaise);
  const baseFarePaise = Math.min(corePreTax, rate.baseFarePaise);
  const distanceFarePaise = Math.max(0, corePreTax - baseFarePaise);

  let outstationChargePaise = 0;
  if (isOutstation) {
    const returnLeg =
      outstationCfg.returnChargePercent > 0
        ? Math.round((corePreTax * outstationCfg.returnChargePercent) / 100)
        : 0;
    outstationChargePaise = returnLeg + (outstationCfg.driverBataPaise || 0);
  }

  let helperFarePaise = 0;
  const helperCfg = params.helperConfig
    ? mergeTataAceHelperFares(params.helperConfig)
    : DEFAULT_TATA_ACE_HELPER_FARES;
  if (
    rate.vehicleKey === 'tata_ace' &&
    params.helperBooking?.withHelper &&
    helperCfg.enabled
  ) {
    helperFarePaise = calculateTataAceHelperFarePaise({
      helperConfig: helperCfg,
      withHelper: true,
      helperCount: params.helperBooking.helperCount,
      serviceType: params.helperBooking.serviceType,
    });
  }

  const tripSubtotal = corePreTax + outstationChargePaise;
  const preTaxSubtotal = tripSubtotal + helperFarePaise;
  const gstPaise = Math.round((preTaxSubtotal * rate.gstPercent) / 100);
  const totalFarePaise = preTaxSubtotal + gstPaise;

  const tripRiderPayout = Math.round((tripSubtotal * rate.riderSharePercent) / 100);
  const helperRiderPayout = Math.round((helperFarePaise * helperCfg.riderSharePercent) / 100);
  const riderPayoutPaise = Math.max(1500, tripRiderPayout + helperRiderPayout);

  return {
    baseFarePaise,
    distanceFarePaise,
    outstationChargePaise,
    helperFarePaise,
    gstPaise,
    totalFarePaise,
    riderPayoutPaise,
  };
}

export function calculatePackersMoversFare(params: {
  config: PackersMoversFareConfig;
  distanceKm: number;
  tripScope: 'within_city' | 'outstation';
  loadSize?: '1bhk' | '2bhk' | '3bhk' | 'office' | 'few_items';
  floorsWithoutLift?: number;
  packingMaterial?: boolean;
}): {
  baseFarePaise: number;
  distanceFarePaise: number;
  outstationChargePaise: number;
  helperFarePaise: number;
  gstPaise: number;
  totalFarePaise: number;
  riderPayoutPaise: number;
} {
  const cfg = mergePackersMoversFares(params.config);
  const safeKm = Math.max(1, Number(params.distanceKm || 1));
  const sizeMultiplierMap: Record<string, number> = {
    few_items: 0.7,
    '1bhk': 1,
    '2bhk': 1.45,
    '3bhk': 1.9,
    office: 1.75,
  };
  const multiplier = sizeMultiplierMap[params.loadSize || '1bhk'] ?? 1;
  const isOutstation = params.tripScope === 'outstation';
  const rawBase = isOutstation ? cfg.betweenCityBaseFarePaise : cfg.withinCityBaseFarePaise;
  const rawPerKm = isOutstation ? cfg.betweenCityPerKmPaise : cfg.withinCityPerKmPaise;

  const baseFarePaise = Math.round(rawBase * multiplier);
  const distanceFarePaise = Math.round(safeKm * rawPerKm * multiplier);
  const floors = Math.max(0, Math.min(20, Math.round(Number(params.floorsWithoutLift || 0))));
  const floorFee = floors * cfg.floorChargePerFloorPaise;
  const packingFee = params.packingMaterial ? cfg.packingMaterialFeePaise : 0;
  const helperFarePaise = floorFee + packingFee;
  const preTaxSubtotal = baseFarePaise + distanceFarePaise + helperFarePaise;
  const gstPaise = Math.round((preTaxSubtotal * cfg.gstPercent) / 100);
  const totalFarePaise = preTaxSubtotal + gstPaise;
  const riderPayoutPaise = Math.max(25000, Math.round((preTaxSubtotal * cfg.riderSharePercent) / 100));

  return {
    baseFarePaise,
    distanceFarePaise,
    outstationChargePaise: 0,
    helperFarePaise,
    gstPaise,
    totalFarePaise,
    riderPayoutPaise,
  };
}

export function normalizeIndianPhoneDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export async function verifyFirebasePhoneIdToken(
  idToken: string,
  expectedPhone?: string | null,
): Promise<{
  ok: boolean;
  uid?: string;
  phoneNumber?: string;
  code?: string;
  message?: string;
}> {
  const cleanToken = String(idToken || '').trim();
  if (!cleanToken) {
    return {
      ok: false,
      code: 'FIREBASE_TOKEN_REQUIRED',
      message: 'Receiver Firebase OTP verification token is required.',
    };
  }

  const apiKey = (
    process.env.FIREBASE_WEB_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    ''
  ).trim();
  if (!apiKey) {
    return {
      ok: false,
      code: 'FIREBASE_NOT_CONFIGURED',
      message: 'Firebase Web API key is not configured on order-service.',
    };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: cleanToken }),
      },
    );

    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      const msg =
        (errBody as { error?: { message?: string } })?.error?.message ||
        'Invalid or expired Firebase OTP verification token.';
      return { ok: false, code: 'INVALID_FIREBASE_OTP_TOKEN', message: msg };
    }

    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; phoneNumber?: string }>;
    };
    const user = data?.users?.[0];
    if (!user?.phoneNumber) {
      return {
        ok: false,
        code: 'FIREBASE_PHONE_MISSING',
        message: 'Verified Firebase session does not contain a phone number.',
      };
    }

    const verifiedDigits = normalizeIndianPhoneDigits(user.phoneNumber);
    const expectedDigits = normalizeIndianPhoneDigits(expectedPhone);
    if (expectedDigits && verifiedDigits !== expectedDigits) {
      return {
        ok: false,
        code: 'RECEIVER_PHONE_MISMATCH',
        message: 'OTP was verified for a different phone number than the receiver phone.',
      };
    }

    return {
      ok: true,
      uid: user.localId,
      phoneNumber: user.phoneNumber,
    };
  } catch (err) {
    return {
      ok: false,
      code: 'FIREBASE_VERIFY_ERROR',
      message: err instanceof Error ? err.message : 'Could not verify Firebase OTP token.',
    };
  }
}
