#!/usr/bin/env node
/**
 * Seeds complete Pricing & Fare configuration into MongoDB `ornate_orders.delivery_settings`
 * for BOTH Dev (`MONGODB_URI`) and Production (`MONGODB_URI_PROD`).
 *
 * Aligns VayGo trucks with Porter India, ODOO Taxi with Ola/Uber/Bengaluru RTA,
 * Packers & Movers with Porter P&M, and E-Shopy Rider / Shipping with quick-commerce benchmarks.
 *
 * Usage:
 *   node scripts/seed-pricing-settings.mjs            # Seeds both DEV and PROD
 *   node scripts/seed-pricing-settings.mjs --dev      # Seeds DEV only
 *   node scripts/seed-pricing-settings.mjs --prod     # Seeds PROD only
 */

import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: '.env' });
dotenv.config({ path: 'services/order-service/.env' });

const ORDER_DB_NAME = process.env.ORDER_DB_NAME || 'ornate_orders';

const PRICING_SETTINGS_SEED = {
  maxAutoAssignRadiusKm: 25,
  payoutRules: {
    distanceBasis: 'drop_only',
    fallbackDistanceKm: 2,
    defaultBasePayPaise: 4000,
    defaultBaseDistanceKm: 2,
    defaultPerKmPaise: 800,
    highValueThresholdPaise: 200000,
    highValueBonusPaise: 1000,
    codHandlingBonusPaise: 0,
    minPayoutPaise: 2000,
    maxPayoutPaise: null,
    vehicleRates: {
      two_wheeler_gear: {
        vehicleType: 'two_wheeler_gear',
        label: 'Two-Wheeler (Gear)',
        enabled: true,
        basePayPaise: 4000,
        baseDistanceKm: 2,
        perKmPaise: 800,
      },
      two_wheeler_non_gear: {
        vehicleType: 'two_wheeler_non_gear',
        label: 'Two-Wheeler (Non-Gear)',
        enabled: true,
        basePayPaise: 4000,
        baseDistanceKm: 2,
        perKmPaise: 800,
      },
    },
    surge: {
      manualActive: false,
      manualLabel: 'Peak / Rain Surge',
      manualBonusType: 'flat',
      manualFlatBonusPaise: 1500,
      manualMultiplier: 1.25,
      scheduledWindows: [],
    },
    festivalOffer: {
      enabled: false,
      title: 'Festival Special Bonus',
      bonusType: 'flat',
      flatBonusPaise: 2500,
      percentageBonus: 15,
      minOrderAmountPaise: 0,
    },
  },
  ecommerceShipping: {
    freeShippingThresholdPaise: 50000,
    flatShippingFeePaise: 5000,
    codConvenienceFeePaise: 0,
  },
  carrierRates: {
    mini_3w: {
      vehicleKey: 'mini_3w',
      label: 'Mini 3W',
      subtitle: 'Mini 3-Wheeler · Small parcels, boxes & quick city drops',
      capacityKg: 90,
      dimensionsLabel: '95 × 70 × 65 cm',
      matchedPartnerVehicles: ['mini_3w'],
      enabled: true,
      baseFarePaise: 16500,
      baseDistanceKm: 2,
      perKmPaise: 2200,
      minFarePaise: 16500,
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
      baseFarePaise: 20500,
      baseDistanceKm: 2,
      perKmPaise: 2500,
      minFarePaise: 20500,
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
      baseFarePaise: 24000,
      baseDistanceKm: 2,
      perKmPaise: 3200,
      minFarePaise: 24000,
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
      baseFarePaise: 38500,
      baseDistanceKm: 3,
      perKmPaise: 3800,
      minFarePaise: 38500,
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
      baseFarePaise: 52000,
      baseDistanceKm: 3,
      perKmPaise: 4400,
      minFarePaise: 52000,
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
      baseFarePaise: 77500,
      baseDistanceKm: 3,
      perKmPaise: 5500,
      minFarePaise: 77500,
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
      baseFarePaise: 135000,
      baseDistanceKm: 5,
      perKmPaise: 6000,
      minFarePaise: 135000,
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
      baseFarePaise: 185000,
      baseDistanceKm: 5,
      perKmPaise: 6800,
      minFarePaise: 185000,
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
      baseFarePaise: 250000,
      baseDistanceKm: 5,
      perKmPaise: 7600,
      minFarePaise: 250000,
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
      baseFarePaise: 310000,
      baseDistanceKm: 5,
      perKmPaise: 8500,
      minFarePaise: 310000,
      gstPercent: 5,
      riderSharePercent: 80,
    },
  },
  tataAceHelperFares: {
    enabled: true,
    maxHelpers: 5,
    loadingOrUnloadingFarePaise: 25000,
    bothFarePaise: 40000,
    chargeMode: 'per_helper',
    riderSharePercent: 100,
  },
  vaygoOutstation: {
    perKmMultiplier: 1.25,
    minOutstationKm: 30,
    driverBataPaise: 30000,
    returnChargePercent: 0,
  },
  packersMovers: {
    enabled: true,
    withinCityBaseFarePaise: 149900,
    withinCityPerKmPaise: 4500,
    betweenCityBaseFarePaise: 399900,
    betweenCityPerKmPaise: 6500,
    packingMaterialFeePaise: 99900,
    floorChargePerFloorPaise: 25000,
    gstPercent: 18,
    riderSharePercent: 80,
  },
  taxiRates: {
    bike_taxi: {
      vehicleType: 'bike_taxi',
      label: 'Bike Taxi',
      subtitle: 'Solo quick city ride',
      seats: 1,
      enabled: true,
      baseFarePaise: 2000,
      baseDistanceKm: 1.5,
      perKmPaise: 1000,
      minFarePaise: 2000,
      gstPercent: 5,
      driverSharePercent: 82,
    },
    auto: {
      vehicleType: 'auto',
      label: 'Auto',
      subtitle: '3-seater everyday auto',
      seats: 3,
      enabled: true,
      baseFarePaise: 3600,
      baseDistanceKm: 2,
      perKmPaise: 1800,
      minFarePaise: 3600,
      gstPercent: 5,
      driverSharePercent: 85,
    },
    hatchback: {
      vehicleType: 'hatchback',
      label: 'Mini (Hatchback)',
      subtitle: 'Compact AC cab',
      seats: 4,
      enabled: true,
      baseFarePaise: 8900,
      baseDistanceKm: 3,
      perKmPaise: 2200,
      minFarePaise: 8900,
      gstPercent: 5,
      driverSharePercent: 80,
    },
    sedan: {
      vehicleType: 'sedan',
      label: 'Prime Sedan',
      subtitle: 'Spacious comfort sedan',
      seats: 4,
      enabled: true,
      baseFarePaise: 10900,
      baseDistanceKm: 3,
      perKmPaise: 2600,
      minFarePaise: 10900,
      gstPercent: 5,
      driverSharePercent: 80,
    },
    suv: {
      vehicleType: 'suv',
      label: 'Prime SUV',
      subtitle: '6–7 seater family & luggage',
      seats: 6,
      enabled: true,
      baseFarePaise: 12900,
      baseDistanceKm: 3,
      perKmPaise: 3000,
      minFarePaise: 12900,
      gstPercent: 5,
      driverSharePercent: 80,
    },
    luxury: {
      vehicleType: 'luxury',
      label: 'Executive Luxury',
      subtitle: 'Premium chauffeur saloon',
      seats: 4,
      enabled: true,
      baseFarePaise: 24900,
      baseDistanceKm: 3,
      perKmPaise: 4200,
      minFarePaise: 24900,
      gstPercent: 5,
      driverSharePercent: 78,
    },
  },
};

async function seedTarget(label, uri) {
  if (!uri) {
    console.warn(`[${label}] Missing MongoDB URI — skipped.`);
    return;
  }
  const conn = await mongoose
    .createConnection(uri, {
      dbName: ORDER_DB_NAME,
      serverSelectionTimeoutMS: 12000,
    })
    .asPromise();
  try {
    const col = conn.db.collection('delivery_settings');
    const existing = await col.findOne({ key: 'global' });
    const now = new Date();

    const nextDoc = {
      ...PRICING_SETTINGS_SEED,
      autoAssignEnabled:
        typeof existing?.autoAssignEnabled === 'boolean' ? existing.autoAssignEnabled : true,
      maxAutoAssignRadiusKm:
        typeof existing?.maxAutoAssignRadiusKm === 'number'
          ? existing.maxAutoAssignRadiusKm
          : PRICING_SETTINGS_SEED.maxAutoAssignRadiusKm,
      updatedBy: 'seed-pricing-settings',
      updatedAt: now,
    };

    await col.updateOne(
      { key: 'global' },
      {
        $set: nextDoc,
        $setOnInsert: { key: 'global', createdAt: now },
      },
      { upsert: true },
    );

    const verified = await col.findOne({ key: 'global' });
    console.log(`[${label}] Seeded ornate_orders.delivery_settings successfully:`, {
      mini3wBase: verified?.carrierRates?.mini_3w?.baseFarePaise,
      tataAceBase: verified?.carrierRates?.tata_ace?.baseFarePaise,
      autoTaxiBase: verified?.taxiRates?.auto?.baseFarePaise,
      sedanTaxiBase: verified?.taxiRates?.sedan?.baseFarePaise,
      riderBase: verified?.payoutRules?.defaultBasePayPaise,
      shippingFee: verified?.ecommerceShipping?.flatShippingFeePaise,
      packersWithinCity: verified?.packersMovers?.withinCityBaseFarePaise,
      outstationMinKm: verified?.vaygoOutstation?.minOutstationKm,
      outstationBata: verified?.vaygoOutstation?.driverBataPaise,
    });
  } finally {
    await conn.close();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const runDev = args.size === 0 || args.has('--dev');
  const runProd = args.size === 0 || args.has('--prod');

  if (runDev) await seedTarget('DEV', process.env.MONGODB_URI);
  if (runProd) await seedTarget('PROD', process.env.MONGODB_URI_PROD);
}

main().catch((err) => {
  console.error('Failed seeding pricing settings:', err);
  process.exit(1);
});
