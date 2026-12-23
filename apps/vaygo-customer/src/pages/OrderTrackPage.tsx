import React, { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  CheckCircle as DoneIcon,
  Close as CancelIcon,
  Lock as PayIcon,
  Phone as PhoneIcon,
  Refresh as RefreshIcon,
  Share as ShareIcon,
  VerifiedUser as ShieldIcon,
} from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { launchVayGoRazorpayCheckout } from '@/utils/razorpay';

const MILESTONES = [
  { key: 'payment_pending', label: 'Payment Pending', sub: 'Complete prepaid checkout to dispatch' },
  { key: 'searching_rider', label: 'Finding Partner', sub: 'Scanning nearest verified VayGo fleet' },
  { key: 'partner_assigned', label: 'Partner Assigned', sub: 'Driver is heading to your pickup point' },
  { key: 'arrived_pickup', label: 'At Pickup', sub: 'Verify rider’s 4-digit Pickup OTP to start' },
  { key: 'picked_up', label: 'Cargo Loaded', sub: 'Dispatch verified · heading to destination' },
  { key: 'in_transit', label: 'In Transit', sub: 'On the way to drop location' },
  { key: 'arrived_drop', label: 'At Drop', sub: 'Share Delivery OTP after unloading check' },
  { key: 'delivered', label: 'Delivered', sub: 'POD completed & trip settled' },
];

const statusRank = (s: string) => {
  const idx = MILESTONES.findIndex((m) => m.key === s);
  return idx === -1 ? 0 : idx;
};

const rupees = (paise?: number) => `₹${Math.round((paise || 0) / 100)}`;

export const OrderTrackPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role, user } = useAuthStore();

  const [pickupOtp, setPickupOtp] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<any>({
    queryKey: ['vaygo-order', id],
    queryFn: async () => {
      const resp = await api.get(`/carrier/orders/${id}`);
      return resp.data?.data;
    },
    enabled: role === 'customer' && Boolean(id),
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      return st === 'delivered' || st === 'cancelled' || st === 'failed' ? false : 5000;
    },
  });

  if (role !== 'customer') return <Navigate to="/login" replace />;

  if (isLoading) {
    return (
      <Box sx={{ py: 12, textAlign: 'center' }}>
        <CircularProgress color="secondary" />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Loading live shipment telemetry...
        </Typography>
      </Box>
    );
  }

  if (isError || !order) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {getApiErrorMessage(error, 'Could not load this booking.')}
        </Alert>
        <Button variant="outlined" onClick={() => navigate('/orders')}>
          Back to Bookings
        </Button>
      </Container>
    );
  }

  const assignment = order.activeAssignment;
  const partnerLoc = assignment?.lastKnownLocation || null;
  const currentRank = statusRank(order.status);
  const isTerminal = ['delivered', 'cancelled', 'failed'].includes(order.status);
  const canVerifyPickupOtp =
    ['partner_assigned', 'arrived_pickup'].includes(order.status) && !assignment?.pickupOtpVerified;
  const deliveryOtp = order.deliveryOtp || assignment?.deliveryOtp;
  const canCancel = ['payment_pending', 'searching_rider', 'partner_assigned', 'arrived_pickup'].includes(
    order.status,
  );

  const handlePayNow = async () => {
    setActionBusy(true);
    setActionMsg(null);
    try {
      await launchVayGoRazorpayCheckout({
        booking: order,
        userEmail: user?.email,
        onSuccess: async () => {
          setActionBusy(false);
          await qc.invalidateQueries({ queryKey: ['vaygo-order', id] });
          await refetch();
        },
        onError: (msg) => {
          setActionBusy(false);
          setActionMsg({ type: 'error', text: msg });
        },
        onDismiss: () => setActionBusy(false),
      });
    } catch (err) {
      setActionBusy(false);
      setActionMsg({ type: 'error', text: getApiErrorMessage(err) });
    }
  };

  const handleVerifyPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pickupOtp.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setActionMsg({ type: 'error', text: 'Enter the 4-digit Pickup OTP shown on your rider’s phone.' });
      return;
    }
    setActionBusy(true);
    setActionMsg(null);
    try {
      await api.post(`/carrier/orders/${id}/verify-pickup-otp`, { otp: clean });
      setPickupOtp('');
      setActionMsg({ type: 'success', text: 'Pickup OTP verified! Rider can now begin transit.' });
      await refetch();
    } catch (err) {
      setActionMsg({ type: 'error', text: getApiErrorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelOrder = async () => {
    setActionBusy(true);
    setActionMsg(null);
    try {
      await api.post(`/carrier/orders/${id}/cancel`, { reason: 'Cancelled by customer' });
      setActionMsg({ type: 'success', text: 'Booking cancelled. Any prepaid amount will be refunded.' });
      await refetch();
    } catch (err) {
      setActionMsg({ type: 'error', text: getApiErrorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const handleShareTrip = async () => {
    const shareText = `Track my VayGo cargo #${order.bookingCode} (${order.vehicleLabel}): ${window.location.href}`;
    if (navigator.share) {
      await navigator.share({ title: `VayGo #${order.bookingCode}`, text: shareText, url: window.location.href }).catch(() => undefined);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText).catch(() => undefined);
      setActionMsg({ type: 'success', text: 'Live tracking link copied to clipboard.' });
    }
  };

  const visibleMilestones = MILESTONES.filter(
    (m) => m.key !== 'payment_pending' || order.status === 'payment_pending',
  );

  return (
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: 'calc(100dvh - 58px)', pb: { xs: 10, md: 6 } }}>
      {/* Full-bleed Live Telemetry Map */}
      <Box sx={{ position: 'relative', height: { xs: '44vh', md: '48vh' }, minHeight: 290 }}>
        <MapLibreRouteMap
          pickup={order.pickupLocation}
          drop={order.dropLocation}
          riderLocation={partnerLoc}
          height="100%"
          borderRadius={0}
        />

        {/* Floating Top Overlay Controls */}
        <Box
          sx={{
            position: 'absolute',
            top: 14,
            left: 14,
            right: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            pointerEvents: 'none',
          }}
        >
          <IconButton
            onClick={() => navigate('/orders')}
            sx={{
              pointerEvents: 'auto',
              bgcolor: 'rgba(255,255,255,0.95)',
              boxShadow: '0 6px 16px rgba(15,23,42,0.18)',
              '&:hover': { bgcolor: '#FFFFFF' },
            }}
          >
            <BackIcon sx={{ color: '#0F172A' }} />
          </IconButton>

          <Stack direction="row" spacing={1} sx={{ pointerEvents: 'auto' }}>
            <Chip
              label={`#${order.bookingCode}`}
              className="tnum"
              sx={{
                bgcolor: 'rgba(15,23,42,0.92)',
                color: '#FFFFFF',
                fontWeight: 900,
                boxShadow: '0 6px 16px rgba(15,23,42,0.2)',
              }}
            />
            <IconButton
              size="small"
              onClick={() => void refetch()}
              sx={{
                bgcolor: 'rgba(255,255,255,0.95)',
                boxShadow: '0 6px 16px rgba(15,23,42,0.18)',
                '&:hover': { bgcolor: '#FFFFFF' },
              }}
            >
              <RefreshIcon sx={{ fontSize: 18, color: '#0F172A' }} />
            </IconButton>
          </Stack>
        </Box>
      </Box>

      {/* Overlapping Studio Bottom Sheet */}
      <Container maxWidth="md" sx={{ position: 'relative', zIndex: 10, mt: -3, px: { xs: 0, sm: 2 } }}>
        <Box
          sx={{
            bgcolor: '#FFFFFF',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderRadius: { sm: 4 },
            border: '1px solid #E2E8F0',
            boxShadow: '0 -10px 30px -15px rgba(15,23,42,0.2)',
            p: { xs: 2.25, sm: 3 },
          }}
        >
          <Box sx={{ width: 38, height: 4, borderRadius: 99, bgcolor: '#CBD5E1', mx: 'auto', mb: 2, display: { sm: 'none' } }} />

          <Stack spacing={2.25}>
            {/* Status Headline & Price */}
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1.5}>
              <Box>
                <Chip
                  size="small"
                  color={
                    order.status === 'delivered'
                      ? 'success'
                      : order.status === 'cancelled' || order.status === 'failed'
                        ? 'error'
                        : 'secondary'
                  }
                  label={String(order.status || '').replace(/_/g, ' ').toUpperCase()}
                  sx={{ fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em', mb: 0.75 }}
                />
                <Typography variant="h6" fontWeight={900} color="#0F172A">
                  {order.vehicleLabel} · {order.distanceKm} km
                </Typography>
              </Box>
              <Box textAlign="right">
                <Typography variant="h6" fontWeight={900} className="tnum" color="#DC2626">
                  {rupees(order.pricing?.grandTotalPaise)}
                </Typography>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  {order.paymentStatus === 'paid' ? 'Prepaid · Paid' : String(order.paymentStatus || 'pending')}
                </Typography>
              </Box>
            </Stack>

            {actionMsg && (
              <Alert severity={actionMsg.type} onClose={() => setActionMsg(null)}>
                {actionMsg.text}
              </Alert>
            )}

            {/* Payment Pending Action Banner */}
            {order.status === 'payment_pending' && (
              <Box sx={{ p: 2, borderRadius: 3, bgcolor: '#FEF2F2', border: '1px solid #FECACA' }}>
                <Typography variant="subtitle2" fontWeight={800} color="#991B1B" sx={{ mb: 0.5 }}>
                  Prepaid Payment Required
                </Typography>
                <Typography variant="caption" color="#7F1D1D" display="block" sx={{ mb: 1.5 }}>
                  Finish Razorpay checkout to dispatch the nearest VayGo partner immediately.
                </Typography>
                <Button
                  fullWidth
                  variant="contained"
                  color="secondary"
                  disabled={actionBusy}
                  startIcon={<PayIcon />}
                  onClick={handlePayNow}
                  sx={{ fontWeight: 900 }}
                >
                  Pay {rupees(order.pricing?.grandTotalPaise)} via Razorpay
                </Button>
              </Box>
            )}

            {/* Searching Radar Pulse Card */}
            {order.status === 'searching_rider' && (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 3,
                  bgcolor: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.75,
                }}
              >
                <CircularProgress size={26} sx={{ color: '#D97706', flexShrink: 0 }} />
                <Box>
                  <Typography variant="subtitle2" fontWeight={800} color="#92400E">
                    Matching Nearby VayGo Partner...
                  </Typography>
                  <Typography variant="caption" color="#78350F">
                    Notifying active {order.vehicleLabel} partners near your pickup. Auto-refreshing every 5s.
                  </Typography>
                </Box>
              </Box>
            )}

            {/* Signature OTP Boxes: Pickup Verification OR Delivery Handshake */}
            {canVerifyPickupOtp && (
              <Box
                component="form"
                onSubmit={handleVerifyPickupOtp}
                sx={{ p: 2, borderRadius: 3, bgcolor: '#ECFDF5', border: '1px solid #A7F3D0' }}
              >
                <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 0.5 }}>
                  <ShieldIcon sx={{ fontSize: 17, color: '#059669' }} />
                  <Typography variant="subtitle2" fontWeight={900} color="#065F46">
                    Verify Partner’s Pickup OTP
                  </Typography>
                </Stack>
                <Typography variant="caption" color="#047857" display="block" sx={{ mb: 1.25 }}>
                  Ask your assigned partner for their 4-digit Pickup PIN when they arrive to unlock dispatch.
                </Typography>
                <Stack direction="row" spacing={1}>
                  <TextField
                    size="small"
                    placeholder="4-digit PIN"
                    value={pickupOtp}
                    onChange={(e) => setPickupOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    inputProps={{
                      maxLength: 4,
                      style: { textAlign: 'center', fontWeight: 900, letterSpacing: '0.35em', fontSize: '1.1rem' },
                    }}
                    sx={{ width: 150, bgcolor: '#FFFFFF' }}
                  />
                  <Button type="submit" variant="contained" color="success" disabled={actionBusy} sx={{ fontWeight: 900, flex: 1 }}>
                    Verify Pickup
                  </Button>
                </Stack>
              </Box>
            )}

            {deliveryOtp && (
              <Box sx={{ p: 2, borderRadius: 3, bgcolor: '#0F172A', color: '#FFFFFF' }}>
                <Typography variant="caption" fontWeight={800} sx={{ letterSpacing: '0.06em', color: '#CBD5E1', display: 'block', mb: 1 }}>
                  DELIVERY HANDSHAKE PIN · SHARE ONLY AT DROP
                </Typography>
                <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
                  <Stack direction="row" spacing={1}>
                    {String(deliveryOtp)
                      .slice(0, 4)
                      .split('')
                      .map((digit, i) => (
                        <Box
                          key={i}
                          className="tnum"
                          sx={{
                            width: 44,
                            height: 48,
                            borderRadius: 2,
                            bgcolor: '#1E293B',
                            border: '1px solid #334155',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.35rem',
                            fontWeight: 900,
                            color: '#FFFFFF',
                          }}
                        >
                          {digit}
                        </Box>
                      ))}
                  </Stack>
                  <Typography variant="caption" sx={{ color: '#94A3B8', maxWidth: 160, textAlign: 'right' }}>
                    Give this PIN to your driver after cargo inspection.
                  </Typography>
                </Stack>
              </Box>
            )}

            {/* Assigned Partner Card */}
            {assignment?.partnerName && (
              <Box sx={{ p: 1.75, borderRadius: 3, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5}>
                  <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                    <Avatar sx={{ width: 46, height: 46, bgcolor: '#0F172A', fontWeight: 900 }}>
                      {assignment.partnerName.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={800} noWrap>{assignment.partnerName}</Typography>
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.25 }}>
                        <Box
                          component="span"
                          sx={{
                            px: 1,
                            py: 0.2,
                            borderRadius: 1,
                            bgcolor: '#0F172A',
                            color: '#FFFFFF',
                            fontSize: '0.72rem',
                            fontWeight: 900,
                            letterSpacing: '0.06em',
                          }}
                        >
                          {assignment.vehicleNumber || 'FLEET'}
                        </Box>
                        <Typography variant="caption" color="text.secondary" fontWeight={700}>
                          {assignment.vehicleType}
                        </Typography>
                      </Stack>
                    </Box>
                  </Stack>

                  <Stack direction="row" spacing={1}>
                    {assignment.partnerPhone && (
                      <IconButton
                        component="a"
                        href={`tel:${assignment.partnerPhone}`}
                        sx={{ bgcolor: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}
                      >
                        <PhoneIcon fontSize="small" />
                      </IconButton>
                    )}
                    <IconButton
                      onClick={handleShareTrip}
                      sx={{ bgcolor: '#FFFFFF', color: '#0F172A', border: '1px solid #E2E8F0' }}
                    >
                      <ShareIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
              </Box>
            )}

            {/* Vertical Compact Milestone Timeline (Mobile-safe replacement for horizontal Stepper) */}
            <Box>
              <Typography variant="caption" fontWeight={800} color="text.secondary" display="block" sx={{ mb: 1.25 }}>
                TRIP PROGRESS
              </Typography>
              <Stack spacing={0}>
                {visibleMilestones.map((m, i) => {
                  const mRank = statusRank(m.key);
                  const done = currentRank > mRank || order.status === 'delivered';
                  const active = order.status === m.key && order.status !== 'delivered';
                  const isLast = i === visibleMilestones.length - 1;
                  return (
                    <Stack key={m.key} direction="row" spacing={1.5} alignItems="flex-start">
                      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 20 }}>
                        {done ? (
                          <DoneIcon sx={{ fontSize: 18, color: '#059669' }} />
                        ) : (
                          <Box
                            sx={{
                              width: active ? 14 : 10,
                              height: active ? 14 : 10,
                              my: active ? 0.25 : 0.5,
                              borderRadius: '50%',
                              bgcolor: active ? '#DC2626' : '#CBD5E1',
                              boxShadow: active ? '0 0 0 4px rgba(220,38,38,0.18)' : 'none',
                            }}
                          />
                        )}
                        {!isLast && (
                          <Box sx={{ width: 2, height: 22, bgcolor: done ? '#A7F3D0' : '#E2E8F0', my: 0.25 }} />
                        )}
                      </Box>
                      <Box sx={{ pb: isLast ? 0 : 1 }}>
                        <Typography
                          variant="body2"
                          fontWeight={active || done ? 800 : 600}
                          color={active ? '#DC2626' : done ? '#0F172A' : '#94A3B8'}
                          sx={{ lineHeight: 1.2 }}
                        >
                          {m.label}
                        </Typography>
                        {active && (
                          <Typography variant="caption" color="text.secondary">
                            {m.sub}
                          </Typography>
                        )}
                      </Box>
                    </Stack>
                  );
                })}
              </Stack>
            </Box>

            <Divider />

            {/* Route & Proof Summary */}
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                PICKUP: <strong style={{ color: '#0F172A' }}>{order.pickupLocation?.line1}, {order.pickupLocation?.city}</strong>
              </Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                DROP: <strong style={{ color: '#0F172A' }}>{order.dropLocation?.line1}, {order.dropLocation?.city}</strong>
              </Typography>
            </Stack>

            {canCancel && !isTerminal && (
              <Button
                variant="outlined"
                color="error"
                size="small"
                disabled={actionBusy}
                startIcon={<CancelIcon />}
                onClick={handleCancelOrder}
                sx={{ alignSelf: 'flex-start', fontWeight: 800 }}
              >
                Cancel Booking
              </Button>
            )}
          </Stack>
        </Box>
      </Container>
    </Box>
  );
};
