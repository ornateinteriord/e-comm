import React, { useEffect, useState } from 'react';
import { Link as RouterLink, Navigate, useParams } from 'react-router';
import {
  Alert,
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
  LocalShipping as TruckIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { launchVayGoRazorpayCheckout } from '@/utils/razorpay';

const STEPS = ['Confirmed', 'Assigned', 'Accepted', 'Picked Up', 'In Transit', 'Delivered'];

function getStepIndex(status?: string): number {
  switch (status) {
    case 'searching_rider':
      return 0;
    case 'rider_assigned':
      return 1;
    case 'rider_accepted':
    case 'arrived_pickup':
      return 2;
    case 'picked_up':
      return 3;
    case 'in_transit':
    case 'arrived_drop':
      return 4;
    case 'delivered':
      return 5;
    default:
      return 0;
  }
}

export const OrderTrackPage: React.FC = () => {
  const { id } = useParams();
  const { role, user } = useAuthStore();
  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadOrder = async () => {
    if (!id) return;
    try {
      const resp = await api.get(`/carrier/orders/${id}`);
      setOrder(resp.data?.data);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrder();
    const timer = window.setInterval(() => void loadOrder(), 12_000);
    return () => window.clearInterval(timer);
  }, [id]);

  if (role !== 'customer') return <Navigate to="/login" replace />;

  const handleCancel = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await api.post(`/carrier/orders/${order.id || order._id}/cancel`, { reason: 'Cancelled by customer' });
      await loadOrder();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await launchVayGoRazorpayCheckout({
        booking: order,
        userEmail: user?.email,
        onSuccess: async () => {
          await loadOrder();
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

  if (loading) {
    return (
      <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>
    );
  }

  if (!order) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error || 'Order not found.'}</Alert>
        <Button component={RouterLink} to="/orders" variant="contained">Back to Orders</Button>
      </Container>
    );
  }

  const riderLoc = order.activeAssignment?.lastKnownLocation || order.deliveryDetails?.lastKnownLocation;
  const driverName = order.activeAssignment?.partnerName || order.deliveryDetails?.partnerName;
  const driverPhone = order.activeAssignment?.partnerPhone || order.deliveryDetails?.partnerPhone;
  const vehicleNo = order.activeAssignment?.vehicleNumber || order.deliveryDetails?.vehicleNumber;
  const canCancel = ['payment_pending', 'searching_rider', 'rider_assigned', 'rider_accepted', 'arrived_pickup'].includes(order.status);

  return (
    <Box sx={{ bgcolor: '#F9FAFB', minHeight: 'calc(100vh - 64px)', pb: { xs: 10, md: 6 } }}>
      <Box sx={{ height: { xs: 280, md: 360 } }}>
        <MapLibreRouteMap
          pickup={order.pickupLocation}
          drop={order.dropLocation}
          riderLocation={riderLoc}
          height="100%"
        />
      </Box>

      <Container maxWidth="md" sx={{ mt: -3, position: 'relative', zIndex: 5 }}>
        <Stack spacing={2}>
          <Card sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Button component={RouterLink} to="/orders" size="small" color="inherit" sx={{ minWidth: 32, px: 0.5 }}>
                  <BackIcon fontSize="small" />
                </Button>
                <Box>
                  <Typography variant="h6" fontWeight={800}>#{order.bookingCode}</Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    {order.vehicleLabel} · {order.distanceKm} km · ₹{Math.round((order.pricing?.grandTotalPaise || 0) / 100)}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip
                  size="small"
                  color={order.status === 'delivered' ? 'success' : order.status === 'cancelled' ? 'error' : 'secondary'}
                  label={String(order.status || '').replace(/_/g, ' ')}
                  sx={{ fontWeight: 800, textTransform: 'capitalize' }}
                />
                <Button size="small" variant="outlined" onClick={() => void loadOrder()} sx={{ minWidth: 36, px: 1 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>

            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

            {order.status === 'payment_pending' && (
              <Alert
                severity="warning"
                sx={{ mt: 2, borderRadius: 2 }}
                action={
                  <Button size="small" variant="contained" color="secondary" disabled={busy} onClick={() => void handleRetryPayment()}>
                    Pay Now
                  </Button>
                }
              >
                Prepaid payment pending. Complete payment to assign a VayGo partner.
              </Alert>
            )}

            {order.status !== 'cancelled' && order.status !== 'payment_pending' && (
              <Box sx={{ mt: 3, overflowX: 'auto' }}>
                <Stepper activeStep={getStepIndex(order.status)} alternativeLabel sx={{ minWidth: 420 }}>
                  {STEPS.map((label) => (
                    <Step key={label}>
                      <StepLabel>{label}</StepLabel>
                    </Step>
                  ))}
                </Stepper>
              </Box>
            )}

            {order.pickupOtp && !order.pickupOtpVerified && order.status !== 'cancelled' && order.status !== 'payment_pending' && (
              <Box sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: '#111827', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box>
                  <Typography variant="caption" sx={{ color: '#9CA3AF', fontWeight: 700, letterSpacing: '0.06em' }}>
                    PICKUP HANDOVER OTP
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#E5E7EB' }}>
                    Share this 4-digit code with your driver at pickup.
                  </Typography>
                </Box>
                <Typography variant="h4" fontWeight={900} sx={{ letterSpacing: '0.18em', color: '#FCA5A5' }}>
                  {order.pickupOtp}
                </Typography>
              </Box>
            )}
          </Card>

          {driverName && (
            <Card sx={{ p: 2.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ width: 44, height: 44, borderRadius: '12px', bgcolor: '#FEF2F2', color: '#DC2626', display: 'grid', placeItems: 'center' }}>
                    <TruckIcon />
                  </Box>
                  <Box>
                    <Typography fontWeight={800}>{driverName}</Typography>
                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                      {order.vehicleLabel} {vehicleNo ? `· ${vehicleNo}` : ''}
                    </Typography>
                  </Box>
                </Stack>
                {driverPhone && (
                  <Button
                    component="a"
                    href={`tel:${driverPhone}`}
                    variant="contained"
                    startIcon={<CallIcon />}
                    sx={{ fontWeight: 800 }}
                  >
                    Call
                  </Button>
                )}
              </Stack>
            </Card>
          )}

          <Card sx={{ p: 2.5 }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" fontWeight={800} color="#059669">PICKUP</Typography>
                <Typography variant="body2" fontWeight={700}>{order.pickupLocation?.line1}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {order.pickupLocation?.city} · {order.pickupLocation?.pincode}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" fontWeight={800} color="#DC2626">DROP</Typography>
                <Typography variant="body2" fontWeight={700}>{order.dropLocation?.line1}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {order.dropLocation?.city} · {order.dropLocation?.pincode}
                </Typography>
              </Grid>
            </Grid>
            <Divider sx={{ my: 2 }} />
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="body2" color="text.secondary">
                Payment: <strong>{String(order.paymentStatus || '').toUpperCase()}</strong> ({order.paymentMethod})
              </Typography>
              {canCancel && (
                <Button
                  size="small"
                  color="error"
                  variant="outlined"
                  startIcon={<CancelIcon />}
                  disabled={busy}
                  onClick={() => void handleCancel()}
                >
                  Cancel Booking
                </Button>
              )}
            </Stack>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};
