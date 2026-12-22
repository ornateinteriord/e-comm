import React, { useState } from 'react';
import { Link as RouterLink, Navigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  Step,
  StepLabel,
  Stepper,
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

const RIDE_STEPS = ['Searching', 'Assigned', 'Arriving', 'On Ride', 'Completed'];

function getRideStepIndex(status?: string): number {
  switch (status) {
    case 'searching_driver':
      return 0;
    case 'driver_assigned':
      return 1;
    case 'driver_accepted':
    case 'arrived_pickup':
      return 2;
    case 'in_progress':
      return 3;
    case 'completed':
      return 4;
    default:
      return 0;
  }
}

export const RideTrackPage: React.FC = () => {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { role } = useAuthStore();
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const {
    data: ride,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<any | null>({
    queryKey: ['odo-ride-detail', id],
    queryFn: async () => {
      const resp = await api.get(`/taxi/rides/${id}`);
      return resp.data?.data || null;
    },
    enabled: role === 'customer' && Boolean(id),
    refetchInterval: 8_000,
    placeholderData: (prev: any) => prev,
  });

  if (role !== 'customer') return <Navigate to="/login" replace />;

  const handleCancel = async () => {
    if (!ride) return;
    setBusy(true);
    setActionError('');
    try {
      await api.post(`/taxi/rides/${ride.id || ride._id}/cancel`, { reason: 'Cancelled by passenger' });
      void queryClient.invalidateQueries({ queryKey: ['odo-ride-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['odo-rides'] });
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryPay = async () => {
    if (!ride) return;
    setBusy(true);
    setActionError('');
    try {
      await launchTaxiRazorpayCheckout({
        ride,
        onSuccess: async () => {
          void queryClient.invalidateQueries({ queryKey: ['odo-ride-detail', id] });
          setBusy(false);
        },
        onError: (msg) => {
          setActionError(msg);
          setBusy(false);
        },
        onDismiss: () => setBusy(false),
      });
    } catch (err) {
      setActionError(getApiErrorMessage(err));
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

  if (isLoading) return <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>;
  if (!ride) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{isError ? getApiErrorMessage(error) : 'Ride not found.'}</Alert>
        <Button component={RouterLink} to="/rides" variant="contained">Back to Rides</Button>
      </Container>
    );
  }

  const canCancel = ['payment_pending', 'searching_driver', 'driver_assigned', 'driver_accepted', 'arrived_pickup'].includes(ride.status);
  const driver = ride.driverDetails;

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', pb: { xs: 10, md: 6 } }}>
      <Box sx={{ height: { xs: 270, md: 360 } }}>
        <MapLibreRouteMap
          pickup={ride.pickupLocation}
          drop={ride.dropLocation}
          driverLocation={driver?.lastKnownLocation}
          height="100%"
        />
      </Box>

      <Container maxWidth="sm" sx={{ mt: -3, position: 'relative', zIndex: 5 }}>
        <Stack spacing={2}>
          <Card sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Button component={RouterLink} to="/rides" size="small" color="inherit" sx={{ minWidth: 32, px: 0.5 }}>
                  <BackIcon fontSize="small" />
                </Button>
                <Box>
                  <Typography variant="h6" fontWeight={800} className="tnum">#{ride.rideCode}</Typography>
                  <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={600}>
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
                <Button size="small" variant="outlined" onClick={() => void refetch()} sx={{ minWidth: 34, px: 0.75 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>

            {actionError && <Alert severity="error" sx={{ mt: 2 }}>{actionError}</Alert>}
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

            {ride.status !== 'cancelled' && ride.status !== 'payment_pending' && (
              <Box sx={{ mt: 2.5, overflowX: 'auto' }}>
                <Stepper activeStep={getRideStepIndex(ride.status)} alternativeLabel sx={{ minWidth: 340 }}>
                  {RIDE_STEPS.map((label) => (
                    <Step key={label}>
                      <StepLabel>{label}</StepLabel>
                    </Step>
                  ))}
                </Stepper>
              </Box>
            )}

            {ride.startOtp && !ride.startOtpVerified && ride.status !== 'cancelled' && ride.status !== 'payment_pending' && (
              <Box sx={{ mt: 2.5, p: 2, borderRadius: 2.5, bgcolor: '#0B0D0E', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: '#9CA3AF', fontWeight: 800, letterSpacing: '0.06em' }}>
                    START-RIDE OTP
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#E5E7EB', fontSize: '0.82rem' }}>
                    Share this 4-digit code with your driver at pickup to start the ride.
                  </Typography>
                </Box>
                <Typography variant="h4" fontWeight={900} className="tnum" sx={{ letterSpacing: '0.18em', color: '#FF8509', flexShrink: 0 }}>
                  {ride.startOtp}
                </Typography>
              </Box>
            )}
          </Card>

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
                      <Typography variant="caption" className="tnum" fontWeight={700}>{(driver.rating ?? 5).toFixed(1)}</Typography>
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
                <Button fullWidth variant="outlined" startIcon={<ShareIcon />} onClick={() => void handleShare()}>
                  Share Trip
                </Button>
                <Button fullWidth variant="outlined" color="error" component="a" href="tel:112" startIcon={<SosIcon />}>
                  SOS (112)
                </Button>
              </Stack>
            </Card>
          ) : ride.status === 'searching_driver' ? (
            <Card sx={{ p: 2.5, textAlign: 'center' }}>
              <CircularProgress size={26} color="secondary" sx={{ mb: 1 }} />
              <Typography fontWeight={800}>Finding the nearest ODOO Taxi driver…</Typography>
              <Typography variant="caption" color="text.secondary">Updates automatically every few seconds.</Typography>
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
