import React, { useEffect, useState } from 'react';
import { Link as RouterLink, Navigate, useParams } from 'react-router';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  Divider,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  Call as CallIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  Share as ShareIcon,
  Star as StarIcon,
  WarningAmber as SosIcon,
} from '@mui/icons-material';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { launchTaxiRazorpayCheckout } from '@/utils/razorpay';

export const RideTrackPage: React.FC = () => {
  const { id } = useParams();
  const { role } = useAuthStore();
  const [ride, setRide] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadRide = async () => {
    if (!id) return;
    try {
      const resp = await api.get(`/taxi/rides/${id}`);
      setRide(resp.data?.data);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRide();
    const timer = window.setInterval(() => void loadRide(), 10_000);
    return () => window.clearInterval(timer);
  }, [id]);

  if (role !== 'customer') return <Navigate to="/login" replace />;

  const handleCancel = async () => {
    if (!ride) return;
    setBusy(true);
    try {
      await api.post(`/taxi/rides/${ride.id || ride._id}/cancel`, { reason: 'Cancelled by passenger' });
      await loadRide();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryPay = async () => {
    if (!ride) return;
    setBusy(true);
    try {
      await launchTaxiRazorpayCheckout({
        ride,
        onSuccess: async () => {
          await loadRide();
          setBusy(false);
        },
        onError: (msg) => {
          setError(msg);
          setBusy(false);
        },
        onDismiss: () => setBusy(false),
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setBusy(false);
    }
  };

  const handleShare = async () => {
    const text = `Track my ODOO Taxi ride #${ride?.rideCode}: ${window.location.href}`;
    if (navigator.share) {
      await navigator.share({ title: 'ODOO Taxi Live Ride', text, url: window.location.href }).catch(() => undefined);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => undefined);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  if (loading) return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>;
  if (!ride) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error || 'Ride not found.'}</Alert>
        <Button component={RouterLink} to="/rides" variant="contained">Back to Rides</Button>
      </Container>
    );
  }

  const canCancel = ['payment_pending', 'searching_driver', 'driver_assigned', 'driver_accepted', 'arrived_pickup'].includes(ride.status);
  const driver = ride.driverDetails;

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', pb: { xs: 10, md: 6 } }}>
      <Box sx={{ height: { xs: 290, md: 360 } }}>
        <MapLibreRouteMap
          pickup={ride.pickupLocation}
          drop={ride.dropLocation}
          driverLocation={driver?.lastKnownLocation}
          height="100%"
        />
      </Box>

      <Container maxWidth="sm" sx={{ mt: -3, position: 'relative', zIndex: 5 }}>
        <Stack spacing={2}>
          {/* Ride Status + Start OTP Pass Card */}
          <Card sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Button component={RouterLink} to="/rides" size="small" color="inherit" sx={{ minWidth: 32, px: 0.5 }}>
                  <BackIcon fontSize="small" />
                </Button>
                <Box>
                  <Typography variant="h6" fontWeight={800}>#{ride.rideCode}</Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    {ride.vehicleLabel} · {ride.distanceKm} km · ₹{Math.round((ride.pricing?.grandTotalPaise || 0) / 100)}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Chip
                  size="small"
                  color={ride.status === 'completed' ? 'success' : ride.status === 'cancelled' ? 'error' : 'secondary'}
                  label={String(ride.status || '').replace(/_/g, ' ')}
                  sx={{ fontWeight: 800, textTransform: 'capitalize' }}
                />
                <Button size="small" variant="outlined" onClick={() => void loadRide()} sx={{ minWidth: 34, px: 0.75 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>

            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
            {copied && <Alert severity="success" sx={{ mt: 2 }}>Live trip link copied!</Alert>}

            {ride.status === 'payment_pending' && (
              <Alert
                severity="warning"
                sx={{ mt: 2, borderRadius: 2 }}
                action={
                  <Button size="small" variant="contained" color="secondary" disabled={busy} onClick={() => void handleRetryPay()}>
                    Pay Now
                  </Button>
                }
              >
                Prepaid payment pending. Complete Razorpay payment to dispatch your driver.
              </Alert>
            )}

            {ride.startOtp && !ride.startOtpVerified && ride.status !== 'cancelled' && ride.status !== 'payment_pending' && (
              <Box sx={{ mt: 2, p: 2, borderRadius: 3, bgcolor: '#0B0D0E', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box>
                  <Typography variant="caption" sx={{ color: '#9CA3AF', fontWeight: 700, letterSpacing: '0.06em' }}>
                    START-RIDE OTP
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#E5E7EB' }}>
                    Share this code with your driver to begin the trip.
                  </Typography>
                </Box>
                <Typography variant="h4" fontWeight={900} sx={{ letterSpacing: '0.18em', color: '#FF8509' }}>
                  {ride.startOtp}
                </Typography>
              </Box>
            )}
          </Card>

          {/* Driver Pass Card */}
          {driver ? (
            <Card sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar sx={{ width: 48, height: 48, bgcolor: '#0B0D0E', color: '#FF8509', fontWeight: 800 }}>
                    {(driver.name || 'D').charAt(0).toUpperCase()}
                  </Avatar>
                  <Box>
                    <Typography fontWeight={800}>{driver.name}</Typography>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <StarIcon sx={{ fontSize: 14, color: '#EAB308' }} />
                      <Typography variant="caption" fontWeight={700}>{(driver.rating ?? 5).toFixed(1)}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        · {driver.vehicleModel || ride.vehicleLabel} · <strong>{driver.vehicleNumber}</strong>
                      </Typography>
                    </Stack>
                  </Box>
                </Stack>
                {driver.phone && (
                  <Button component="a" href={`tel:${driver.phone}`} variant="contained" startIcon={<CallIcon />} sx={{ fontWeight: 800 }}>
                    Call
                  </Button>
                )}
              </Stack>

              <Divider sx={{ my: 2 }} />
              <Stack direction="row" spacing={1}>
                <Button fullWidth variant="outlined" startIcon={<ShareIcon />} onClick={() => void handleShare()} sx={{ fontWeight: 700 }}>
                  Share Trip
                </Button>
                <Button fullWidth variant="outlined" color="error" component="a" href="tel:112" startIcon={<SosIcon />} sx={{ fontWeight: 700 }}>
                  SOS (112)
                </Button>
              </Stack>
            </Card>
          ) : ride.status === 'searching_driver' ? (
            <Card sx={{ p: 2.5, textAlign: 'center' }}>
              <CircularProgress size={26} color="secondary" sx={{ mb: 1 }} />
              <Typography fontWeight={800}>Finding the nearest ODOO Taxi driver…</Typography>
              <Typography variant="caption" color="text.secondary">This updates automatically every few seconds.</Typography>
            </Card>
          ) : null}

          <Card sx={{ p: 2.5 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" fontWeight={800} color="#059669">PICKUP</Typography>
                <Typography variant="body2" fontWeight={700}>{ride.pickupLocation?.line1}</Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" fontWeight={800} color="#EA580C">DROP</Typography>
                <Typography variant="body2" fontWeight={700}>{ride.dropLocation?.line1}</Typography>
              </Grid>
            </Grid>
            {canCancel && (
              <>
                <Divider sx={{ my: 2 }} />
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="caption" color="text.secondary">
                    Payment: <strong>{String(ride.paymentStatus || '').toUpperCase()}</strong>
                  </Typography>
                  <Button size="small" color="error" variant="outlined" startIcon={<CancelIcon />} disabled={busy} onClick={() => void handleCancel()}>
                    Cancel Ride
                  </Button>
                </Stack>
              </>
            )}
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};
