import mongoose, { Schema, Document } from 'mongoose';

export type MobilityBrand = 'odotaxi' | 'vaygo';

export interface IMobilityLocation extends Document {
  brand: MobilityBrand;
  locationId: string;
  city?: string;
  name: string;
  area: string;
  address: string;
  category: string;
  mapX: number;
  mapY: number;
}

const mobilityLocationSchema = new Schema<IMobilityLocation>(
  {
    brand: { type: String, enum: ['odotaxi', 'vaygo'], required: true, index: true },
    locationId: { type: String, required: true, index: true },
    city: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    mapX: { type: Number, required: true },
    mapY: { type: Number, required: true },
  },
  {
    timestamps: true,
    collection: 'mobility_locations',
    toJSON: {
      virtuals: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret.locationId;
        delete ret._id;
        delete ret.__v;
        delete ret.locationId;
        delete ret.brand;
        delete ret.createdAt;
        delete ret.updatedAt;
        return ret;
      },
    },
  },
);

mobilityLocationSchema.index({ brand: 1, locationId: 1 }, { unique: true });

export const MobilityLocation =
  (mongoose.models.MobilityLocation as mongoose.Model<IMobilityLocation>) ||
  mongoose.model<IMobilityLocation>('MobilityLocation', mobilityLocationSchema, 'mobility_locations');

export interface IMobilityVehicle extends Document {
  brand: MobilityBrand;
  vehicleId: string;
  name: string;
  tagline: string;
  capacity?: number;
  payloadLabel?: string;
  dimensions?: string;
  baseFare: number;
  perKmRate: number;
  perMinRate?: number;
  etaMins: number;
  helperFee?: number;
  features?: string[];
  accentTag?: string;
  sortOrder: number;
}

const mobilityVehicleSchema = new Schema<IMobilityVehicle>(
  {
    brand: { type: String, enum: ['odotaxi', 'vaygo'], required: true, index: true },
    vehicleId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, required: true, trim: true },
    capacity: { type: Number },
    payloadLabel: { type: String },
    dimensions: { type: String },
    baseFare: { type: Number, required: true },
    perKmRate: { type: Number, required: true },
    perMinRate: { type: Number },
    etaMins: { type: Number, required: true },
    helperFee: { type: Number },
    features: { type: [String], default: undefined },
    accentTag: { type: String },
    sortOrder: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    collection: 'mobility_vehicles',
    toJSON: {
      virtuals: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret.vehicleId;
        delete ret._id;
        delete ret.__v;
        delete ret.vehicleId;
        delete ret.brand;
        delete ret.sortOrder;
        delete ret.createdAt;
        delete ret.updatedAt;
        return ret;
      },
    },
  },
);

mobilityVehicleSchema.index({ brand: 1, vehicleId: 1 }, { unique: true });

export const MobilityVehicle =
  (mongoose.models.MobilityVehicle as mongoose.Model<IMobilityVehicle>) ||
  mongoose.model<IMobilityVehicle>('MobilityVehicle', mobilityVehicleSchema, 'mobility_vehicles');

export const DEFAULT_ODOTAXI_LOCATIONS = [
  { id: 'loc-indiranagar', name: 'Indiranagar 100ft Rd', area: 'East Metro Hub', address: '100 Feet Road, Indiranagar, Bengaluru', category: 'hub', mapX: 690, mapY: 250 },
  { id: 'loc-koramangala', name: 'Koramangala 4th Block', area: 'South Tech District', address: '80 Feet Road, Koramangala 4th Block, Bengaluru', category: 'business', mapX: 610, mapY: 430 },
  { id: 'loc-mgroad', name: 'MG Road Boulevard', area: 'Central Business District', address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru', category: 'transit', mapX: 470, mapY: 265 },
  { id: 'loc-airport', name: 'Kempegowda Intl Airport', area: 'North Terminal', address: 'Terminal 1 & 2, Devanahalli, Bengaluru', category: 'airport', mapX: 760, mapY: 82 },
  { id: 'loc-whitefield', name: 'Whitefield ITPL', area: 'East Tech Corridor', address: 'ITPL Main Road, Whitefield, Bengaluru', category: 'business', mapX: 880, mapY: 290 },
  { id: 'loc-jayanagar', name: 'Jayanagar 4th Block', area: 'South Heritage Square', address: '11th Main Road, Jayanagar, Bengaluru', category: 'residential', mapX: 390, mapY: 465 },
  { id: 'loc-majestic', name: 'Majestic Central Station', area: 'West Transit Hub', address: 'Krantiveera Sangolli Rayanna Station, Bengaluru', category: 'transit', mapX: 250, mapY: 250 },
  { id: 'loc-electronic-city', name: 'Electronic City Phase 1', area: 'South Express Tech Park', address: 'Hosur Road, Electronic City, Bengaluru', category: 'business', mapX: 730, mapY: 545 },
  { id: 'loc-hebbal', name: 'Hebbal Flyover Junction', area: 'North Ring Road', address: 'Bellary Road, Hebbal, Bengaluru', category: 'transit', mapX: 455, mapY: 115 },
  { id: 'loc-malleshwaram', name: 'Malleshwaram 8th Cross', area: 'North-West Market', address: 'Sampige Road, Malleshwaram, Bengaluru', category: 'residential', mapX: 215, mapY: 145 },
];

export const DEFAULT_ODOTAXI_VEHICLES = [
  { id: 'bike', name: 'Odo Moto', tagline: 'Zip through traffic solo', capacity: 1, baseFare: 25, perKmRate: 7, perMinRate: 1, etaMins: 2, features: ['Helmet included', 'Fastest in traffic'], accentTag: 'Quickest', sortOrder: 1 },
  { id: 'auto', name: 'Odo Auto', tagline: 'Everyday open-air city rides', capacity: 3, baseFare: 35, perKmRate: 11, perMinRate: 1.2, etaMins: 3, features: ['Zero surge cap', 'Doorstep pickup'], sortOrder: 2 },
  { id: 'mini', name: 'Odo Mini', tagline: 'Compact AC hatchbacks', capacity: 4, baseFare: 55, perKmRate: 14, perMinRate: 1.5, etaMins: 4, features: ['Air conditioned', '2 cabin bags'], accentTag: 'Best Value', sortOrder: 3 },
  { id: 'sedan', name: 'Odo Prime Sedan', tagline: 'Extra legroom & top-rated drivers', capacity: 4, baseFare: 75, perKmRate: 17, perMinRate: 2, etaMins: 5, features: ['Free Wi-Fi (demo)', 'Spacious boot', 'Top drivers'], sortOrder: 4 },
  { id: 'suv', name: 'Odo Prime SUV', tagline: '6-seater comfort for groups & luggage', capacity: 6, baseFare: 115, perKmRate: 23, perMinRate: 2.5, etaMins: 7, features: ['6 passengers', '4 large suitcases', 'Dual-zone AC'], sortOrder: 5 },
];

export const DEFAULT_VAYGO_LOCATIONS = [
  { id: 'vloc-peenya', city: 'Bengaluru', name: 'Peenya Industrial Hub', area: 'North-West Freight Zone', address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru', category: 'industrial', mapX: 205, mapY: 130 },
  { id: 'vloc-whitefield', city: 'Bengaluru', name: 'Whitefield Logistics Park', area: 'East Fulfillment Hub', address: 'ITPL Main Road, Whitefield, Bengaluru', category: 'warehouse', mapX: 870, mapY: 255 },
  { id: 'vloc-koramangala', city: 'Bengaluru', name: 'Koramangala 4th Block', area: 'South Retail District', address: '80 Feet Road, Koramangala, Bengaluru', category: 'market', mapX: 615, mapY: 420 },
  { id: 'vloc-indiranagar', city: 'Bengaluru', name: 'Indiranagar 100ft Rd', area: 'East Commercial Corridor', address: '100 Feet Road, Indiranagar, Bengaluru', category: 'hub', mapX: 685, mapY: 250 },
  { id: 'vloc-ecity', city: 'Bengaluru', name: 'Electronic City Freight Gate', area: 'South Express Tech Park', address: 'Hosur Road, Electronic City Phase 1, Bengaluru', category: 'industrial', mapX: 745, mapY: 545 },
  { id: 'vloc-chickpet', city: 'Bengaluru', name: 'Chickpet Wholesale Market', area: 'Central Trade Hub', address: 'Avenue Road, Chickpet, Bengaluru', category: 'market', mapX: 350, mapY: 295 },
  { id: 'vloc-yelahanka', city: 'Bengaluru', name: 'Yelahanka Cargo Terminal', area: 'North Airport Corridor', address: 'Bellary Road, Yelahanka, Bengaluru', category: 'warehouse', mapX: 520, mapY: 85 },
  { id: 'vloc-jayanagar', city: 'Bengaluru', name: 'Jayanagar 4th Block', area: 'South Residential Square', address: '11th Main Road, Jayanagar, Bengaluru', category: 'residential', mapX: 410, mapY: 470 },
];

export const DEFAULT_VAYGO_VEHICLES = [
  { id: 'three_wheeler', name: '3-Wheeler / Ape', payloadLabel: 'Up to 500 kg', dimensions: '5.5 × 4.5 × 4.5 ft', tagline: 'Compact crates & local retail stock', baseFare: 140, perKmRate: 18, etaMins: 6, helperFee: 120, accentTag: 'Popular', sortOrder: 1 },
  { id: 'mini_truck', name: 'Mini Truck / Tata Ace', payloadLabel: 'Up to 750 kg', dimensions: '7 × 4.8 × 5 ft', tagline: 'Appliances, furniture & seller pallets', baseFare: 220, perKmRate: 24, etaMins: 8, helperFee: 180, accentTag: 'Best Value', sortOrder: 2 },
  { id: 'pickup_8ft', name: '8ft Pickup', payloadLabel: 'Up to 1,200 kg', dimensions: '8 × 5 × 5.5 ft', tagline: '1BHK moves & commercial inventory', baseFare: 340, perKmRate: 30, etaMins: 11, helperFee: 250, sortOrder: 3 },
  { id: 'container_14ft', name: '14ft / 17ft Container Truck', payloadLabel: '3,500+ kg', dimensions: '14 × 6.5 × 6.5 ft', tagline: 'Heavy B2B freight & full-home shifting', baseFare: 780, perKmRate: 46, etaMins: 16, helperFee: 450, sortOrder: 4 },
];

export async function ensureMobilityCatalogSeeded(): Promise<void> {
  const [locCount, vehCount] = await Promise.all([
    MobilityLocation.countDocuments(),
    MobilityVehicle.countDocuments(),
  ]);

  if (locCount === 0) {
    await MobilityLocation.insertMany(
      [
        ...DEFAULT_ODOTAXI_LOCATIONS.map(({ id, ...rest }) => ({
          brand: 'odotaxi' as const,
          locationId: id,
          ...rest,
        })),
        ...DEFAULT_VAYGO_LOCATIONS.map(({ id, ...rest }) => ({
          brand: 'vaygo' as const,
          locationId: id,
          ...rest,
        })),
      ],
      { ordered: false },
    ).catch(() => {});
  }

  if (vehCount === 0) {
    await MobilityVehicle.insertMany(
      [
        ...DEFAULT_ODOTAXI_VEHICLES.map(({ id, ...rest }) => ({
          brand: 'odotaxi' as const,
          vehicleId: id,
          ...rest,
        })),
        ...DEFAULT_VAYGO_VEHICLES.map(({ id, ...rest }) => ({
          brand: 'vaygo' as const,
          vehicleId: id,
          ...rest,
        })),
      ],
      { ordered: false },
    ).catch(() => {});
  }
}
