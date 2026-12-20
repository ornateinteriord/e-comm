import React from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { Box as BoxIcon, Container, Truck } from 'lucide-react';
import { CARRIER_VEHICLES } from '@/data/vehicles';
import { FareEstimate, VehicleClassId } from '@/types/booking';

interface VehicleSelectorProps {
  estimates: FareEstimate[];
  selectedId: VehicleClassId;
  onSelect: (id: VehicleClassId) => void;
}

const ICONS: Record<VehicleClassId, React.ReactNode> = {
  three_wheeler: <BoxIcon size={22} />,
  mini_truck: <Truck size={22} />,
  pickup_8ft: <Truck size={24} />,
  container_14ft: <Container size={24} />,
};

export const VehicleSelector: React.FC<VehicleSelectorProps> = ({
  estimates,
  selectedId,
  onSelect,
}) => {
  return (
    <Stack spacing={1.25}>
      {CARRIER_VEHICLES.map((v) => {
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
              border: selected ? '2px solid #111827' : '1px solid #E5E7EB',
              bgcolor: selected ? '#FEF2F2' : '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              '&:hover': { borderColor: '#111827', transform: 'translateY(-1px)' },
            }}
          >
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: 2,
                  bgcolor: selected ? '#111827' : '#F3F4F6',
                  color: selected ? '#DC2626' : '#111827',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                }}
              >
                {ICONS[v.id]}
              </Box>
              <Box>
                <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
                  <Typography variant="subtitle2" fontWeight={700}>
                    {v.name}
                  </Typography>
                  <Chip
                    size="small"
                    label={v.payloadLabel}
                    sx={{ height: 19, fontSize: '0.67rem', bgcolor: '#F3F4F6' }}
                  />
                  {v.accentTag && (
                    <Chip
                      size="small"
                      label={v.accentTag}
                      sx={{ height: 19, fontSize: '0.67rem', bgcolor: '#DC2626', color: '#FFFFFF' }}
                    />
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {v.dimensions} · {est ? `${est.etaMins} min ETA · ${est.distanceKm} km` : `${v.etaMins} min ETA`}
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
