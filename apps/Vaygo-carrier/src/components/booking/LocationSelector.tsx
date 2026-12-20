import React, { useState } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { ArrowLeftRight, CircleDot, MapPin, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import { CARRIER_LOCATIONS, GOODS_CATEGORIES } from '@/data/locations';
import { CarrierLocation } from '@/types/booking';

interface LocationSelectorProps {
  pickup: CarrierLocation | null;
  drop: CarrierLocation | null;
  intermediateStop: CarrierLocation | null;
  goodsType: string;
  goodsWeightKg: number;
  helperRequired: boolean;
  protectionCover: boolean;
  validationError?: string | null;
  onPickupChange: (loc: CarrierLocation | null) => void;
  onDropChange: (loc: CarrierLocation | null) => void;
  onStopChange: (loc: CarrierLocation | null) => void;
  onSwap: () => void;
  onGoodsTypeChange: (val: string) => void;
  onWeightChange: (kg: number) => void;
  onHelperChange: (val: boolean) => void;
  onProtectionChange: (val: boolean) => void;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  pickup,
  drop,
  intermediateStop,
  goodsType,
  goodsWeightKg,
  helperRequired,
  protectionCover,
  validationError,
  onPickupChange,
  onDropChange,
  onStopChange,
  onSwap,
  onGoodsTypeChange,
  onWeightChange,
  onHelperChange,
  onProtectionChange,
}) => {
  const [showStop, setShowStop] = useState(Boolean(intermediateStop));

  return (
    <Stack spacing={2}>
      {/* Horizontal Pickup / Swap / Drop Row */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
          gap: 1.5,
          alignItems: 'center',
        }}
      >
        <Autocomplete
          options={CARRIER_LOCATIONS}
          value={pickup}
          onChange={(_, val) => onPickupChange(val)}
          getOptionLabel={(opt) => `${opt.name} — ${opt.area}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Pickup Warehouse / Hub"
              placeholder="Where should we pick up?"
              InputProps={{
                ...params.InputProps,
                startAdornment: (
                  <Box sx={{ mr: 1, display: 'flex', color: '#DC2626' }}>
                    <CircleDot size={18} />
                  </Box>
                ),
              }}
            />
          )}
        />

        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Tooltip title="Swap pickup & drop">
            <IconButton
              onClick={onSwap}
              aria-label="Swap pickup and drop"
              sx={{
                bgcolor: '#FEF2F2',
                color: '#DC2626',
                border: '1px solid #FECACA',
                '&:hover': { bgcolor: '#DC2626', color: '#FFFFFF' },
              }}
            >
              <ArrowLeftRight size={17} />
            </IconButton>
          </Tooltip>
        </Box>

        <Autocomplete
          options={CARRIER_LOCATIONS}
          value={drop}
          onChange={(_, val) => onDropChange(val)}
          getOptionLabel={(opt) => `${opt.name} — ${opt.area}`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Drop Destination"
              placeholder="Where is it going?"
              InputProps={{
                ...params.InputProps,
                startAdornment: (
                  <Box sx={{ mr: 1, display: 'flex', color: '#111827' }}>
                    <MapPin size={18} />
                  </Box>
                ),
              }}
            />
          )}
        />
      </Box>

      {/* Optional Intermediate Stop + Cargo Row */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: showStop ? '1.3fr 1fr 0.6fr' : '1.4fr 0.6fr auto' },
          gap: 1.5,
          alignItems: 'center',
        }}
      >
        {showStop && (
          <Stack direction="row" spacing={1} alignItems="center">
            <Autocomplete
              fullWidth
              options={CARRIER_LOCATIONS}
              value={intermediateStop}
              onChange={(_, val) => onStopChange(val)}
              getOptionLabel={(opt) => `${opt.name} — ${opt.area}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderInput={(params) => <TextField {...params} label="Intermediate Stop" />}
            />
            <IconButton
              size="small"
              aria-label="Remove stop"
              onClick={() => {
                setShowStop(false);
                onStopChange(null);
              }}
            >
              <Trash2 size={16} />
            </IconButton>
          </Stack>
        )}

        <TextField
          select
          label="Goods Category"
          value={goodsType}
          onChange={(e) => onGoodsTypeChange(e.target.value)}
        >
          {GOODS_CATEGORIES.map((cat) => (
            <MenuItem key={cat} value={cat}>
              {cat}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          type="number"
          label="Est. Weight (kg)"
          value={goodsWeightKg}
          onChange={(e) => onWeightChange(Math.max(1, Number(e.target.value) || 1))}
          inputProps={{ min: 1, max: 10000 }}
        />

        {!showStop && (
          <Button
            variant="outlined"
            startIcon={<Plus size={15} />}
            onClick={() => setShowStop(true)}
            sx={{ height: 52, borderColor: '#FECACA', color: '#DC2626' }}
          >
            Add Stop
          </Button>
        )}
      </Box>

      {/* Add-ons */}
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={helperRequired}
              onChange={(e) => onHelperChange(e.target.checked)}
              color="secondary"
            />
          }
          label={
            <Stack direction="row" spacing={0.5} alignItems="center">
              <Users size={14} />
              <Typography variant="body2" fontWeight={600}>
                Add Loading / Unloading Helper
              </Typography>
            </Stack>
          }
        />
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={protectionCover}
              onChange={(e) => onProtectionChange(e.target.checked)}
              color="secondary"
            />
          }
          label={
            <Stack direction="row" spacing={0.5} alignItems="center">
              <ShieldCheck size={14} />
              <Typography variant="body2" fontWeight={600}>
                Goods Protection Cover (+₹35 Simulated)
              </Typography>
            </Stack>
          }
        />
      </Stack>

      {validationError && (
        <Typography variant="caption" color="error" fontWeight={700}>
          {validationError}
        </Typography>
      )}
    </Stack>
  );
};
