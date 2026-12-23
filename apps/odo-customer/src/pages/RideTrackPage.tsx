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
  Star as StarIcon,
} from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { launchTaxiRazorpayCheckout } from '@/utils/razorpay';

const RIDE_MILESTONES = [
  { key: 'payment_pending', label: 'Payment Pending', sub: 'Finish prepaid checkout to find your cab' },
  { key: 'searching_driver', label: 'Finding Driver', sub: 'Broadcasting to nearest available drivers' },
  { key: 'driver_assigned', label: 'Driver Assigned', sub: 'Waiting for driver confirmation' },
  { key: 'driver_accepted', label: 'On the Way', sub: 'Driver is heading to your pickup point' },
  { key: 'arrived_pickup', label: 'Driver Arrived', sub: 'Share your 4-digit Start PIN to begin trip' },
  { key: 'in_progress', label: 'Ride in Progress', sub: 'Enjoy a safe trip to your destination' },
  { key: 'completed', label: 'Trip Completed', sub: 'Reached destination · Thank you for riding!' },
];

const rankOf = (s: string) => {
  const idx = RIDE_MILESTONES.findIndex((m) => m.key === s);
  return idx === -1 ? 0 : idx;
};

const rupees = (paise?: number) => `₹${Math.round((paise || 0) / 100)}`;

export const RideTrackPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role } = useAuthStore();

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const {
    data: ride,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<any>({
    queryKey: ['odo-ride', id],
    queryFn: async () => {
      const resp = await api.get(`/taxi/rides/${id}`);
      return resp.data?.data;
    },
    enabled: role === 'customer' && Boolean(id),
    refetchInterval: (q) => {
      const st = q.state.data?.status;
      return st === 'completed' || st === 'cancelled' ? false : 4000;
    },
  });

  if (role !== 'customer') return <Navigate to="/login" replace />;

  if (isLoading) {
    return (
      <Box sx={{ py: 12, textAlign: 'center' }}>
        <CircularProgress color="secondary" />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Connecting to live ride radar...
        </Typography>
      </Box>
    );
  }

  if (isError || !ride) {
    return (
      <Container maxWidth="sm" sx={{ py: 6 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {getApiErrorMessage(error, 'Could not load this ride.')}
        </Alert>
        <Button variant="outlined" onClick={() => navigate('/rides')}>
          Back to My Rides
        </Button>
      </Container>
    );
  }

  const driver = ride.driverDetails;
  const driverLoc =
    driver?.lastKnownLocation?.lat && driver?.lastKnownLocation?.lng
      ? driver.lastKnownLocation
      : driver?.currentLocation?.lat && driver?.currentLocation?.lng
        ? driver.currentLocation
        : null;
  const isTerminalRide = ['completed', 'cancelled'].includes(ride.status);
  const currentRank = rankOf(ride.status);
  const canCancel = [
    'payment_pending',
    'searching_driver',
    'driver_assigned',
    'driver_accepted',
    'arrived_pickup',
  ].includes(ride.status);

  const handlePayNow = async () => {
    setActionBusy(true);
    setActionMsg(null);
    try {
      await launchTaxiRazorpayCheckout({
        ride,
        onSuccess: async () => {
          setActionBusy(false);
          await qc.invalidateQueries({ queryKey: ['odo-ride', id] });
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

  const handleCancelRide = async () => {
    setActionBusy(true);
    setActionMsg(null);
    try {
      await api.post(`/taxi/rides/${id}/cancel`, { reason: 'Cancelled by passenger' });
      setActionMsg({ type: 'success', text: 'Ride cancelled. Prepaid fare refunded automatically.' });
      await refetch();
    } catch (err) {
      setActionMsg({ type: 'error', text: getApiErrorMessage(err) });
    } finally {
      setActionBusy(false);
    }
  };

  const handleShareRide = async () => {
    const rawOrigin = window.location.origin;
    const isLocalHost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawOrigin) || !rawOrigin.startsWith('http');
    const shareOrigin = isLocalHost ? 'https://www.odootaxi.com' : rawOrigin;
    const shareUrl = `${shareOrigin}${window.location.pathname}`;
    const shareText = `Track my ODOO Taxi #${ride.rideCode} (${ride.vehicleLabel}): ${shareUrl}`;
    if (navigator.share) {
      await navigator.share({ title: `ODOO Taxi #${ride.rideCode}`, text: shareText, url: shareUrl }).catch(() => undefined);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareText).catch(() => undefined);
      setActionMsg({ type: 'success', text: 'Live ride tracking link copied.' });
    }
  };

  const visibleMilestones = RIDE_MILESTONES.filter(
    (m) => m.key !== 'payment_pending' || ride.status === 'payment_pending',
  );

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100dvh - 58px)', pb: { xs: 10, md: 6 } }}>
      {/* Live Map Backdrop */}
      <Box sx={{ position: 'relative', height: { xs: '44vh', md: '48vh' }, minHeight: 290 }}>
        <MapLibreRouteMap
          pickup={ride.pickupLocation}
          drop={ride.dropLocation}
          driverLocation={driverLoc}
          height="100%"
          borderRadius={0}
        />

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
            onClick={() => navigate('/rides')}
            sx={{
              pointerEvents: 'auto',
              bgcolor: 'rgba(255,255,255,0.95)',
              boxShadow: '0 6px 16px rgba(11,13,14,0.18)',
              '&:hover': { bgcolor: '#FFFFFF' },
            }}
          >
            <BackIcon sx={{ color: '#0B0D0E' }} />
          </IconButton>

          <Stack direction="row" spacing={1} sx={{ pointerEvents: 'auto' }}>
            {driverLoc && !isTerminalRide && (
              <Chip
                size="small"
                label="● Driver Live"
                sx={{
                  bgcolor: 'rgba(16,185,129,0.95)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  boxShadow: '0 6px 16px rgba(5,150,105,0.28)',
                }}
              />
            )}
            <Chip
              label={`#${ride.rideCode}`}
              className="tnum"
              sx={{
                bgcolor: 'rgba(11,13,14,0.92)',
                color: '#FF8509',
                fontWeight: 900,
                boxShadow: '0 6px 16px rgba(11,13,14,0.22)',
              }}
            />
            <IconButton
              size="small"
              onClick={() => void refetch()}
              sx={{
                bgcolor: 'rgba(255,255,255,0.95)',
                boxShadow: '0 6px 16px rgba(11,13,14,0.18)',
                '&:hover': { bgcolor: '#FFFFFF' },
              }}
            >
              <RefreshIcon sx={{ fontSize: 18, color: '#0B0D0E' }} />
            </IconButton>
          </Stack>
        </Box>
      </Box>

      {/* Overlapping Studio Ride Sheet */}
      <Container maxWidth="md" sx={{ position: 'relative', zIndex: 10, mt: -3, px: { xs: 0, sm: 2 } }}>
        <Box
          sx={{
            bgcolor: '#FFFFFF',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderRadius: { sm: 4 },
            border: '1px solid #E2E8F0',
            boxShadow: '0 -10px 30px -15px rgba(11,13,14,0.22)',
            p: { xs: 2.25, sm: 3 },
          }}
        >
          <Box sx={{ width: 38, height: 4, borderRadius: 99, bgcolor: '#CBD5E1', mx: 'auto', mb: 2, display: { sm: 'none' } }} />

          <Stack spacing={2.25}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1.5}>
              <Box>
                <Chip
                  size="small"
                  color={ride.status === 'completed' ? 'success' : ride.status === 'cancelled' ? 'error' : 'secondary'}
                  label={String(ride.status || '').replace(/_/g, ' ').toUpperCase()}
                  sx={{ fontWeight: 900, fontSize: '0.68rem', letterSpacing: '0.04em', mb: 0.75 }}
                />
                <Typography variant="h6" fontWeight={900} color="#0B0D0E">
                  {ride.vehicleLabel} · {ride.distanceKm} km
                </Typography>
              </Box>
              <Box textAlign="right">
                <Typography variant="h6" fontWeight={900} className="tnum" color="#0B0D0E">
                  {rupees(ride.pricing?.grandTotalPaise)}
                </Typography>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  {ride.paymentStatus === 'paid' ? 'Prepaid · Paid' : String(ride.paymentStatus || 'pending')}
                </Typography>
              </Box>
            </Stack>

            {actionMsg && (
              <Alert severity={actionMsg.type} onClose={() => setActionMsg(null)}>
                {actionMsg.text}
              </Alert>
            )}

            {ride.status === 'payment_pending' && (
              <Box sx={{ p: 2, borderRadius: 3, bgcolor: '#FFF7ED', border: '1px solid #FED7AA' }}>
                <Typography variant="subtitle2" fontWeight={800} color="#9A3412" sx={{ mb: 0.5 }}>
                  Finish Prepaid Checkout
                </Typography>
                <Typography variant="caption" color="#7C2D12" display="block" sx={{ mb: 1.5 }}>
                  Complete payment to dispatch your {ride.vehicleLabel} immediately.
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
                  Pay {rupees(ride.pricing?.grandTotalPaise)} &amp; Find Driver
                </Button>
              </Box>
            )}

            {ride.status === 'searching_driver' && (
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
                <CircularProgress size={26} sx={{ color: '#FF8509', flexShrink: 0 }} />
                <Box>
                  <Typography variant="subtitle2" fontWeight={800} color="#92400E">
                    Connecting to Nearest Driver...
                  </Typography>
                  <Typography variant="caption" color="#78350F">
                    Scanning nearby {ride.vehicleLabel} drivers around your pickup point.
                  </Typography>
                </Box>
              </Box>
            )}

            {/* Signature Uber/Ola Boxed 4-Digit Start PIN Card */}
            {ride.startOtp &&
              !ride.startOtpVerified &&
              ['driver_assigned', 'driver_accepted', 'arrived_pickup'].includes(ride.status) && (
              <Box sx={{ p: 2, borderRadius: 3, bgcolor: '#0B0D0E', color: '#FFFFFF' }}>
                <Typography
                  variant="caption"
                  fontWeight={800}
                  sx={{ letterSpacing: '0.07em', color: '#FF8509', display: 'block', mb: 1 }}
                >
                  RIDE START PIN · SHARE WITH DRIVER AT PICKUP
                </Typography>
                <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap>
                  <Stack direction="row" spacing={1}>
                    {String(ride.startOtp)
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
                            bgcolor: '#1C2024',
                            border: '1px solid #333A42',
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
                  <Typography variant="caption" sx={{ color: '#94A3B8', maxWidth: 175 }}>
                    Driver enters this PIN in their app to confirm &amp; reveal drop location.
                  </Typography>
                </Stack>
              </Box>
            )}

            {/* Assigned Driver Strip with License Plate Pill */}
            {driver?.name && (
              <Box sx={{ p: 1.75, borderRadius: 3, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5}>
                  <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                    <Avatar sx={{ width: 46, height: 46, bgcolor: '#0B0D0E', color: '#FF8509', fontWeight: 900 }}>
                      {driver.name.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" alignItems="center" spacing={0.75}>
                        <Typography fontWeight={800} noWrap>{driver.name}</Typography>
                        {typeof driver.rating === 'number' && (
                          <Chip
                            size="small"
                            icon={<StarIcon sx={{ fontSize: 12, color: '#F59E0B !important' }} />}
                            label={driver.rating.toFixed(1)}
                            sx={{ height: 19, fontSize: '0.68rem', fontWeight: 800, bgcolor: '#FEF3C7' }}
                          />
                        )}
                      </Stack>
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.35 }}>
                        <Box
                          component="span"
                          sx={{
                            px: 1,
                            py: 0.2,
                            borderRadius: 1,
                            bgcolor: '#0B0D0E',
                            color: '#FFFFFF',
                            fontSize: '0.72rem',
                            fontWeight: 900,
                            letterSpacing: '0.06em',
                          }}
                        >
                          {driver.vehicleNumber || 'CAB'}
                        </Box>
                        {driver.vehicleModel && (
                          <Typography variant="caption" color="text.secondary" fontWeight={700} noWrap>
                            {driver.vehicleModel}
                          </Typography>
                        )}
                      </Stack>
                    </Box>
                  </Stack>

                  <Stack direction="row" spacing={1}>
                    {driver.phone && (
                      <IconButton
                        component="a"
                        href={`tel:${driver.phone}`}
                        sx={{ bgcolor: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0' }}
                      >
                        <PhoneIcon fontSize="small" />
                      </IconButton>
                    )}
                    <IconButton
                      onClick={handleShareRide}
                      sx={{ bgcolor: '#FFFFFF', color: '#0B0D0E', border: '1px solid #E2E8F0' }}
                    >
                      <ShareIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
              </Box>
            )}

            {/* Vertical Milestone Timeline */}
            <Box>
              <Typography variant="caption" fontWeight={800} color="text.secondary" display="block" sx={{ mb: 1.25 }}>
                RIDE TIMELINE
              </Typography>
              <Stack spacing={0}>
                {visibleMilestones.map((m, i) => {
                  const mRank = rankOf(m.key);
                  const done = currentRank > mRank || ride.status === 'completed';
                  const active = ride.status === m.key && ride.status !== 'completed';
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
                              bgcolor: active ? '#FF8509' : '#CBD5E1',
                              boxShadow: active ? '0 0 0 4px rgba(255,133,9,0.2)' : 'none',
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
                          color={active ? '#EA580C' : done ? '#0B0D0E' : '#94A3B8'}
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

            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                PICKUP: <strong style={{ color: '#0B0D0E' }}>{ride.pickupLocation?.line1}</strong>
              </Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                DROP: <strong style={{ color: '#0B0D0E' }}>{ride.dropLocation?.line1}</strong>
              </Typography>
            </Stack>

            {canCancel && (
              <Button
                variant="outlined"
                color="error"
                size="small"
                disabled={actionBusy}
                startIcon={<CancelIcon />}
                onClick={handleCancelRide}
                sx={{ alignSelf: 'flex-start', fontWeight: 800 }}
              >
                Cancel Ride
              </Button>
            )}
          </Stack>
        </Box>
      </Container>
    </Box>
  );
};
