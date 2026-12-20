export interface ServerLocation {
  id: string;
  name: string;
  area: string;
  address: string;
  category: 'hub' | 'airport' | 'transit' | 'business' | 'residential';
  mapX: number;
  mapY: number;
}

export interface ServerVehicle {
  id: 'bike' | 'auto' | 'mini' | 'sedan' | 'suv';
  name: string;
  tagline: string;
  capacity: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
  etaMins: number;
  features: string[];
  accentTag?: string;
}

export const SERVER_LOCATIONS: ServerLocation[] = [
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

export const SERVER_VEHICLES: ServerVehicle[] = [
  { id: 'bike', name: 'Odo Moto', tagline: 'Zip through traffic solo', capacity: 1, baseFare: 25, perKmRate: 7, perMinRate: 1, etaMins: 2, features: ['Helmet included', 'Fastest in traffic'], accentTag: 'Quickest' },
  { id: 'auto', name: 'Odo Auto', tagline: 'Everyday open-air city rides', capacity: 3, baseFare: 35, perKmRate: 11, perMinRate: 1.2, etaMins: 3, features: ['Zero surge cap', 'Doorstep pickup'] },
  { id: 'mini', name: 'Odo Mini', tagline: 'Compact AC hatchbacks', capacity: 4, baseFare: 55, perKmRate: 14, perMinRate: 1.5, etaMins: 4, features: ['Air conditioned', '2 cabin bags'], accentTag: 'Best Value' },
  { id: 'sedan', name: 'Odo Prime Sedan', tagline: 'Extra legroom & top-rated drivers', capacity: 4, baseFare: 75, perKmRate: 17, perMinRate: 2, etaMins: 5, features: ['Free Wi-Fi (demo)', 'Spacious boot', 'Top drivers'] },
  { id: 'suv', name: 'Odo Prime SUV', tagline: '6-seater comfort for groups & luggage', capacity: 6, baseFare: 115, perKmRate: 23, perMinRate: 2.5, etaMins: 7, features: ['6 passengers', '4 large suitcases', 'Dual-zone AC'] },
];

export const SERVER_DRIVERS = [
  { id: 'drv-101', name: 'Raghavendra K.', rating: 4.92, tripsCount: 1840, vehicleModel: 'White Suzuki Swift Dzire', plateNumber: 'KA-03-MZ-4821', phoneMasked: '+91 98*** **410' },
  { id: 'drv-102', name: 'Karthik Rao', rating: 4.86, tripsCount: 1120, vehicleModel: 'Lime-Black Bajaj RE Auto', plateNumber: 'KA-05-AD-9034', phoneMasked: '+91 97*** **218' },
  { id: 'drv-103', name: 'Arjun Menon', rating: 4.95, tripsCount: 2390, vehicleModel: 'Silver Toyota Innova Crysta', plateNumber: 'KA-01-NV-7712', phoneMasked: '+91 99*** **885' },
  { id: 'drv-104', name: 'Suresh Gowda', rating: 4.81, tripsCount: 740, vehicleModel: 'Black Ather 450X', plateNumber: 'KA-04-EV-1190', phoneMasked: '+91 96*** **632' },
];

export const bookingsDb: Record<string, unknown>[] = [];
export const contactDb: Record<string, unknown>[] = [];
export const supportDb: Record<string, unknown>[] = [];
export const usersDb = new Map<string, Record<string, unknown>>();
