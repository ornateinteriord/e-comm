import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  CurrencyRupee as RupeeIcon,
  HomeWork as PackersIcon,
  LocalShipping as VayGoIcon,
  LocalTaxi as TaxiIcon,
  Save as SaveIcon,
  ShoppingCart as ShippingIcon,
  TwoWheeler as RiderIcon,
} from '@mui/icons-material';
import type {
  CarrierVehicleOptionKey,
  CarrierVehicleRateConfig,
  EcommerceShippingConfig,
  PackersMoversFareConfig,
  TataAceHelperFareConfig,
  TaxiVehicleRateConfig,
  TaxiVehicleType,
  VayGoOutstationFareConfig,
} from '@ornate/types';
import api from '../api/client';
import RiderPricingPanel from '../components/delivery/RiderPricingPanel';

type PricingTabKey = 'rider' | 'vaygo' | 'packers-movers' | 'taxi' | 'shipping';

const TAXI_VEHICLE_ORDER: TaxiVehicleType[] = [
  'auto',
  'hatchback',
  'sedan',
  'suv',
  'luxury',
];

const VAYGO_VEHICLE_ORDER: CarrierVehicleOptionKey[] = [
  'mini_3w',
  'auto',
  'tata_ace',
  'pickup_8ft',
  'pickup_9ft',
  'tata_407',
  'truck_14ft',
  'truck_17ft',
  'truck_19ft',
  'truck_22ft',
];

const paiseToRupees = (paise?: number | null) =>
  typeof paise === 'number' && Number.isFinite(paise) ? Number((paise / 100).toFixed(2)) : 0;

const rupeesToPaise = (rupees: string | number) => {
  const n = Number(rupees);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
};

interface CarrierSettingsPayload {
  carrierRates: Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig>;
  tataAceHelperFares: TataAceHelperFareConfig;
  vaygoOutstation: VayGoOutstationFareConfig;
  packersMovers: PackersMoversFareConfig;
  ecommerceShipping: EcommerceShippingConfig;
  maxAutoAssignRadiusKm: number;
  updatedBy?: string;
  updatedAt?: string;
}

const DEFAULT_HELPER: TataAceHelperFareConfig = {
  enabled: true,
  maxHelpers: 5,
  loadingOrUnloadingFarePaise: 25000,
  bothFarePaise: 40000,
  chargeMode: 'per_helper',
  riderSharePercent: 100,
};

const DEFAULT_OUTSTATION: VayGoOutstationFareConfig = {
  perKmMultiplier: 1.25,
  minOutstationKm: 0,
  driverBataPaise: 0,
  returnChargePercent: 0,
};

const DEFAULT_PM: PackersMoversFareConfig = {
  enabled: true,
  withinCityBaseFarePaise: 149900,
  withinCityPerKmPaise: 4500,
  betweenCityBaseFarePaise: 399900,
  betweenCityPerKmPaise: 6500,
  packingMaterialFeePaise: 99900,
  floorChargePerFloorPaise: 25000,
  gstPercent: 18,
  riderSharePercent: 80,
};

const DEFAULT_SHIPPING: EcommerceShippingConfig = {
  freeShippingThresholdPaise: 50000,
  flatShippingFeePaise: 5000,
  codConvenienceFeePaise: 0,
};

export default function PricingFaresPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as PricingTabKey | null;
  const activeTab: PricingTabKey =
    tabParam === 'vaygo' ||
    tabParam === 'packers-movers' ||
    tabParam === 'taxi' ||
    tabParam === 'shipping' ||
    tabParam === 'rider'
      ? tabParam
      : 'rider';

  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [carrierRates, setCarrierRates] = useState<Record<CarrierVehicleOptionKey, CarrierVehicleRateConfig> | null>(null);
  const [taxiRates, setTaxiRates] = useState<Record<TaxiVehicleType, TaxiVehicleRateConfig> | null>(null);
  const [helperFares, setHelperFares] = useState<TataAceHelperFareConfig>(DEFAULT_HELPER);
  const [outstation, setOutstation] = useState<VayGoOutstationFareConfig>(DEFAULT_OUTSTATION);
  const [packersMovers, setPackersMovers] = useState<PackersMoversFareConfig>(DEFAULT_PM);
  const [shipping, setShipping] = useState<EcommerceShippingConfig>(DEFAULT_SHIPPING);
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(25);

  const { data: taxiSettingsData, isLoading: taxiLoading } = useQuery<{
    taxiRates: Record<TaxiVehicleType, TaxiVehicleRateConfig>;
    maxAutoAssignRadiusKm?: number;
  }>({
    queryKey: ['admin-taxi-settings'],
    queryFn: async () => {
      const resp = await api.get('/admin/taxi/settings');
      return resp.data?.data;
    },
    enabled: activeTab === 'taxi',
  });

  useEffect(() => {
    if (taxiSettingsData?.taxiRates) {
      setTaxiRates(taxiSettingsData.taxiRates);
    }
  }, [taxiSettingsData]);

  const saveTaxiMutation = useMutation({
    mutationFn: async (rates: Record<TaxiVehicleType, TaxiVehicleRateConfig>) => {
      const resp = await api.patch('/admin/taxi/settings', { taxiRates: rates });
      return resp.data;
    },
    onSuccess: (res) => {
      if (res?.data?.taxiRates) setTaxiRates(res.data.taxiRates);
      queryClient.invalidateQueries({ queryKey: ['admin-taxi-settings'] });
      setBanner({ severity: 'success', text: res?.message || 'ODOO Taxi fare settings saved.' });
    },
    onError: (err: any) => {
      setBanner({
        severity: 'error',
        text: err?.response?.data?.error?.message || 'Failed to save ODOO Taxi fares.',
      });
    },
  });

  const updateTaxiRate = (key: TaxiVehicleType, patch: Partial<TaxiVehicleRateConfig>) => {
    setTaxiRates((prev) => (prev && prev[key] ? { ...prev, [key]: { ...prev[key], ...patch } } : prev));
  };

  const { data: settingsData, isLoading } = useQuery<CarrierSettingsPayload>({
    queryKey: ['admin-pricing-fares-settings'],
    queryFn: async () => {
      const resp = await api.get('/admin/carrier/settings');
      return resp.data?.data;
    },
  });

  useEffect(() => {
    if (!settingsData) return;
    if (settingsData.carrierRates) setCarrierRates(settingsData.carrierRates);
    if (settingsData.tataAceHelperFares) setHelperFares({ ...DEFAULT_HELPER, ...settingsData.tataAceHelperFares });
    if (settingsData.vaygoOutstation) setOutstation({ ...DEFAULT_OUTSTATION, ...settingsData.vaygoOutstation });
    if (settingsData.packersMovers) setPackersMovers({ ...DEFAULT_PM, ...settingsData.packersMovers });
    if (settingsData.ecommerceShipping) setShipping({ ...DEFAULT_SHIPPING, ...settingsData.ecommerceShipping });
    if (typeof settingsData.maxAutoAssignRadiusKm === 'number') {
      setMaxRadiusKm(settingsData.maxAutoAssignRadiusKm);
    }
  }, [settingsData]);

  const saveMutation = useMutation({
    mutationFn: async (payload: Partial<CarrierSettingsPayload>) => {
      const resp = await api.patch('/admin/carrier/settings', payload);
      return resp.data;
    },
    onSuccess: (res) => {
      if (res?.data) {
        queryClient.setQueryData(['admin-pricing-fares-settings'], res.data);
      }
      queryClient.invalidateQueries({ queryKey: ['admin-delivery-settings'] });
      setBanner({ severity: 'success', text: res?.message || 'Pricing & fare rules saved.' });
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { error?: { message?: string } } }; message?: string };
      setBanner({
        severity: 'error',
        text: axiosErr.response?.data?.error?.message || axiosErr.message || 'Failed to save settings.',
      });
    },
  });

  const handleTabChange = (_: React.SyntheticEvent, next: PricingTabKey) => {
    setBanner(null);
    setSearchParams({ tab: next }, { replace: true });
  };

  const updateRate = (key: CarrierVehicleOptionKey, patch: Partial<CarrierVehicleRateConfig>) => {
    setCarrierRates((prev) => {
      if (!prev || !prev[key]) return prev;
      return { ...prev, [key]: { ...prev[key], ...patch } };
    });
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={1.5}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <RupeeIcon sx={{ color: '#FF7900', fontSize: 28 }} />
            <Typography variant="h4" fontWeight={900}>
              Pricing &amp; Fares
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
            Centralized fare control for E-Shopy Rider, VayGo logistics (including Tata Ace helpers), Packers &amp; Movers, and E-Commerce shipping.
          </Typography>
        </Box>
        {settingsData?.updatedAt && (
          <Chip
            size="small"
            variant="outlined"
            label={`Last updated by ${settingsData.updatedBy || 'Admin'}`}
            sx={{ fontWeight: 700 }}
          />
        )}
      </Stack>

      {banner && (
        <Alert severity={banner.severity} onClose={() => setBanner(null)} sx={{ mb: 2.5, borderRadius: 2 }}>
          {banner.text}
        </Alert>
      )}

      <Paper elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 2.5, mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            px: 1.5,
            '& .MuiTab-root': { fontWeight: 800, textTransform: 'none', minHeight: 52 },
          }}
        >
          <Tab value="rider" icon={<RiderIcon fontSize="small" />} iconPosition="start" label="Rider (2-Wheeler)" />
          <Tab value="vaygo" icon={<VayGoIcon fontSize="small" />} iconPosition="start" label="VayGo (Carrier)" />
          <Tab value="packers-movers" icon={<PackersIcon fontSize="small" />} iconPosition="start" label="Packers & Movers" />
          <Tab value="taxi" icon={<TaxiIcon fontSize="small" />} iconPosition="start" label="ODOO Taxi" />
          <Tab value="shipping" icon={<ShippingIcon fontSize="small" />} iconPosition="start" label="E-Commerce Shipping" />
        </Tabs>
      </Paper>

      {activeTab === 'rider' && <RiderPricingPanel />}

      {activeTab === 'vaygo' && (
        isLoading || !carrierRates ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>
        ) : (
          <Stack spacing={2.5}>
            {/* Tata Ace Helper Fares */}
            <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #fed7aa', bgcolor: '#fff7ed', borderRadius: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={800} color="#9a3412">
                    Tata Ace Helper Fares (Tata Ace Only)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    One fare for Loading OR Unloading, and one fare for Both (Loading + Unloading). Max helpers is capped at 5.
                  </Typography>
                </Box>
                <FormControlLabel
                  control={
                    <Switch
                      checked={helperFares.enabled}
                      onChange={(e) => setHelperFares((p) => ({ ...p, enabled: e.target.checked }))}
                    />
                  }
                  label={<Typography variant="caption" fontWeight={800}>{helperFares.enabled ? 'ENABLED' : 'OFF'}</Typography>}
                />
              </Stack>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={6} md={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Loading OR Unloading Fare"
                    value={paiseToRupees(helperFares.loadingOrUnloadingFarePaise)}
                    onChange={(e) => setHelperFares((p) => ({ ...p, loadingOrUnloadingFarePaise: rupeesToPaise(e.target.value) }))}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                    sx={{ bgcolor: '#fff' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Both (Loading + Unloading)"
                    value={paiseToRupees(helperFares.bothFarePaise)}
                    onChange={(e) => setHelperFares((p) => ({ ...p, bothFarePaise: rupeesToPaise(e.target.value) }))}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                    sx={{ bgcolor: '#fff' }}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    label="Charge Mode"
                    value={helperFares.chargeMode}
                    onChange={(e) => setHelperFares((p) => ({ ...p, chargeMode: e.target.value as 'per_helper' | 'flat' }))}
                    sx={{ bgcolor: '#fff' }}
                  >
                    <MenuItem value="per_helper">Per Helper</MenuItem>
                    <MenuItem value="flat">Flat Fee</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={6} sm={3} md={2}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Max Helpers"
                    value={helperFares.maxHelpers}
                    onChange={(e) => setHelperFares((p) => ({ ...p, maxHelpers: Math.max(1, Math.min(5, Number(e.target.value) || 1)) }))}
                    inputProps={{ min: 1, max: 5 }}
                    sx={{ bgcolor: '#fff' }}
                  />
                </Grid>
                <Grid item xs={6} sm={3} md={2}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Partner Share"
                    value={helperFares.riderSharePercent}
                    onChange={(e) => setHelperFares((p) => ({ ...p, riderSharePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                    sx={{ bgcolor: '#fff' }}
                  />
                </Grid>
              </Grid>
            </Paper>

            {/* Outstation Rules */}
            <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
              <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.35 }}>
                Outstation Fare Rules (Pickup City ≠ Drop City)
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                Automatically applied whenever the pickup city and drop city differ.
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Per-KM Multiplier"
                    value={outstation.perKmMultiplier}
                    onChange={(e) => setOutstation((p) => ({ ...p, perKmMultiplier: Math.max(1, Number(e.target.value) || 1) }))}
                    inputProps={{ min: 1, step: 0.05 }}
                    InputProps={{ endAdornment: <InputAdornment position="end">×</InputAdornment> }}
                  />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Min Outstation KM"
                    value={outstation.minOutstationKm}
                    onChange={(e) => setOutstation((p) => ({ ...p, minOutstationKm: Math.max(0, Number(e.target.value) || 0) }))}
                    InputProps={{ endAdornment: <InputAdornment position="end">km</InputAdornment> }}
                  />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Return Leg Charge"
                    value={outstation.returnChargePercent}
                    onChange={(e) => setOutstation((p) => ({ ...p, returnChargePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                  />
                </Grid>
                <Grid item xs={6} sm={3}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Driver Bata / Day"
                    value={paiseToRupees(outstation.driverBataPaise)}
                    onChange={(e) => setOutstation((p) => ({ ...p, driverBataPaise: rupeesToPaise(e.target.value) }))}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                  />
                </Grid>
              </Grid>
            </Paper>

            {/* Vehicle Rate Cards */}
            <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                <Box>
                  <Typography variant="subtitle1" fontWeight={800}>
                    VayGo Vehicle Rate Cards (3-Wheeler to 22ft Truck)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    No two-wheelers, no cars, and no vans. Configure capacity, base fare, per-km rate, GST %, and partner share.
                  </Typography>
                </Box>
                <TextField
                  size="small"
                  type="number"
                  label="Auto-Assign Radius"
                  value={maxRadiusKm}
                  onChange={(e) => setMaxRadiusKm(Math.max(1, Math.min(500, Number(e.target.value) || 25)))}
                  InputProps={{ endAdornment: <InputAdornment position="end">km</InputAdornment> }}
                  sx={{ width: 170 }}
                />
              </Stack>

              <Stack spacing={1.5}>
                {VAYGO_VEHICLE_ORDER.map((key) => {
                  const rate = carrierRates[key];
                  if (!rate) return null;
                  return (
                    <Paper
                      key={key}
                      elevation={0}
                      sx={{
                        p: 1.75,
                        border: '1px solid #e2e8f0',
                        borderRadius: 2,
                        bgcolor: rate.enabled ? '#fff' : '#f8fafc',
                        opacity: rate.enabled ? 1 : 0.7,
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography variant="subtitle2" fontWeight={800}>
                            {rate.label}
                          </Typography>
                          <Chip size="small" label={`${rate.capacityKg} kg`} variant="outlined" sx={{ fontWeight: 700, height: 22 }} />
                          {key === 'tata_ace' && (
                            <Chip size="small" label="Helper Supported (Max 5)" color="warning" sx={{ fontWeight: 700, height: 22 }} />
                          )}
                        </Stack>
                        <Switch
                          size="small"
                          checked={rate.enabled}
                          onChange={(e) => updateRate(key, { enabled: e.target.checked })}
                        />
                      </Stack>
                      <Grid container spacing={1.5}>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Base Fare"
                            value={paiseToRupees(rate.baseFarePaise)}
                            onChange={(e) => updateRate(key, { baseFarePaise: rupeesToPaise(e.target.value) })}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                          />
                        </Grid>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Base KM"
                            value={rate.baseDistanceKm}
                            onChange={(e) => updateRate(key, { baseDistanceKm: Math.max(0, Number(e.target.value) || 0) })}
                            InputProps={{ endAdornment: <InputAdornment position="end">km</InputAdornment> }}
                          />
                        </Grid>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Per KM"
                            value={paiseToRupees(rate.perKmPaise)}
                            onChange={(e) => updateRate(key, { perKmPaise: rupeesToPaise(e.target.value) })}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                          />
                        </Grid>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Min Fare"
                            value={paiseToRupees(rate.minFarePaise)}
                            onChange={(e) => updateRate(key, { minFarePaise: rupeesToPaise(e.target.value) })}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                          />
                        </Grid>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="GST"
                            value={rate.gstPercent}
                            onChange={(e) => updateRate(key, { gstPercent: Math.max(0, Number(e.target.value) || 0) })}
                            InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                          />
                        </Grid>
                        <Grid item xs={6} sm={4} md={2}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Partner Share"
                            value={rate.riderSharePercent}
                            onChange={(e) => updateRate(key, { riderSharePercent: Math.max(1, Math.min(100, Number(e.target.value) || 80)) })}
                            InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                          />
                        </Grid>
                      </Grid>
                    </Paper>
                  );
                })}
              </Stack>

              <Divider sx={{ my: 2.5 }} />
              <Stack direction="row" justifyContent="flex-end">
                <Button
                  variant="contained"
                  startIcon={saveMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  disabled={saveMutation.isPending}
                  onClick={() =>
                    saveMutation.mutate({
                      carrierRates,
                      tataAceHelperFares: helperFares,
                      vaygoOutstation: outstation,
                      maxAutoAssignRadiusKm: maxRadiusKm,
                    })
                  }
                  sx={{ bgcolor: '#FF7900', '&:hover': { bgcolor: '#E85D04' }, fontWeight: 800, px: 3 }}
                >
                  Save VayGo Fares
                </Button>
              </Stack>
            </Paper>
          </Stack>
        )
      )}

      {activeTab === 'packers-movers' && (
        isLoading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>
        ) : (
          <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Box>
                <Typography variant="subtitle1" fontWeight={800}>
                  Packers &amp; Movers Pricing
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Configure base rates for Within City and Between Cities shifting, packing material add-ons, floor charges, GST, and partner share.
                </Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={packersMovers.enabled}
                    onChange={(e) => setPackersMovers((p) => ({ ...p, enabled: e.target.checked }))}
                  />
                }
                label={<Typography variant="caption" fontWeight={800}>{packersMovers.enabled ? 'ENABLED' : 'OFF'}</Typography>}
              />
            </Stack>

            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Within City Base Fare"
                  value={paiseToRupees(packersMovers.withinCityBaseFarePaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, withinCityBaseFarePaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Within City Per KM"
                  value={paiseToRupees(packersMovers.withinCityPerKmPaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, withinCityPerKmPaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Between City Base Fare"
                  value={paiseToRupees(packersMovers.betweenCityBaseFarePaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, betweenCityBaseFarePaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Between City Per KM"
                  value={paiseToRupees(packersMovers.betweenCityPerKmPaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, betweenCityPerKmPaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Packing Material Fee"
                  value={paiseToRupees(packersMovers.packingMaterialFeePaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, packingMaterialFeePaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Charge Per Floor (No Lift)"
                  value={paiseToRupees(packersMovers.floorChargePerFloorPaise)}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, floorChargePerFloorPaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="GST"
                  value={packersMovers.gstPercent}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, gstPercent: Math.max(0, Number(e.target.value) || 0) }))}
                  InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                />
              </Grid>
              <Grid item xs={6} sm={3}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Partner Share"
                  value={packersMovers.riderSharePercent}
                  onChange={(e) => setPackersMovers((p) => ({ ...p, riderSharePercent: Math.max(1, Math.min(100, Number(e.target.value) || 80)) }))}
                  InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                />
              </Grid>
            </Grid>

            <Divider sx={{ my: 2.5 }} />
            <Stack direction="row" justifyContent="flex-end">
              <Button
                variant="contained"
                startIcon={saveMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate({ packersMovers })}
                sx={{ bgcolor: '#FF7900', '&:hover': { bgcolor: '#E85D04' }, fontWeight: 800, px: 3 }}
              >
                Save Packers &amp; Movers Fares
              </Button>
            </Stack>
          </Paper>
        )
      )}

      {activeTab === 'taxi' && (
        taxiLoading || !taxiRates ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>
        ) : (
          <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={800}>
              ODOO Taxi Vehicle Fares
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
              Configure base fare, per-km rate, minimum fare, GST, and driver payout share for each ODOO Taxi category.
            </Typography>

            <Stack spacing={2}>
              {TAXI_VEHICLE_ORDER.map((key) => {
                const rate = taxiRates[key];
                if (!rate) return null;
                return (
                  <Paper key={key} elevation={0} sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 2, bgcolor: rate.enabled ? '#fff' : '#f8fafc' }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                      <Box>
                        <Typography variant="subtitle2" fontWeight={800}>{rate.label}</Typography>
                        <Typography variant="caption" color="text.secondary">{rate.subtitle} · {rate.seats} seat(s)</Typography>
                      </Box>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={rate.enabled}
                            onChange={(e) => updateTaxiRate(key, { enabled: e.target.checked })}
                          />
                        }
                        label={<Typography variant="caption" fontWeight={800}>{rate.enabled ? 'ACTIVE' : 'OFF'}</Typography>}
                      />
                    </Stack>
                    <Grid container spacing={1.5}>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Base Fare"
                          value={paiseToRupees(rate.baseFarePaise)}
                          onChange={(e) => updateTaxiRate(key, { baseFarePaise: rupeesToPaise(e.target.value) })}
                          InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Base KM"
                          value={rate.baseDistanceKm}
                          onChange={(e) => updateTaxiRate(key, { baseDistanceKm: Math.max(0, Number(e.target.value) || 0) })}
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Per KM"
                          value={paiseToRupees(rate.perKmPaise)}
                          onChange={(e) => updateTaxiRate(key, { perKmPaise: rupeesToPaise(e.target.value) })}
                          InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Min Fare"
                          value={paiseToRupees(rate.minFarePaise)}
                          onChange={(e) => updateTaxiRate(key, { minFarePaise: rupeesToPaise(e.target.value) })}
                          InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="GST"
                          value={rate.gstPercent}
                          onChange={(e) => updateTaxiRate(key, { gstPercent: Math.max(0, Number(e.target.value) || 0) })}
                          InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                        />
                      </Grid>
                      <Grid item xs={6} sm={4} md={2}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Driver Share"
                          value={rate.driverSharePercent}
                          onChange={(e) => updateTaxiRate(key, { driverSharePercent: Math.max(1, Math.min(100, Number(e.target.value) || 80)) })}
                          InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                        />
                      </Grid>
                    </Grid>
                  </Paper>
                );
              })}
            </Stack>

            <Divider sx={{ my: 2.5 }} />
            <Stack direction="row" justifyContent="flex-end">
              <Button
                variant="contained"
                startIcon={saveTaxiMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                disabled={saveTaxiMutation.isPending}
                onClick={() => saveTaxiMutation.mutate(taxiRates)}
                sx={{ bgcolor: '#FF8509', '&:hover': { bgcolor: '#E67300' }, fontWeight: 800, px: 3 }}
              >
                Save ODOO Taxi Fares
              </Button>
            </Stack>
          </Paper>
        )
      )}

      {activeTab === 'shipping' && (
        isLoading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>
        ) : (
          <Paper elevation={0} sx={{ p: 2.5, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={800}>
              E-Commerce Storefront Shipping Charges
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2.5 }}>
              Dynamically controls customer cart shipping charges (replaces the previous hardcoded ₹50 / ₹500 threshold in checkout).
            </Typography>

            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Free Shipping Threshold"
                  value={paiseToRupees(shipping.freeShippingThresholdPaise)}
                  onChange={(e) => setShipping((p) => ({ ...p, freeShippingThresholdPaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                  helperText="Set 0 to always charge the flat shipping fee"
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Flat Shipping Fee"
                  value={paiseToRupees(shipping.flatShippingFeePaise)}
                  onChange={(e) => setShipping((p) => ({ ...p, flatShippingFeePaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                  helperText="Applied when cart subtotal is below threshold"
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="COD Convenience Fee"
                  value={paiseToRupees(shipping.codConvenienceFeePaise)}
                  onChange={(e) => setShipping((p) => ({ ...p, codConvenienceFeePaise: rupeesToPaise(e.target.value) }))}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                  helperText="Optional extra fee for Cash on Delivery orders"
                />
              </Grid>
            </Grid>

            <Divider sx={{ my: 2.5 }} />
            <Stack direction="row" justifyContent="flex-end">
              <Button
                variant="contained"
                startIcon={saveMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate({ ecommerceShipping: shipping })}
                sx={{ bgcolor: '#FF7900', '&:hover': { bgcolor: '#E85D04' }, fontWeight: 800, px: 3 }}
              >
                Save Shipping Rules
              </Button>
            </Stack>
          </Paper>
        )
      )}
    </Box>
  );
}
