import React from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { Bike, Car, CarFront, Truck, Users } from 'lucide-react';
import { VEHICLE_OPTIONS } from '@/data/vehicles';
import { FareEstimate, VehicleId } from '@/types/booking';

interface VehicleSelectorProps {
  estimates: FareEstimate[];
  selectedId: VehicleId;
  onSelect: (id: VehicleId) => void;
}

const VEHICLE_ICONS: Record<VehicleId, React.ReactNode> = {
  bike: <Bike size={22} />,
  auto: <Truck size={22} />,
  mini: <Car size={22} />,
  sedan: <CarFront size={22} />,
  suv: <CarFront size={24} />,
};

export const VehicleSelector: React.FC<VehicleSelectorProps> = ({
  estimates,
  selectedId,
  onSelect,
}) => {
  return (
    <Stack spacing={1.25}>
      {VEHICLE_OPTIONS.map((v) => {
        const est = estimates.find((e) => e.vehicleId === v.id);
        const selected = selectedId === v.id;

        return (
          <Box
            key={v.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(v.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(v.id);
              }
            }}
            sx={{
              p: 1.5,
              borderRadius: 2.5,
              border: selected ? '2px solid #0B0D0E' : '1px solid #E5E7EB',
              bgcolor: selected ? '#FFF9F2' : '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              '&:hover': {
                borderColor: '#0B0D0E',
                transform: 'translateY(-1px)',
              },
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: 2,
                  bgcolor: selected ? '#0B0D0E' : '#F3F4F6',
                  color: selected ? '#FF8509' : '#0B0D0E',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                {VEHICLE_ICONS[v.id]}
              </Box>
              <Box>
                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                  <Typography variant="subtitle2" fontWeight={700}>
                    {v.name}
                  </Typography>
                  <Stack direction="row" alignItems="center" spacing={0.3} sx={{ color: '#6B7280' }}>
                    <Users size={12} />
                    <Typography variant="caption">{v.capacity}</Typography>
                  </Stack>
                  {v.accentTag && (
                    <Chip
                      size="small"
                      label={v.accentTag}
                      sx={{
                        height: 18,
                        fontSize: '0.65rem',
                        bgcolor: '#FF8509',
                        color: '#0B0D0E',
                      }}
                    />
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {v.tagline} · {est ? `${est.etaMins} min away · ${est.distanceKm} km` : `${v.etaMins} min away`}
                </Typography>
              </Box>
            </Stack>

            <Box textAlign="right" flexShrink={0}>
              <Typography variant="subtitle1" fontWeight={800}>
                ₹{est ? est.totalFare : v.baseFare}
              </Typography>
              {est && est.discount > 0 && (
                <Typography variant="caption" sx={{ color: '#16A34A', fontWeight: 700, display: 'block' }}>
                  Saved ₹{est.discount}
                </Typography>
              )}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
};
