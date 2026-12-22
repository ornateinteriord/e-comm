import React, { useState } from 'react';
import { Link as RouterLink, Navigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  CheckCircle as VerifiedIcon,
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
  const queryClient = useQueryClient();
  const { role, user } = useAuthStore();
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<any | null>({
    queryKey: ['vaygo-order-detail', id],
    queryFn: async () => {
      const resp = await api.get(`/carrier/orders/${id}`);
      return resp.data?.data || null;
    },
    enabled: role === 'customer' && Boolean(id),
    refetchInterval: 8_000,
    placeholderData: (prev: any) => prev,
  });

  if (role !== 'customer') return <Navigate to="/login" replace />;

  const handleCancel = async () => {
    if (!order) return;
    setBusy(true);
    setActionError('');
    try {
      await api.post(`/carrier/orders/${order.id || order._id}/cancel`, { reason: 'Cancelled by customer' });
      void queryClient.invalidateQueries({ queryKey: ['vaygo-order-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['vaygo-orders'] });
    } catch (err) {
      setActionError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!order) return;
    setBusy(true);
    setActionError('');
    try {
      await launchVayGoRazorpayCheckout({
        booking: order,
        userEmail: user?.email,
        onSuccess: async () => {
          void queryClient.invalidateQueries({ queryKey: ['vaygo-order-detail', id] });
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

  if (isLoading) {
    return (
      <Box sx={{ py: 12, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>
    );
  }

  if (!order) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {isError ? getApiErrorMessage(error) : 'Order not found.'}
        </Alert>
        <Button component={RouterLink} to="/orders" variant="contained">Back to Orders</Button>
      </Container>
    );
  }

  const riderLoc = order.activeAssignment?.lastKnownLocation || order.deliveryDetails?.lastKnownLocation;
  const driverName = order.activeAssignment?.partnerName || order.deliveryDetails?.partnerName;
  const driverPhone = order.activeAssignment?.partnerPhone || order.deliveryDetails?.partnerPhone;
  const vehicleNo = order.activeAssignment?.vehicleNumber || order.deliveryDetails?.vehicleNumber;
  const canCancel = ['payment_pending', 'searching_rider', 'rider_assigned', 'rider_accepted', 'arrived_pickup'].includes(order.status);
  const deliveryOtp = order.deliveryOtp || order.activeAssignment?.deliveryOtp;
  const podPhoto = order.activeAssignment?.podPhotoUrl || order.deliveryDetails?.podPhotoUrl;
  const podRecipient = order.activeAssignment?.podRecipientName || order.deliveryDetails?.podRecipientName;

  return (
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: 'calc(100vh - 64px)', pb: { xs: 10, md: 6 } }}>
      <Box sx={{ height: { xs: 270, md: 360 } }}>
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
                  <Typography variant="h6" fontWeight={800} className="tnum">#{order.bookingCode}</Typography>
                  <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={600}>
                    {order.vehicleLabel} · {order.distanceKm} km · ₹{Math.round((order.pricing?.grandTotalPaise || 0) / 100)}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip
                  size="small"
                  color={order.status === 'delivered' ? 'success' : order.status === 'cancelled' || order.status === 'failed' ? 'error' : 'secondary'}
                  label={String(order.status || '').replace(/_/g, ' ')}
                  sx={{ fontWeight: 800, textTransform: 'capitalize' }}
                />
                <Button size="small" variant="outlined" onClick={() => void refetch()} sx={{ minWidth: 36, px: 1 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>

            {actionError && <Alert severity="error" sx={{ mt: 2 }}>{actionError}</Alert>}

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
              <Box sx={{ mt: 2.5, p: 2, borderRadius: 2.5, bgcolor: '#0F172A', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: '#94A3B8', fontWeight: 800, letterSpacing: '0.06em' }}>
                    STEP 1 · PICKUP HANDOVER OTP
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#E2E8F0', fontSize: '0.82rem' }}>
                    Share this code with your VayGo partner when they arrive at pickup.
                  </Typography>
                </Box>
                <Typography variant="h4" fontWeight={900} className="tnum" sx={{ letterSpacing: '0.18em', color: '#FCA5A5', flexShrink: 0 }}>
                  {order.pickupOtp}
                </Typography>
              </Box>
            )}

            {deliveryOtp && ['picked_up', 'in_transit', 'arrived_drop'].includes(order.status) && (
              <Box sx={{ mt: 2.5, p: 2, borderRadius: 2.5, bgcolor: '#064E3B', color: '#FFFFFF', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: '#6EE7B7', fontWeight: 800, letterSpacing: '0.06em' }}>
                    STEP 2 · DELIVERY COMPLETION OTP
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#D1FAE5', fontSize: '0.82rem' }}>
                    Share this 4-digit OTP with your partner only upon safe delivery at drop.
                  </Typography>
                </Box>
                <Typography variant="h4" fontWeight={900} className="tnum" sx={{ letterSpacing: '0.18em', color: '#FFFFFF', flexShrink: 0 }}>
                  {deliveryOtp}
                </Typography>
              </Box>
            )}
          </Card>

          {order.status === 'delivered' && (
            <Card sx={{ p: 2.5, borderColor: '#A7F3D0', bgcolor: '#ECFDF5' }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <VerifiedIcon sx={{ color: '#059669' }} />
                <Typography fontWeight={800} color="#065F46">Delivered &amp; Proof Verified</Typography>
              </Stack>
              <Typography variant="body2" color="#047857">
                Received by <strong>{podRecipient || order.dropLocation?.name || 'Receiver'}</strong>
                {order.deliveredAt ? ` on ${new Date(order.deliveredAt).toLocaleString('en-IN')}` : ''}.
              </Typography>
              {podPhoto && (
                <Box component="img" src={podPhoto} alt="Proof of delivery" sx={{ mt: 1.5, maxHeight: 180, borderRadius: 2, border: '1px solid #A7F3D0' }} />
              )}
            </Card>
          )}

          {driverName ? (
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
                  <Button component="a" href={`tel:${driverPhone}`} variant="contained" startIcon={<CallIcon />} sx={{ fontWeight: 800 }}>
                    Call
                  </Button>
                )}
              </Stack>
            </Card>
          ) : order.status === 'searching_rider' ? (
            <Card sx={{ p: 2.5, textAlign: 'center' }}>
              <CircularProgress size={26} color="secondary" sx={{ mb: 1 }} />
              <Typography fontWeight={800}>Searching for the nearest VayGo partner…</Typography>
              <Typography variant="caption" color="text.secondary">Updates automatically every few seconds.</Typography>
            </Card>
          ) : null}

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
                <Button size="small" color="error" variant="outlined" startIcon={<CancelIcon />} disabled={busy} onClick={() => void handleCancel()}>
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
