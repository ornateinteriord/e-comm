import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Grid,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  GpsFixed as GpsIcon,
  MyLocation as PinIcon,
  Payments as PayIcon,
  People as SeatIcon,
  SwapVert as SwapIcon,
} from '@mui/icons-material';
import { MapLibreRouteMap, MapPinPickerDrawer, PickedMapAddress } from '@/components/map/MapLibreRouteMap';
import { TAXI_VEHICLE_MAP } from '@/data/vehicles';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { useBookingStore } from '@/store/useBookingStore';
import { fetchCurrentGpsAddress } from '@/utils/gpsAddress';
import { launchTaxiRazorpayCheckout } from '@/utils/razorpay';

const formatInr = (paise?: number) => `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;

interface TaxiQuoteOption {
  vehicleType: string;
  label: string;
  subtitle: string;
  seats: number;
  etaMinutes: number;
  estimatedTripMinutes: number;
  nearbyDriversCount: number;
  noExactMatch?: boolean;
  noMatchMessage?: string;
  totalFarePaise: number;
}

export const BookPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { role, user } = useAuthStore();

  const {
    pickup,
    drop,
    selectedType,
    setPickup,
    setDrop,
    swapStops,
    setSelectedType,
    resetDraft,
  } = useBookingStore();

  const [step, setStep] = useState<'locations' | 'vehicles'>('locations');
  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'drop' | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [error, setError] = useState('');
  const [quoteMeta, setQuoteMeta] = useState<{ distanceKm: number; estimatedDurationMin: number } | null>(null);
  const [vehicles, setVehicles] = useState<TaxiQuoteOption[]>([]);

  useEffect(() => {
    const qVehicle = searchParams.get('vehicle');
    if (qVehicle) setSelectedType(qVehicle);
  }, [searchParams, setSelectedType]);

  useEffect(() => {
    if (user) {
      const cleanPhone = (user.phone || user.mobileNumber || '').replace(/\D/g, '').slice(-10);
      if (!pickup.name || !pickup.phone) {
        setPickup((p) => ({
          ...p,
          name: p.name || user.name || '',
          phone: p.phone || cleanPhone,
        }));
      }
    }
  }, [user, pickup.name, pickup.phone, setPickup]);

  const selectedVehicle = useMemo(
    () => (selectedType ? vehicles.find((v) => v.vehicleType === selectedType) || null : null),
    [vehicles, selectedType],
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
    if (target === 'pickup') setPickup((p) => ({ ...p, ...patch }));
    else setDrop((d) => ({ ...d, ...patch }));
  };

  const handleUseCurrentLocation = async () => {
    setError('');
    setLocatingGps(true);
    try {
      const picked = await fetchCurrentGpsAddress();
      applyPicked('pickup', picked);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLocatingGps(false);
    }
  };

  const fetchQuote = async () => {
    setError('');
    if (!pickup.line1.trim() || !drop.line1.trim()) {
      setError('Enter or pin both pickup and drop locations.');
      return;
    }
    setLoading(true);
    try {
      const resp = await api.post('/taxi/quote', {
        pickupLocation: { ...pickup, city: pickup.city || 'Local', pincode: pickup.pincode || '560001' },
        dropLocation: { ...drop, city: drop.city || pickup.city || 'Local', pincode: drop.pincode || '560001' },
      });
      const data = resp.data?.data;
      setQuoteMeta({ distanceKm: data.distanceKm, estimatedDurationMin: data.estimatedDurationMin });
      if (data.pickupLocation?.lat) setPickup((p) => ({ ...p, lat: data.pickupLocation.lat, lng: data.pickupLocation.lng }));
      if (data.dropLocation?.lat) setDrop((d) => ({ ...d, lat: data.dropLocation.lat, lng: data.dropLocation.lng }));
      setVehicles((data.vehicles || []).filter((v: TaxiQuoteOption) => v.vehicleType !== 'bike_taxi'));
      setStep('vehicles');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleBookAndPay = async () => {
    if (role !== 'customer') {
      navigate('/login');
      return;
    }
    if (!selectedVehicle) return;
    setError('');
    setBookingBusy(true);
    try {
      const resp = await api.post('/taxi/rides', {
        vehicleType: selectedVehicle.vehicleType,
        pickupLocation: {
          ...pickup,
          name: pickup.name || user?.name || 'Passenger',
          phone: pickup.phone || user?.phone || user?.mobileNumber || '9999999999',
          city: pickup.city || 'Local',
          pincode: pickup.pincode || '560001',
        },
        dropLocation: {
          ...drop,
          name: 'Drop',
          phone: pickup.phone || user?.phone || user?.mobileNumber || '9999999999',
          city: drop.city || pickup.city || 'Local',
          pincode: drop.pincode || '560001',
        },
      });
      const ride = resp.data?.data;
      const rideId = ride?.id || ride?._id || ride?.rideCode;

      await launchTaxiRazorpayCheckout({
        ride,
        onSuccess: () => {
          resetDraft();
          navigate(`/rides/${rideId}`, { replace: true });
        },
        onError: (msg) => {
          setError(msg);
          setBookingBusy(false);
        },
        onDismiss: () => {
          void api
            .post(`/taxi/rides/${rideId}/cancel`, { reason: 'Payment closed by user before completion.' })
            .catch(() => undefined);
          setError('Payment cancelled. You can try booking again anytime.');
          setBookingBusy(false);
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setBookingBusy(false);
    }
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '450px 1fr' },
        minHeight: 'calc(100vh - 64px)',
        bgcolor: '#F7F8FA',
        pb: { xs: 9, md: 0 },
      }}
    >
      {/* Live Map */}
      <Box
        sx={{
          order: { xs: 1, md: 2 },
          height: { xs: 255, md: 'calc(100vh - 64px)' },
          position: { md: 'sticky' },
          top: { md: 64 },
        }}
      >
        <MapLibreRouteMap pickup={pickup} drop={drop} height="100%" />
      </Box>

      {/* Cockpit Panel */}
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
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={0.75}>
              {step === 'vehicles' && (
                <IconButton size="small" onClick={() => setStep('locations')} sx={{ bgcolor: '#F1F5F9' }}>
                  <BackIcon fontSize="small" />
                </IconButton>
              )}
              <Typography variant="h6" fontWeight={800}>
                {step === 'locations' ? 'Where are you going?' : 'Choose Your Ride'}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={0.5}>
              {(['locations', 'vehicles'] as const).map((s, idx) => (
                <Box
                  key={s}
                  sx={{
                    width: step === s ? 22 : 8,
                    height: 6,
                    borderRadius: 99,
                    transition: 'width 180ms ease',
                    bgcolor: step === s ? '#FF8509' : idx === 0 && step === 'vehicles' ? '#059669' : '#E2E8F0',
                  }}
                />
              ))}
            </Stack>
          </Stack>

          {error && <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 2 }}>{error}</Alert>}

          {step === 'locations' ? (
            <>
              <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {/* Pickup */}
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
                      boxShadow: '0 2px 6px rgba(11, 13, 14, 0.12)',
                      '&:hover': { bgcolor: '#FFF7ED', borderColor: '#FF8509', color: '#EA580C' },
                    }}
                  >
                    <SwapIcon fontSize="small" />
                  </IconButton>
                </Tooltip>

                {/* Drop */}
                <Box sx={{ p: 1.5, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.1 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: '#FF8509', boxShadow: '0 0 0 3px rgba(255,133,9,0.2)' }} />
                      <Typography variant="caption" fontWeight={800} color="#EA580C" letterSpacing="0.04em">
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

              <Button
                fullWidth
                size="large"
                variant="contained"
                color="secondary"
                disabled={loading}
                onClick={() => void fetchQuote()}
                sx={{ fontWeight: 800 }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : 'See Rides & Live Fares'}
              </Button>
            </>
          ) : (
            <>
              {quoteMeta && (
                <Stack direction="row" spacing={1}>
                  <Chip size="small" className="tnum" label={`${quoteMeta.distanceKm} km`} />
                  <Chip size="small" className="tnum" label={`~${quoteMeta.estimatedDurationMin} min trip`} />
                </Stack>
              )}

              <Stack spacing={1.25}>
                {vehicles.map((v) => {
                  const meta = TAXI_VEHICLE_MAP[v.vehicleType];
                  const active = selectedType === v.vehicleType;
                  return (
                    <Card
                      key={v.vehicleType}
                      onClick={() => setSelectedType(v.vehicleType)}
                      sx={{
                        p: 1.5,
                        cursor: 'pointer',
                        border: active ? '2px solid #FF8509' : '1px solid #E2E8F0',
                        bgcolor: active ? '#FFF7ED' : '#FFFFFF',
                        transition: 'border-color 140ms ease',
                      }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box
                          component="img"
                          src={meta?.image || '/vehicles/taxi-sedan.jpg'}
                          alt={v.label}
                          sx={{ width: 68, height: 50, objectFit: 'contain', flexShrink: 0 }}
                        />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            <Typography fontWeight={800} fontSize="0.95rem">{v.label}</Typography>
                            <Stack direction="row" spacing={0.25} alignItems="center" sx={{ color: 'text.secondary' }}>
                              <SeatIcon sx={{ fontSize: 13 }} />
                              <Typography variant="caption" className="tnum" fontWeight={700}>{v.seats}</Typography>
                            </Stack>
                          </Stack>
                          <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={600}>
                            {v.etaMinutes} min away · {v.subtitle}
                          </Typography>
                          {v.nearbyDriversCount > 0 ? (
                            <Typography variant="caption" display="block" sx={{ color: '#059669', fontWeight: 700 }}>
                              {v.nearbyDriversCount} driver{v.nearbyDriversCount > 1 ? 's' : ''} nearby
                            </Typography>
                          ) : (
                            <Typography variant="caption" display="block" sx={{ color: '#D97706', fontWeight: 700 }}>
                              No drivers online right now
                            </Typography>
                          )}
                        </Box>
                        <Typography fontWeight={900} fontSize="1.05rem" className="tnum" color="#0B0D0E">
                          {formatInr(v.totalFarePaise)}
                        </Typography>
                      </Stack>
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
                  disabled={bookingBusy}
                  startIcon={bookingBusy ? <CircularProgress size={18} color="inherit" /> : <PayIcon />}
                  onClick={() => void handleBookAndPay()}
                  sx={{ fontWeight: 800, position: 'sticky', bottom: 8 }}
                >
                  {role !== 'customer'
                    ? 'Sign In to Book Ride (Route Saved)'
                    : bookingBusy
                      ? 'Opening Razorpay...'
                      : `Pay ${formatInr(selectedVehicle.totalFarePaise)} & Book ${selectedVehicle.label}`}
                </Button>
              ) : (
                <Button fullWidth size="large" variant="outlined" disabled sx={{ position: 'sticky', bottom: 8 }}>
                  Tap a ride above to continue
                </Button>
              )}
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
