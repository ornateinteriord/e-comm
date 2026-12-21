export interface TaxiVehicleMeta {
  type: 'auto' | 'hatchback' | 'sedan' | 'suv' | 'luxury';
  label: string;
  subtitle: string;
  seats: number;
  image: string;
}

export const TAXI_VEHICLES: TaxiVehicleMeta[] = [
  {
    type: 'auto',
    label: 'Auto',
    subtitle: '3-seater passenger',
    seats: 3,
    image: '/vehicles/taxi-auto.jpg',
  },
  {
    type: 'hatchback',
    label: 'Mini (Hatchback)',
    subtitle: 'Compact AC cab',
    seats: 4,
    image: '/vehicles/taxi-hatchback.jpg',
  },
  {
    type: 'sedan',
    label: 'Prime Sedan',
    subtitle: '4-seater comfort',
    seats: 4,
    image: '/vehicles/taxi-sedan.jpg',
  },
  {
    type: 'suv',
    label: 'Prime SUV',
    subtitle: '6–7 seater spacious',
    seats: 6,
    image: '/vehicles/taxi-suv.jpg',
  },
  {
    type: 'luxury',
    label: 'Executive Luxury',
    subtitle: 'Premium saloon',
    seats: 4,
    image: '/vehicles/taxi-luxury.jpg',
  },
];

export const TAXI_VEHICLE_MAP = Object.fromEntries(
  TAXI_VEHICLES.map((v) => [v.type, v]),
) as Record<string, TaxiVehicleMeta>;
