import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Grid,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  MyLocation as PinIcon,
  Payments as PayIcon,
  People as SeatIcon,
} from '@mui/icons-material';
import { MapLibreRouteMap, MapPinPickerDrawer, PickedMapAddress, StopLocation } from '@/components/map/MapLibreRouteMap';
import { TAXI_VEHICLE_MAP } from '@/data/vehicles';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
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

  const [step, setStep] = useState<'locations' | 'vehicles'>('locations');
  const [pickup, setPickup] = useState<StopLocation>({
    name: user?.name || '',
    phone: (user?.phone || user?.mobileNumber || '').replace(/\D/g, '').slice(-10),
    line1: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [drop, setDrop] = useState<StopLocation>({
    line1: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'drop' | null>(null);
  const [loading, setLoading] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [error, setError] = useState('');
  const [quoteMeta, setQuoteMeta] = useState<{ distanceKm: number; estimatedDurationMin: number } | null>(null);
  const [vehicles, setVehicles] = useState<TaxiQuoteOption[]>([]);
  const [selectedType, setSelectedType] = useState(searchParams.get('vehicle') || '');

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
        gridTemplateColumns: { xs: '1fr', md: '440px 1fr' },
        minHeight: 'calc(100vh - 64px)',
        bgcolor: '#F7F8FA',
        pb: { xs: 9, md: 0 },
      }}
    >
      {/* Live Map */}
      <Box sx={{ order: { xs: 1, md: 2 }, height: { xs: 280, md: 'calc(100vh - 64px)' }, position: { md: 'sticky' }, top: { md: 64 } }}>
        <MapLibreRouteMap pickup={pickup} drop={drop} height="100%" />
      </Box>

      {/* Bottom Sheet / Left Panel */}
      <Box
        sx={{
          order: { xs: 2, md: 1 },
          bgcolor: '#FFFFFF',
          borderRight: { md: '1px solid #E5E7EB' },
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
        <Box sx={{ width: 38, height: 4, bgcolor: '#D1D5DB', borderRadius: 99, mx: 'auto', mb: 1.5, display: { xs: 'block', md: 'none' } }} />

        <Stack spacing={2}>
          <Stack direction="row" alignItems="center" spacing={1}>
            {step === 'vehicles' && (
              <Button size="small" color="inherit" onClick={() => setStep('locations')} sx={{ minWidth: 32, px: 0.75 }}>
                <BackIcon fontSize="small" />
              </Button>
            )}
            <Typography variant="h6" fontWeight={800}>
              {step === 'locations' ? 'Where are you going?' : 'Choose Your Ride'}
            </Typography>
          </Stack>

          {error && <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 2 }}>{error}</Alert>}

          {step === 'locations' ? (
            <>
              <Box sx={{ p: 1.5, borderRadius: 3, border: '1px solid #E5E7EB', bgcolor: '#F9FAFB' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Chip size="small" label="PICKUP" sx={{ bgcolor: '#ECFDF5', color: '#047857', fontWeight: 800, height: 22 }} />
                  <Button size="small" startIcon={<PinIcon />} onClick={() => setPickerTarget('pickup')} sx={{ fontWeight: 700 }}>
                    Pick on Map
                  </Button>
                </Stack>
                <Stack spacing={1}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Pickup street address / landmark"
                    value={pickup.line1}
                    onChange={(e) => setPickup((p) => ({ ...p, line1: e.target.value }))}
                  />
                  <Grid container spacing={1}>
                    <Grid item xs={7}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Pickup city"
                        value={pickup.city}
                        onChange={(e) => setPickup((p) => ({ ...p, city: e.target.value }))}
                      />
                    </Grid>
                    <Grid item xs={5}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Pincode"
                        value={pickup.pincode}
                        onChange={(e) => setPickup((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                      />
                    </Grid>
                  </Grid>
                </Stack>
              </Box>

              <Box sx={{ p: 1.5, borderRadius: 3, border: '1px solid #E5E7EB', bgcolor: '#F9FAFB' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Chip size="small" label="DROP" sx={{ bgcolor: '#FFF7ED', color: '#EA580C', fontWeight: 800, height: 22 }} />
                  <Button size="small" color="secondary" startIcon={<PinIcon />} onClick={() => setPickerTarget('drop')} sx={{ fontWeight: 700 }}>
                    Pick on Map
                  </Button>
                </Stack>
                <Stack spacing={1}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Drop street address / landmark"
                    value={drop.line1}
                    onChange={(e) => setDrop((d) => ({ ...d, line1: e.target.value }))}
                  />
                  <Grid container spacing={1}>
                    <Grid item xs={7}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Drop city"
                        value={drop.city}
                        onChange={(e) => setDrop((d) => ({ ...d, city: e.target.value }))}
                      />
                    </Grid>
                    <Grid item xs={5}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Pincode"
                        value={drop.pincode}
                        onChange={(e) => setDrop((d) => ({ ...d, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                      />
                    </Grid>
                  </Grid>
                </Stack>
              </Box>

              <Button
                fullWidth
                size="large"
                variant="contained"
                color="secondary"
                disabled={loading}
                onClick={() => void fetchQuote()}
                sx={{ py: 1.4, fontWeight: 800 }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : 'See Rides & Fares'}
              </Button>
            </>
          ) : (
            <>
              {quoteMeta && (
                <Stack direction="row" spacing={1}>
                  <Chip size="small" label={`${quoteMeta.distanceKm} km`} sx={{ fontWeight: 800 }} />
                  <Chip size="small" label={`~${quoteMeta.estimatedDurationMin} min trip`} sx={{ fontWeight: 800 }} />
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
                        border: active ? '2px solid #FF8509' : '1px solid #E5E7EB',
                        bgcolor: active ? '#FFF7ED' : '#FFFFFF',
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
                              <Typography variant="caption" fontWeight={700}>{v.seats}</Typography>
                            </Stack>
                          </Stack>
                          <Typography variant="caption" color="text.secondary" fontWeight={600}>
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
                        <Typography fontWeight={900} fontSize="1.05rem" color="#0B0D0E">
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
                  sx={{ py: 1.5, fontWeight: 800, position: 'sticky', bottom: 8 }}
                >
                  {role !== 'customer'
                    ? 'Login to Book Ride'
                    : bookingBusy
                      ? 'Opening Razorpay...'
                      : `Pay ${formatInr(selectedVehicle.totalFarePaise)} & Book ${selectedVehicle.label}`}
                </Button>
              ) : (
                <Button
                  fullWidth
                  size="large"
                  variant="outlined"
                  disabled
                  sx={{ py: 1.4, fontWeight: 700, position: 'sticky', bottom: 8 }}
                >
                  Select a ride to continue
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
