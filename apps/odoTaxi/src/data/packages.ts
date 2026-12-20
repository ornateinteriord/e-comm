import { OutstationRoute, RentalPackage } from '@/types/booking';

export const RENTAL_PACKAGES: RentalPackage[] = [
  { id: 'rent-2h', label: '2 Hrs · 20 km', hours: 2, includedKm: 20, multiplier: 1.0 },
  { id: 'rent-4h', label: '4 Hrs · 40 km', hours: 4, includedKm: 40, multiplier: 1.85 },
  { id: 'rent-8h', label: '8 Hrs · 80 km', hours: 8, includedKm: 80, multiplier: 3.4 },
  { id: 'rent-12h', label: '12 Hrs · 120 km', hours: 12, includedKm: 120, multiplier: 4.8 },
];

export const OUTSTATION_ROUTES: OutstationRoute[] = [
  {
    id: 'out-mysuru',
    destinationName: 'Mysuru Palace City',
    area: 'Karnataka Heritage Highway',
    distanceKm: 145,
    durationText: '3h 10m',
    mapX: 110,
    mapY: 560,
  },
  {
    id: 'out-coorg',
    destinationName: 'Coorg (Madikeri)',
    area: 'Western Ghats Coffee Hills',
    distanceKm: 255,
    durationText: '5h 20m',
    mapX: 70,
    mapY: 420,
  },
  {
    id: 'out-nandi',
    destinationName: 'Nandi Hills Summit',
    area: 'Sunrise Hilltop',
    distanceKm: 62,
    durationText: '1h 35m',
    mapX: 620,
    mapY: 45,
  },
  {
    id: 'out-pondicherry',
    destinationName: 'Puducherry Promenade',
    area: 'East Coast Bay',
    distanceKm: 310,
    durationText: '6h 15m',
    mapX: 930,
    mapY: 565,
  },
];
