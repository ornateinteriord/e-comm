export interface ServerLocation {
  id: string;
  city: string;
  name: string;
  area: string;
  address: string;
  category: 'warehouse' | 'hub' | 'market' | 'industrial' | 'residential';
  mapX: number;
  mapY: number;
}

export interface ServerVehicle {
  id: 'three_wheeler' | 'mini_truck' | 'pickup_8ft' | 'container_14ft';
  name: string;
  payloadLabel: string;
  dimensions: string;
  tagline: string;
  baseFare: number;
  perKmRate: number;
  etaMins: number;
  helperFee: number;
  accentTag?: string;
}

export const SERVER_LOCATIONS: ServerLocation[] = [
  { id: 'vloc-peenya', city: 'Bengaluru', name: 'Peenya Industrial Hub', area: 'North-West Freight Zone', address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru', category: 'industrial', mapX: 205, mapY: 130 },
  { id: 'vloc-whitefield', city: 'Bengaluru', name: 'Whitefield Logistics Park', area: 'East Fulfillment Hub', address: 'ITPL Main Road, Whitefield, Bengaluru', category: 'warehouse', mapX: 870, mapY: 255 },
  { id: 'vloc-koramangala', city: 'Bengaluru', name: 'Koramangala 4th Block', area: 'South Retail District', address: '80 Feet Road, Koramangala, Bengaluru', category: 'market', mapX: 615, mapY: 420 },
  { id: 'vloc-indiranagar', city: 'Bengaluru', name: 'Indiranagar 100ft Rd', area: 'East Commercial Corridor', address: '100 Feet Road, Indiranagar, Bengaluru', category: 'hub', mapX: 685, mapY: 250 },
  { id: 'vloc-ecity', city: 'Bengaluru', name: 'Electronic City Freight Gate', area: 'South Express Tech Park', address: 'Hosur Road, Electronic City Phase 1, Bengaluru', category: 'industrial', mapX: 745, mapY: 545 },
  { id: 'vloc-chickpet', city: 'Bengaluru', name: 'Chickpet Wholesale Market', area: 'Central Trade Hub', address: 'Avenue Road, Chickpet, Bengaluru', category: 'market', mapX: 350, mapY: 295 },
  { id: 'vloc-yelahanka', city: 'Bengaluru', name: 'Yelahanka Cargo Terminal', area: 'North Airport Corridor', address: 'Bellary Road, Yelahanka, Bengaluru', category: 'warehouse', mapX: 520, mapY: 85 },
  { id: 'vloc-jayanagar', city: 'Bengaluru', name: 'Jayanagar 4th Block', area: 'South Residential Square', address: '11th Main Road, Jayanagar, Bengaluru', category: 'residential', mapX: 410, mapY: 470 },
];

export const SERVER_VEHICLES: ServerVehicle[] = [
  { id: 'three_wheeler', name: '3-Wheeler / Ape', payloadLabel: 'Up to 500 kg', dimensions: '5.5 × 4.5 × 4.5 ft', tagline: 'Compact crates & local retail stock', baseFare: 140, perKmRate: 18, etaMins: 6, helperFee: 120, accentTag: 'Popular' },
  { id: 'mini_truck', name: 'Mini Truck / Tata Ace', payloadLabel: 'Up to 750 kg', dimensions: '7 × 4.8 × 5 ft', tagline: 'Appliances, furniture & seller pallets', baseFare: 220, perKmRate: 24, etaMins: 8, helperFee: 180, accentTag: 'Best Value' },
  { id: 'pickup_8ft', name: '8ft Pickup', payloadLabel: 'Up to 1,200 kg', dimensions: '8 × 5 × 5.5 ft', tagline: '1BHK moves & commercial inventory', baseFare: 340, perKmRate: 30, etaMins: 11, helperFee: 250 },
  { id: 'container_14ft', name: '14ft / 17ft Container Truck', payloadLabel: '3,500+ kg', dimensions: '14 × 6.5 × 6.5 ft', tagline: 'Heavy B2B freight & full-home shifting', baseFare: 780, perKmRate: 46, etaMins: 16, helperFee: 450 },
];

export const SERVER_PARTNERS = [
  { id: 'prt-201', name: 'Mahesh Yadav', rating: 4.91, deliveriesCount: 1420, vehicleModel: 'Tata Ace Gold Diesel', plateNumber: 'KA-02-C-8841', phoneMasked: '+91 98*** **312' },
  { id: 'prt-202', name: 'Vikram Singh', rating: 4.87, deliveriesCount: 980, vehicleModel: 'Mahindra Bolero Pik-Up 8ft', plateNumber: 'KA-01-AG-5190', phoneMasked: '+91 97*** **745' },
  { id: 'prt-203', name: 'Imran Pasha', rating: 4.94, deliveriesCount: 2150, vehicleModel: 'Piaggio Ape Xtra LDX', plateNumber: 'KA-05-D-3029', phoneMasked: '+91 99*** **104' },
  { id: 'prt-204', name: 'Deepak Nair', rating: 4.85, deliveriesCount: 640, vehicleModel: 'Eicher Pro 14ft Container', plateNumber: 'KA-53-B-9914', phoneMasked: '+91 96*** **558' },
];

export const bookingsDb: Record<string, unknown>[] = [];
export const packersDb: Record<string, unknown>[] = [];
export const contactDb: Record<string, unknown>[] = [];
export const supportDb: Record<string, unknown>[] = [];
export const enterpriseDb: Record<string, unknown>[] = [];
export const usersDb = new Map<string, Record<string, unknown>>();
