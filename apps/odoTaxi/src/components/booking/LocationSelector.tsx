import React from 'react';
import {
  Autocomplete,
  Box,
  Chip,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { ArrowUpDown, CircleDot, MapPin } from 'lucide-react';
import { MOCK_LOCATIONS } from '@/data/locations';
import { OUTSTATION_ROUTES, RENTAL_PACKAGES } from '@/data/packages';
import { MockLocation, RentalPackage, TripType } from '@/types/booking';

interface LocationSelectorProps {
  tripType: TripType;
  pickup: MockLocation | null;
  drop: MockLocation | null;
  rentalPackage: RentalPackage;
  outstationRoundTrip: boolean;
  validationError?: string | null;
  onPickupChange: (loc: MockLocation | null) => void;
  onDropChange: (loc: MockLocation | null) => void;
  onSwap: () => void;
  onRentalPackageChange: (pkg: RentalPackage) => void;
  onOutstationRoundTripChange: (val: boolean) => void;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  tripType,
  pickup,
  drop,
  rentalPackage,
  outstationRoundTrip,
  validationError,
  onPickupChange,
  onDropChange,
  onSwap,
  onRentalPackageChange,
  onOutstationRoundTripChange,
}) => {
  const outstationLocations: MockLocation[] = OUTSTATION_ROUTES.map((r) => ({
    id: r.id,
    name: r.destinationName,
    area: r.area,
    address: `${r.destinationName} (${r.distanceKm} km · ${r.durationText})`,
    category: 'hub',
    mapX: r.mapX,
    mapY: r.mapY,
  }));

  const dropOptions = tripType === 'outstation' ? outstationLocations : MOCK_LOCATIONS;

  return (
    <Stack spacing={1.5}>
      <Box sx={{ position: 'relative' }}>
        <Stack spacing={1.25}>
          <Autocomplete
            options={MOCK_LOCATIONS}
            value={pickup}
            onChange={(_, val) => onPickupChange(val)}
            getOptionLabel={(opt) => `${opt.name} — ${opt.area}`}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Pickup Location"
                placeholder="Search pickup hub or area"
                size="small"
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <Box sx={{ mr: 1, display: 'flex', color: '#E67300' }}>
                      <CircleDot size={17} />
                    </Box>
                  ),
                }}
              />
            )}
          />

          {tripType !== 'rental' && (
            <Autocomplete
              options={dropOptions}
              value={drop}
              onChange={(_, val) => onDropChange(val)}
              getOptionLabel={(opt) => `${opt.name} — ${opt.area}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={tripType === 'outstation' ? 'Outstation Destination' : 'Drop Location'}
                  placeholder={tripType === 'outstation' ? 'Select city destination' : 'Where to?'}
                  size="small"
                  InputProps={{
                    ...params.InputProps,
                    startAdornment: (
                      <Box sx={{ mr: 1, display: 'flex', color: '#0B0D0E' }}>
                        <MapPin size={17} />
                      </Box>
                    ),
                  }}
                />
              )}
            />
          )}
        </Stack>

        {tripType === 'city' && (
          <Tooltip title="Swap pickup & drop">
            <IconButton
              onClick={onSwap}
              size="small"
              aria-label="Swap pickup and drop locations"
              sx={{
                position: 'absolute',
                right: 36,
                top: '50%',
                transform: 'translateY(-50%)',
                bgcolor: '#0B0D0E',
                color: '#FF8509',
                border: '2px solid #FFFFFF',
                zIndex: 2,
                '&:hover': { bgcolor: '#24292F' },
              }}
            >
              <ArrowUpDown size={14} />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {tripType === 'rental' && (
        <Box>
          <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ mb: 0.75, display: 'block' }}>
            Select Hourly Package
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {RENTAL_PACKAGES.map((pkg) => {
              const selected = rentalPackage.id === pkg.id;
              return (
                <Chip
                  key={pkg.id}
                  label={pkg.label}
                  clickable
                  onClick={() => onRentalPackageChange(pkg)}
                  sx={{
                    bgcolor: selected ? '#0B0D0E' : '#F3F4F6',
                    color: selected ? '#FF8509' : '#0B0D0E',
                    fontWeight: 700,
                  }}
                />
              );
            })}
          </Stack>
        </Box>
      )}

      {tripType === 'outstation' && (
        <FormControlLabel
          control={
            <Switch
              checked={outstationRoundTrip}
              onChange={(e) => onOutstationRoundTripChange(e.target.checked)}
              color="secondary"
            />
          }
          label={
            <Typography variant="body2" fontWeight={600}>
              Round Trip (Return cab included)
            </Typography>
          }
        />
      )}

      {validationError && (
        <Typography variant="caption" color="error" fontWeight={600}>
          {validationError}
        </Typography>
      )}
    </Stack>
  );
};
