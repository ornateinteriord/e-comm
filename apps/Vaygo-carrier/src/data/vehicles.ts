export interface VayGoVehicleMeta {
  key: string;
  label: string;
  shortLabel: string;
  capacityLabel: string;
  dimensionsLabel: string;
  image: string;
  apiVehicleType: string;
  truckSubType?: string;
}

export const VAYGO_VEHICLES: VayGoVehicleMeta[] = [
  {
    key: 'mini_3w',
    label: 'Mini 3W',
    shortLabel: 'Mini 3W',
    capacityLabel: '90 kg',
    dimensionsLabel: '3ft × 2.3ft',
    image: '/vehicles/vaygo-mini-3w.jpg',
    apiVehicleType: 'mini_3w',
  },
  {
    key: 'auto',
    label: '3 Wheeler',
    shortLabel: '3 Wheeler',
    capacityLabel: '500 kg',
    dimensionsLabel: '5.5ft × 4ft',
    image: '/vehicles/vaygo-auto.jpg',
    apiVehicleType: 'auto',
  },
  {
    key: 'tata_ace',
    label: 'Tata Ace',
    shortLabel: 'Tata Ace',
    capacityLabel: '750 kg',
    dimensionsLabel: '7ft × 4.5ft',
    image: '/vehicles/vaygo-tata-ace.jpg',
    apiVehicleType: 'tata_ace',
  },
  {
    key: 'pickup_8ft',
    label: 'Pickup 8ft',
    shortLabel: 'Pickup 8ft',
    capacityLabel: '1200 kg',
    dimensionsLabel: '8ft × 5ft',
    image: '/vehicles/vaygo-pickup-8ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'pickup_8ft',
  },
  {
    key: 'pickup_9ft',
    label: 'Pickup 9ft',
    shortLabel: 'Pickup 9ft',
    capacityLabel: '1700 kg',
    dimensionsLabel: '9ft × 5.5ft',
    image: '/vehicles/vaygo-pickup-9ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'pickup_9ft',
  },
  {
    key: 'tata_407',
    label: 'Tata 407',
    shortLabel: 'Tata 407',
    capacityLabel: '2500 kg',
    dimensionsLabel: '10ft × 6ft',
    image: '/vehicles/vaygo-tata-407.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'tata_407',
  },
  {
    key: 'truck_14ft',
    label: '14ft Truck',
    shortLabel: '14ft',
    capacityLabel: '3500 kg',
    dimensionsLabel: '14ft × 6.5ft',
    image: '/vehicles/vaygo-truck-14ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'truck_14ft',
  },
  {
    key: 'truck_17ft',
    label: '17ft Truck',
    shortLabel: '17ft',
    capacityLabel: '4500 kg',
    dimensionsLabel: '17ft × 7ft',
    image: '/vehicles/vaygo-truck-17ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'truck_17ft',
  },
  {
    key: 'truck_19ft',
    label: '19ft Truck',
    shortLabel: '19ft',
    capacityLabel: '6000 kg',
    dimensionsLabel: '19ft × 7ft',
    image: '/vehicles/vaygo-truck-19ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'truck_19ft',
  },
  {
    key: 'truck_22ft',
    label: '22ft Truck',
    shortLabel: '22ft',
    capacityLabel: '7000 kg',
    dimensionsLabel: '22ft × 7.5ft',
    image: '/vehicles/vaygo-truck-22ft.jpg',
    apiVehicleType: 'truck',
    truckSubType: 'truck_22ft',
  },
];

export const VAYGO_VEHICLE_MAP = Object.fromEntries(
  VAYGO_VEHICLES.map((v) => [v.key, v]),
) as Record<string, VayGoVehicleMeta>;
