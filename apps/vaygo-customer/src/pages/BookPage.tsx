import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  GpsFixed as GpsIcon,
  HomeWork as MoversIcon,
  LocalShipping as TruckIcon,
  MyLocation as PinIcon,
  Payments as PayIcon,
  SwapVert as SwapIcon,
} from '@mui/icons-material';
import { MapLibreRouteMap, MapPinPickerDrawer, PickedMapAddress } from '@/components/map/MapLibreRouteMap';
import { VAYGO_VEHICLE_MAP } from '@/data/vehicles';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useBookingStore } from '@/store/useBookingStore';
import { fetchCurrentGpsAddress } from '@/utils/gpsAddress';
import { launchVayGoRazorpayCheckout } from '@/utils/razorpay';

const formatInr = (paise?: number) => `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;

interface QuoteVehicle {
  vehicleKey: string;
  label: string;
  subtitle: string;
  capacityKg: number;
  dimensionsLabel: string;
  etaMinutes: number;
  nearbyRidersCount: number;
  totalFarePaise: number;
  baseFarePaise: number;
  distanceFarePaise: number;
  outstationChargePaise: number;
  helperFarePaise: number;
  gstPaise: number;
  noExactMatch?: boolean;
  noMatchMessage?: string;
  nearbyAlternatives?: Array<{
    partnerId: string;
    name: string;
    vehicleType: string;
    distanceKm?: number;
    mismatchReasons: string[];
  }>;
}

export const BookPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { role, user } = useAuthStore();

  const {
    serviceMode,
    tripScope,
    pickup,
    drop,
    selectedKey,
    withHelper,
    helperCount,
    helperServiceType,
    loadSize,
    floorsWithoutLift,
    packingMaterial,
    packageDescription,
    setServiceMode,
    setTripScope,
    setPickup,
    setDrop,
    swapStops,
    setSelectedKey,
    setHelperOptions,
    setPackersOptions,
    setPackageDescription,
    resetDraft,
  } = useBookingStore();

  const [step, setStep] = useState<'locations' | 'vehicles' | 'checkout'>('locations');
  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'drop' | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteMeta, setQuoteMeta] = useState<{
    distanceKm: number;
    estimatedDurationMin: number;
    tripScope: string;
  } | null>(null);
  const [vehicles, setVehicles] = useState<QuoteVehicle[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Sync URL query hints if provided
  useEffect(() => {
    const qService = searchParams.get('service');
    const qVehicle = searchParams.get('vehicle');
    if (qService === 'packers') setServiceMode('packers');
    if (qVehicle) setSelectedKey(qVehicle);
  }, [searchParams, setServiceMode, setSelectedKey]);

  // Autofill sender contact from logged-in customer if empty
  useEffect(() => {
    if (user) {
      const cleanUserPhone = (user.phone || user.mobileNumber || '').replace(/\D/g, '').slice(-10);
      if (!pickup.name || !pickup.phone) {
        setPickup((p) => ({
          ...p,
          name: p.name || user.name || '',
          phone: p.phone || cleanUserPhone,
        }));
      }
    }
  }, [user, pickup.name, pickup.phone, setPickup]);

  const selectedVehicle = useMemo(
    () => (selectedKey ? vehicles.find((v) => v.vehicleKey === selectedKey) || null : null),
    [vehicles, selectedKey],
  );

  const applyPicked = (target: 'pickup' | 'drop', picked: PickedMapAddress) => {
    const patch = {
      line1: picked.line1 || picked.formattedAddress.split(',').slice(0, 2).join(', '),
      city: picked.city || '',
      state: picked.state || '',
      pincode: picked.pincode || '560001',
      lat: picked.lat,
      lng: picked.lng,
    };
    if (target === 'pickup') {
      setPickup((p) => {
        const next = { ...p, ...patch };
        if (next.city && drop.city && next.city.trim().toLowerCase() !== drop.city.trim().toLowerCase()) {
          setTripScope('outstation');
        }
        return next;
      });
    } else {
      setDrop((d) => {
        const next = { ...d, ...patch };
        if (pickup.city && next.city && pickup.city.trim().toLowerCase() !== next.city.trim().toLowerCase()) {
          setTripScope('outstation');
        }
        return next;
      });
    }
  };

  const handleUseCurrentLocation = async () => {
    setQuoteError('');
    setLocatingGps(true);
    try {
      const picked = await fetchCurrentGpsAddress();
      applyPicked('pickup', picked);
    } catch (err) {
      setQuoteError(getApiErrorMessage(err));
    } finally {
      setLocatingGps(false);
    }
  };

  const fetchQuote = async (overrideHelper?: {
    withHelper: boolean;
    helperCount: number;
    serviceType: 'loading' | 'unloading' | 'both';
  }) => {
    setQuoteError('');
    if (!pickup.line1.trim() || !drop.line1.trim()) {
      setQuoteError('Please select both pickup and drop locations using the map, GPS, or address fields.');
      return;
    }
    const pCity = pickup.city.trim() || 'Local';
    const dCity = drop.city.trim() || (tripScope === 'outstation' ? 'Outstation' : pCity);
    if (tripScope === 'outstation' && pCity.toLowerCase() === dCity.toLowerCase()) {
      setQuoteError('For Outstation trips, pickup city and drop city must be different.');
      return;
    }

    setLoadingQuote(true);
    try {
      const h = overrideHelper ?? { withHelper, helperCount, serviceType: helperServiceType };
      const resp = await api.post('/carrier/quote', {
        pickupLocation: { ...pickup, city: pCity, pincode: pickup.pincode || '560001' },
        dropLocation: { ...drop, city: dCity, pincode: drop.pincode || '560001' },
        isPackersMovers: serviceMode === 'packers',
        packersMoversOptions:
          serviceMode === 'packers' ? { loadSize, floorsWithoutLift, packingMaterial } : undefined,
        helperBooking: h.withHelper ? h : undefined,
      });
      const data = resp.data?.data;
      setQuoteMeta({
        distanceKm: data.distanceKm,
        estimatedDurationMin: data.estimatedDurationMin,
        tripScope: data.tripScope,
      });
      if (data.pickupLocation?.lat) setPickup((p) => ({ ...p, lat: data.pickupLocation.lat, lng: data.pickupLocation.lng }));
      if (data.dropLocation?.lat) setDrop((d) => ({ ...d, lat: data.dropLocation.lat, lng: data.dropLocation.lng }));
      setVehicles(data.vehicles || []);
      setStep('vehicles');
    } catch (err) {
      setQuoteError(getApiErrorMessage(err));
    } finally {
      setLoadingQuote(false);
    }
  };

  const handleCreateAndPay = async () => {
    setQuoteError('');
    if (role !== 'customer') {
      navigate('/login');
      return;
    }
    if (!selectedVehicle) return;
    const senderPhone = pickup.phone?.replace(/\D/g, '').slice(-10) || '';
    const receiverPhone = drop.phone?.replace(/\D/g, '').slice(-10) || '';
    if (!pickup.name?.trim() || senderPhone.length !== 10) {
      setQuoteError('Enter sender name and 10-digit mobile number.');
      return;
    }
    if (!drop.name?.trim() || receiverPhone.length !== 10) {
      setQuoteError('Enter receiver name and 10-digit mobile number.');
      return;
    }
    if (!packageDescription.trim()) {
      setQuoteError(
        serviceMode === 'packers'
          ? 'Briefly describe items to shift (e.g. 1BHK furniture & boxes).'
          : 'Describe the goods you are sending.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        vehicleKey: selectedVehicle.vehicleKey,
        pickupLocation: {
          ...pickup,
          name: pickup.name.trim(),
          phone: senderPhone,
          pincode: pickup.pincode || '560001',
          city: pickup.city || 'Local',
        },
        dropLocation: {
          ...drop,
          name: drop.name.trim(),
          phone: receiverPhone,
          pincode: drop.pincode || '560001',
          city: drop.city || pickup.city || 'Local',
        },
        isPackersMovers: serviceMode === 'packers',
        packersMoversOptions:
          serviceMode === 'packers' ? { loadSize, floorsWithoutLift, packingMaterial } : undefined,
        helperBooking:
          selectedVehicle.vehicleKey === 'tata_ace' && withHelper
            ? { withHelper: true, helperCount, serviceType: helperServiceType }
            : undefined,
        packageInfo: {
          category: serviceMode === 'packers' ? 'household' : 'other',
          description: packageDescription.trim(),
          weightLabel: `Up to ${selectedVehicle.capacityKg} kg`,
        },
        paymentMode: 'razorpay',
      };

      let resp;
      try {
        resp = await api.post('/carrier/orders', payload);
      } catch (postErr: any) {
        const errCode = postErr?.response?.data?.error?.code;
        const staleDraft = postErr?.response?.data?.data;
        const staleId = staleDraft?.id || staleDraft?._id || staleDraft?.bookingCode;
        if (postErr?.response?.status === 409 && errCode === 'PENDING_PAYMENT_EXISTS' && staleId) {
          await api.post(`/carrier/orders/${staleId}/cancel`, {
            reason: 'Abandoned before payment; replaced with new checkout.',
          });
          resp = await api.post('/carrier/orders', payload);
        } else {
          throw postErr;
        }
      }

      const booking = resp.data?.data;
      const bookingId = booking?.id || booking?._id || booking?.bookingCode;

      await launchVayGoRazorpayCheckout({
        booking,
        userEmail: user?.email,
        onSuccess: () => {
          resetDraft();
          navigate(`/orders/${bookingId}`, { replace: true });
        },
        onError: (msg) => {
          setQuoteError(msg);
          setSubmitting(false);
        },
        onDismiss: () => {
          void api
            .post(`/carrier/orders/${bookingId}/cancel`, {
              reason: 'Payment closed by user before completion.',
            })
            .catch(() => undefined);
          setQuoteError('Payment cancelled. You can edit details or click Pay again anytime.');
          setSubmitting(false);
        },
      });
    } catch (err) {
      setQuoteError(getApiErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '470px 1fr' },
        minHeight: 'calc(100vh - 64px)',
        bgcolor: '#F8FAFC',
        pb: { xs: 9, md: 0 },
      }}
    >
      {/* Map Panel */}
      <Box
        sx={{
          order: { xs: 1, md: 2 },
          height: { xs: 235, md: 'calc(100vh - 64px)' },
          position: { md: 'sticky' },
          top: { md: 64 },
        }}
      >
        <MapLibreRouteMap pickup={pickup} drop={drop} height="100%" />
      </Box>

      {/* Freight Dispatch Deck */}
      <Box
        sx={{
          order: { xs: 2, md: 1 },
          bgcolor: '#FFFFFF',
          borderRight: { md: '1px solid #E2E8F0' },
          borderTopLeftRadius: { xs: 20, md: 0 },
          borderTopRightRadius: { xs: 20, md: 0 },
          mt: { xs: -2.5, md: 0 },
          position: 'relative',
          zIndex: 5,
          p: { xs: 2, sm: 2.5 },
          overflowY: { md: 'auto' },
          maxHeight: { md: 'calc(100vh - 64px)' },
        }}
      >
        <Box sx={{ width: 38, height: 4, bgcolor: '#CBD5E1', borderRadius: 99, mx: 'auto', mb: 1.5, display: { xs: 'block', md: 'none' } }} />

        <Stack spacing={2}>
          {/* Header + Step Pills */}
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              {step !== 'locations' && (
                <IconButton
                  size="small"
                  onClick={() => setStep(step === 'checkout' ? 'vehicles' : 'locations')}
                  sx={{ bgcolor: '#F1F5F9' }}
                >
                  <BackIcon fontSize="small" />
                </IconButton>
              )}
              <Typography variant="h6" fontWeight={800}>
                {step === 'locations'
                  ? 'Where are we moving?'
                  : step === 'vehicles'
                    ? 'Select Vehicle'
                    : 'Prepaid Checkout'}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={0.5}>
              {(['locations', 'vehicles', 'checkout'] as const).map((s, idx) => (
                <Box
                  key={s}
                  sx={{
                    width: step === s ? 22 : 8,
                    height: 6,
                    borderRadius: 99,
                    transition: 'width 180ms ease',
                    bgcolor:
                      step === s
                        ? '#DC2626'
                        : idx < ['locations', 'vehicles', 'checkout'].indexOf(step)
                          ? '#059669'
                          : '#E2E8F0',
                  }}
                />
              ))}
            </Stack>
          </Stack>

          {quoteError && (
            <Alert severity="error" onClose={() => setQuoteError('')} sx={{ borderRadius: 2 }}>
              {quoteError}
            </Alert>
          )}

          {step === 'locations' && (
            <>
              <ToggleButtonGroup
                fullWidth
                exclusive
                size="small"
                value={serviceMode}
                onChange={(_e, v) => v && setServiceMode(v)}
                sx={{
                  bgcolor: '#F1F5F9',
                  p: 0.5,
                  borderRadius: 2.5,
                  '& .MuiToggleButton-root': {
                    border: 0,
                    borderRadius: '9px !important',
                    fontWeight: 800,
                    '&.Mui-selected': { bgcolor: '#DC2626', color: '#FFFFFF', '&:hover': { bgcolor: '#B91C1C' } },
                  },
                }}
              >
                <ToggleButton value="trucks">
                  <TruckIcon fontSize="small" sx={{ mr: 0.75 }} /> Trucks
                </ToggleButton>
                <ToggleButton value="packers">
                  <MoversIcon fontSize="small" sx={{ mr: 0.75 }} /> Packers &amp; Movers
                </ToggleButton>
              </ToggleButtonGroup>

              <ToggleButtonGroup
                fullWidth
                exclusive
                size="small"
                value={tripScope}
                onChange={(_e, v) => v && setTripScope(v)}
                sx={{
                  '& .MuiToggleButton-root': { fontWeight: 700, borderRadius: '9px !important' },
                  '& .Mui-selected': { bgcolor: '#0F172A !important', color: '#FFFFFF !important' },
                }}
              >
                <ToggleButton value="within_city">Within City</ToggleButton>
                <ToggleButton value="outstation">Outstation</ToggleButton>
              </ToggleButtonGroup>

              {/* Connected Route Card */}
              <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {/* Pickup Card */}
                <Box sx={{ p: 1.5, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.1 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#10B981', boxShadow: '0 0 0 3px rgba(16,185,129,0.2)' }} />
                      <Typography variant="caption" fontWeight={800} color="#047857" letterSpacing="0.04em">
                        PICKUP POINT
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={locatingGps}
                        startIcon={locatingGps ? <CircularProgress size={12} /> : <GpsIcon sx={{ fontSize: '14px !important' }} />}
                        onClick={() => void handleUseCurrentLocation()}
                        sx={{ minHeight: 28, px: 1, fontSize: '0.72rem' }}
                      >
                        Use GPS
                      </Button>
                      <Button
                        size="small"
                        startIcon={<PinIcon sx={{ fontSize: '14px !important' }} />}
                        onClick={() => setPickerTarget('pickup')}
                        sx={{ minHeight: 28, px: 1, fontSize: '0.72rem' }}
                      >
                        Map
                      </Button>
                    </Stack>
                  </Stack>
                  <Stack spacing={1}>
                    <TextField
                      fullWidth
                      label="Pickup Street / Landmark"
                      value={pickup.line1}
                      onChange={(e) => setPickup((p) => ({ ...p, line1: e.target.value }))}
                    />
                    <Grid container spacing={1}>
                      <Grid item xs={7}>
                        <TextField
                          fullWidth
                          label="City"
                          value={pickup.city}
                          onChange={(e) => setPickup((p) => ({ ...p, city: e.target.value }))}
                        />
                      </Grid>
                      <Grid item xs={5}>
                        <TextField
                          fullWidth
                          label="Pincode"
                          inputProps={{ inputMode: 'numeric' }}
                          value={pickup.pincode}
                          onChange={(e) =>
                            setPickup((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))
                          }
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                </Box>

                {/* Swap Stops Button */}
                <Tooltip title="Swap pickup and drop">
                  <IconButton
                    size="small"
                    onClick={swapStops}
                    sx={{
                      position: 'absolute',
                      right: 16,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      zIndex: 2,
                      bgcolor: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)',
                      '&:hover': { bgcolor: '#FEF2F2', borderColor: '#DC2626', color: '#DC2626' },
                    }}
                  >
                    <SwapIcon fontSize="small" />
                  </IconButton>
                </Tooltip>

                {/* Drop Card */}
                <Box sx={{ p: 1.5, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.1 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: '#DC2626', boxShadow: '0 0 0 3px rgba(220,38,38,0.18)' }} />
                      <Typography variant="caption" fontWeight={800} color="#DC2626" letterSpacing="0.04em">
                        DROP DESTINATION
                      </Typography>
                    </Stack>
                    <Button
                      size="small"
                      color="secondary"
                      startIcon={<PinIcon sx={{ fontSize: '14px !important' }} />}
                      onClick={() => setPickerTarget('drop')}
                      sx={{ minHeight: 28, px: 1, fontSize: '0.72rem' }}
                    >
                      Pick on Map
                    </Button>
                  </Stack>
                  <Stack spacing={1}>
                    <TextField
                      fullWidth
                      label="Drop Street / Landmark"
                      value={drop.line1}
                      onChange={(e) => setDrop((d) => ({ ...d, line1: e.target.value }))}
                    />
                    <Grid container spacing={1}>
                      <Grid item xs={7}>
                        <TextField
                          fullWidth
                          label="City"
                          value={drop.city}
                          onChange={(e) => setDrop((d) => ({ ...d, city: e.target.value }))}
                        />
                      </Grid>
                      <Grid item xs={5}>
                        <TextField
                          fullWidth
                          label="Pincode"
                          inputProps={{ inputMode: 'numeric' }}
                          value={drop.pincode}
                          onChange={(e) =>
                            setDrop((d) => ({ ...d, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))
                          }
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                </Box>
              </Box>

              {serviceMode === 'packers' && (
                <Box sx={{ p: 1.5, borderRadius: 2.5, border: '1px solid #FECACA', bgcolor: '#FEF2F2' }}>
                  <Typography variant="caption" fontWeight={800} color="#991B1B" display="block" sx={{ mb: 1.1 }}>
                    PACKERS &amp; MOVERS DETAILS
                  </Typography>
                  <Grid container spacing={1}>
                    <Grid item xs={7}>
                      <TextField
                        select
                        fullWidth
                        label="Home / Load Size"
                        value={loadSize}
                        onChange={(e) => setPackersOptions({ loadSize: e.target.value as any })}
                      >
                        <MenuItem value="few_items">Few Items</MenuItem>
                        <MenuItem value="1bhk">1 BHK</MenuItem>
                        <MenuItem value="2bhk">2 BHK</MenuItem>
                        <MenuItem value="3bhk">3 BHK</MenuItem>
                        <MenuItem value="office">Office Move</MenuItem>
                      </TextField>
                    </Grid>
                    <Grid item xs={5}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Floors (No Lift)"
                        value={floorsWithoutLift}
                        onChange={(e) =>
                          setPackersOptions({ floorsWithoutLift: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })
                        }
                      />
                    </Grid>
                  </Grid>
                  <FormControlLabel
                    sx={{ mt: 0.75 }}
                    control={
                      <Switch
                        checked={packingMaterial}
                        onChange={(e) => setPackersOptions({ packingMaterial: e.target.checked })}
                      />
                    }
                    label={<Typography variant="caption" fontWeight={700}>Include Bubble Wrap &amp; Packing Material</Typography>}
                  />
                </Box>
              )}

              <Button
                fullWidth
                size="large"
                variant="contained"
                color="secondary"
                disabled={loadingQuote}
                onClick={() => void fetchQuote()}
                sx={{ fontWeight: 800 }}
              >
                {loadingQuote ? <CircularProgress size={22} color="inherit" /> : 'See Vehicles & Live Fares'}
              </Button>
            </>
          )}

          {step === 'vehicles' && (
            <>
              {quoteMeta && (
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip size="small" className="tnum" label={`${quoteMeta.distanceKm} km`} />
                  <Chip size="small" className="tnum" label={`~${quoteMeta.estimatedDurationMin} min`} />
                  <Chip size="small" label={quoteMeta.tripScope === 'outstation' ? 'Outstation' : 'Within City'} color="secondary" />
                  {serviceMode === 'packers' && (
                    <Chip size="small" label="Packers & Movers" sx={{ bgcolor: '#0F172A', color: '#FFFFFF' }} />
                  )}
                </Stack>
              )}

              <Stack spacing={1.25}>
                {vehicles.map((v) => {
                  const meta = VAYGO_VEHICLE_MAP[v.vehicleKey];
                  const active = selectedKey === v.vehicleKey;
                  return (
                    <Card
                      key={v.vehicleKey}
                      onClick={() => setSelectedKey(v.vehicleKey)}
                      sx={{
                        p: 1.5,
                        cursor: 'pointer',
                        border: active ? '2px solid #DC2626' : '1px solid #E2E8F0',
                        bgcolor: active ? '#FEF2F2' : '#FFFFFF',
                        transition: 'border-color 140ms ease',
                      }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box
                          component="img"
                          src={meta?.image || '/vehicles/vaygo-tata-ace.jpg'}
                          alt={v.label}
                          sx={{ width: 68, height: 52, objectFit: 'contain', flexShrink: 0 }}
                        />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography fontWeight={800} fontSize="0.95rem">{v.label}</Typography>
                          <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={600}>
                            {v.capacityKg} kg · ~{v.etaMinutes} min
                          </Typography>
                          {v.nearbyRidersCount > 0 ? (
                            <Typography variant="caption" display="block" sx={{ color: '#059669', fontWeight: 700 }}>
                              {v.nearbyRidersCount} partner{v.nearbyRidersCount > 1 ? 's' : ''} nearby
                            </Typography>
                          ) : (
                            <Typography variant="caption" display="block" sx={{ color: '#D97706', fontWeight: 700 }}>
                              No exact match nearby
                            </Typography>
                          )}
                        </Box>
                        <Typography fontWeight={900} fontSize="1.05rem" className="tnum" color="#0F172A">
                          {formatInr(v.totalFarePaise)}
                        </Typography>
                      </Stack>

                      {active && v.vehicleKey === 'tata_ace' && serviceMode === 'trucks' && (
                        <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid #FECACA' }} onClick={(e) => e.stopPropagation()}>
                          <FormControlLabel
                            control={
                              <Switch
                                checked={withHelper}
                                onChange={(e) => {
                                  const next = e.target.checked;
                                  setHelperOptions({ withHelper: next });
                                  void fetchQuote({ withHelper: next, helperCount, serviceType: helperServiceType });
                                }}
                              />
                            }
                            label={<Typography variant="caption" fontWeight={800}>Add Loading / Unloading Helper (Max 5)</Typography>}
                          />
                          {withHelper && (
                            <Grid container spacing={1} sx={{ mt: 0.25 }}>
                              <Grid item xs={5}>
                                <TextField
                                  select
                                  fullWidth
                                  label="Helpers"
                                  value={helperCount}
                                  onChange={(e) => {
                                    const c = Number(e.target.value);
                                    setHelperOptions({ helperCount: c });
                                    void fetchQuote({ withHelper: true, helperCount: c, serviceType: helperServiceType });
                                  }}
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <MenuItem key={n} value={n}>{n}</MenuItem>
                                  ))}
                                </TextField>
                              </Grid>
                              <Grid item xs={7}>
                                <TextField
                                  select
                                  fullWidth
                                  label="Helper Work"
                                  value={helperServiceType}
                                  onChange={(e) => {
                                    const st = e.target.value as 'loading' | 'unloading' | 'both';
                                    setHelperOptions({ helperServiceType: st });
                                    void fetchQuote({ withHelper: true, helperCount, serviceType: st });
                                  }}
                                >
                                  <MenuItem value="loading">Loading Only</MenuItem>
                                  <MenuItem value="unloading">Unloading Only</MenuItem>
                                  <MenuItem value="both">Both (Load + Unload)</MenuItem>
                                </TextField>
                              </Grid>
                            </Grid>
                          )}
                        </Box>
                      )}

                      {active && v.noExactMatch && v.nearbyAlternatives && v.nearbyAlternatives.length > 0 && (
                        <Alert severity="warning" sx={{ mt: 1.25, py: 0.5, borderRadius: 2 }}>
                          <Typography variant="caption" fontWeight={700} display="block">{v.noMatchMessage}</Typography>
                          {v.nearbyAlternatives.slice(0, 2).map((a) => (
                            <Typography key={a.partnerId} variant="caption" display="block">
                              • {a.name} ({a.vehicleType}{typeof a.distanceKm === 'number' ? `, ${a.distanceKm} km` : ''}) — {a.mismatchReasons.join(', ')}
                            </Typography>
                          ))}
                        </Alert>
                      )}
                    </Card>
                  );
                })}
              </Stack>

              {selectedVehicle ? (
                <Button
                  fullWidth
                  size="large"
                  variant="contained"
                  color="secondary"
                  onClick={() => setStep('checkout')}
                  sx={{ fontWeight: 800, position: 'sticky', bottom: 8 }}
                >
                  Continue with {selectedVehicle.label} · {formatInr(selectedVehicle.totalFarePaise)}
                </Button>
              ) : (
                <Button fullWidth size="large" variant="outlined" disabled sx={{ position: 'sticky', bottom: 8 }}>
                  Tap a vehicle above to continue
                </Button>
              )}
            </>
          )}

          {step === 'checkout' && selectedVehicle && (
            <>
              <Box sx={{ p: 2, borderRadius: 2.5, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography fontWeight={800}>{selectedVehicle.label}</Typography>
                  <Typography fontWeight={900} className="tnum" color="#DC2626">{formatInr(selectedVehicle.totalFarePaise)}</Typography>
                </Stack>
                <Divider sx={{ my: 1 }} />
                <Stack spacing={0.4}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="caption">Base Fare</Typography><Typography variant="caption" className="tnum" fontWeight={700}>{formatInr(selectedVehicle.baseFarePaise)}</Typography></Stack>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="caption">Distance Fare</Typography><Typography variant="caption" className="tnum" fontWeight={700}>{formatInr(selectedVehicle.distanceFarePaise)}</Typography></Stack>
                  {selectedVehicle.outstationChargePaise > 0 && (
                    <Stack direction="row" justifyContent="space-between"><Typography variant="caption">Outstation Charge</Typography><Typography variant="caption" className="tnum" fontWeight={700}>{formatInr(selectedVehicle.outstationChargePaise)}</Typography></Stack>
                  )}
                  {selectedVehicle.helperFarePaise > 0 && (
                    <Stack direction="row" justifyContent="space-between"><Typography variant="caption">{serviceMode === 'packers' ? 'Packing & Floor Charges' : 'Helper Charge'}</Typography><Typography variant="caption" className="tnum" fontWeight={700}>{formatInr(selectedVehicle.helperFarePaise)}</Typography></Stack>
                  )}
                  <Stack direction="row" justifyContent="space-between"><Typography variant="caption">GST</Typography><Typography variant="caption" className="tnum" fontWeight={700}>{formatInr(selectedVehicle.gstPaise)}</Typography></Stack>
                </Stack>
              </Box>

              <Grid container spacing={1.25}>
                <Grid item xs={6}>
                  <TextField fullWidth label="Sender Name" value={pickup.name || ''} onChange={(e) => setPickup((p) => ({ ...p, name: e.target.value }))} />
                </Grid>
                <Grid item xs={6}>
                  <TextField fullWidth label="Sender Phone" inputProps={{ inputMode: 'numeric' }} value={pickup.phone || ''} onChange={(e) => setPickup((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} />
                </Grid>
                <Grid item xs={6}>
                  <TextField fullWidth label="Receiver Name" value={drop.name || ''} onChange={(e) => setDrop((d) => ({ ...d, name: e.target.value }))} />
                </Grid>
                <Grid item xs={6}>
                  <TextField fullWidth label="Receiver Phone" inputProps={{ inputMode: 'numeric' }} value={drop.phone || ''} onChange={(e) => setDrop((d) => ({ ...d, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Goods / Shifting Description"
                    placeholder={serviceMode === 'packers' ? 'e.g. 1BHK sofa, fridge, bed & 12 boxes' : 'e.g. Electronics cartons / furniture'}
                    value={packageDescription}
                    onChange={(e) => setPackageDescription(e.target.value)}
                  />
                </Grid>
              </Grid>

              <Button
                fullWidth
                size="large"
                variant="contained"
                color="secondary"
                disabled={submitting}
                startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <PayIcon />}
                onClick={() => void handleCreateAndPay()}
                sx={{ fontWeight: 800 }}
              >
                {role !== 'customer'
                  ? 'Sign In to Pay & Book (Route Saved)'
                  : submitting
                    ? 'Processing...'
                    : `Pay ${formatInr(selectedVehicle.totalFarePaise)} & Book Now`}
              </Button>
            </>
          )}
        </Stack>
      </Box>

      <MapPinPickerDrawer
        open={pickerTarget !== null}
        title={pickerTarget === 'pickup' ? 'Select Pickup Location' : 'Select Drop Location'}
        initialLat={pickerTarget === 'pickup' ? pickup.lat : drop.lat}
        initialLng={pickerTarget === 'pickup' ? pickup.lng : drop.lng}
        onClose={() => setPickerTarget(null)}
        onConfirm={(picked) => pickerTarget && applyPicked(pickerTarget, picked)}
      />
    </Box>
  );
};
