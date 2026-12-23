import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  CheckCircle as AcceptIcon,
  Close as RejectIcon,
  Lock as LockIcon,
  NotificationsActive as BellIcon,
  NotificationsOff as MuteIcon,
  Storefront as PickupIcon,
  VolumeUp as SoundOnIcon,
} from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore, type PartnerGeoPoint } from '@/store/useAuthStore';
import { registerBackHandler } from '@/utils/nativeBack';
import {
  ORDER_BELL_DURATION_MS,
  playConfirmationChime,
  startOrderBellAlert,
  stopOrderBellAlert,
} from '@/utils/orderAlertAudio';
import { formatDestinationZone, formatRupeesFromPaise, formatStopAddress } from '@/utils/navigation';

const TOTAL_RING_SECONDS = Math.round(ORDER_BELL_DURATION_MS / 1000);

async function acquirePartnerCoords(fallback?: PartnerGeoPoint | null): Promise<PartnerGeoPoint | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const perm = await Geolocation.checkPermissions().catch(() => null);
      if (perm && perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        await Geolocation.requestPermissions().catch(() => null);
      }
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 10_000,
      });
      return {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
        updatedAt: new Date().toISOString(),
      };
    }
  } catch {
    // fallback browser geolocation below
  }

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const webCoords = await new Promise<PartnerGeoPoint | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            updatedAt: new Date().toISOString(),
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 10_000 },
      );
    });
    if (webCoords) return webCoords;
  }

  if (fallback && typeof fallback.lat === 'number' && typeof fallback.lng === 'number') {
    return fallback;
  }
  return null;
}

export const IncomingOrderWatcher: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role, partner, updatePartner } = useAuthStore();

  const isPartnerAuth = role === 'partner' && Boolean(partner?.partnerId);
  const isOnline =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';
  const isActive = partner?.status === 'active' && Boolean(partner?.isActive);
  const isKycVerified = partner?.kycStatus === 'verified';

  const { data: assignments = [] } = useQuery<any[]>({
    queryKey: ['vaygo-partner-assignments', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/carrier/partner/assignments', {
        params: isOnline ? { sweep: '1' } : undefined,
      });
      return resp.data?.data?.items || [];
    },
    enabled: isPartnerAuth,
    refetchInterval: isOnline ? 8_000 : 20_000,
    placeholderData: (prev) => prev,
  });

  const activeTrip = useMemo(
    () =>
      assignments.find((a) =>
        ['accepted', 'arrived_pickup', 'picked_up', 'in_transit', 'arrived_customer'].includes(a.status),
      ),
    [assignments],
  );
  const incomingList = useMemo(
    () => assignments.filter((a) => a.status === 'assigned'),
    [assignments],
  );

  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_RING_SECONDS);
  const [isRinging, setIsRinging] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const activeRingingIdRef = useRef<string | null>(null);

  const activeAlert = useMemo(() => {
    if (activeTrip) return null;
    return incomingList.find((item) => {
      const id = String(item.id || item._id || '');
      return id && !dismissedIds.has(id);
    }) || null;
  }, [activeTrip, incomingList, dismissedIds]);

  const alertId = activeAlert ? String(activeAlert.id || activeAlert._id || '') : '';

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['vaygo-partner-me'] });
    void queryClient.invalidateQueries({ queryKey: ['vaygo-partner-assignments'] });
  }, [queryClient]);

  useEffect(() => {
    if (!alertId || !activeAlert) {
      if (activeRingingIdRef.current) {
        activeRingingIdRef.current = null;
        stopOrderBellAlert();
        setIsRinging(false);
      }
      return;
    }

    if (activeRingingIdRef.current === alertId) return;
    activeRingingIdRef.current = alertId;
    setActionError(null);
    setIsRinging(true);
    setSecondsLeft(TOTAL_RING_SECONDS);

    startOrderBellAlert({
      assignmentId: alertId,
      orderNumber: activeAlert.orderNumber || alertId.slice(-6).toUpperCase(),
      pickupName: activeAlert.pickupLocation?.name || 'Sender Hub',
      pickupCity: activeAlert.pickupLocation?.city || '',
      payoutText: formatRupeesFromPaise(activeAlert.payoutPaise),
      durationMs: ORDER_BELL_DURATION_MS,
      onTimeout: () => {
        setIsRinging(false);
        setSecondsLeft(0);
      },
    });
  }, [alertId, activeAlert]);

  useEffect(() => {
    return () => {
      stopOrderBellAlert();
    };
  }, []);

  useEffect(() => {
    if (!isRinging || !alertId) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopOrderBellAlert();
          setIsRinging(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [isRinging, alertId]);

  const handleMinimize = useCallback(() => {
    stopOrderBellAlert();
    setIsRinging(false);
    if (alertId) {
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.add(alertId);
        return next;
      });
    }
  }, [alertId]);

  useEffect(() => {
    if (!alertId) return;
    return registerBackHandler(() => {
      handleMinimize();
      return true;
    });
  }, [alertId, handleMinimize]);

  const acceptMutation = useMutation({
    mutationFn: async (id: string) => {
      stopOrderBellAlert();
      const coords = await acquirePartnerCoords(partner?.currentLocation);
      if (!coords) {
        throw new Error('Live GPS location is required to accept this booking. Turn on Location Services.');
      }
      const resp = await api.post(`/carrier/partner/assignments/${id}/accept`, {
        lat: coords.lat,
        lng: coords.lng,
      });
      return resp.data;
    },
    onSuccess: () => {
      stopOrderBellAlert();
      setIsRinging(false);
      setActionError(null);
      playConfirmationChime();
      updatePartner({ availabilityStatus: 'on_delivery' });
      invalidateAll();
      navigate('/', { replace: true });
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: async (id: string) => {
      stopOrderBellAlert();
      const resp = await api.post(`/carrier/partner/assignments/${id}/reject`, {
        reason: 'Declined by VayGo partner',
      });
      return resp.data;
    },
    onSuccess: () => {
      stopOrderBellAlert();
      setIsRinging(false);
      setActionError(null);
      invalidateAll();
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  if (!isPartnerAuth || !activeAlert) return null;

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / TOTAL_RING_SECONDS) * 100));
  const dropZoneLabel = formatDestinationZone(activeAlert.dropLocation, activeAlert.dropAreaLabel);
  const canAccept = isActive && isKycVerified && isOnline;
  const blockedReason = !isKycVerified
    ? 'Complete KYC verification before accepting bookings.'
    : !isActive
      ? 'Account pending Admin activation.'
      : !isOnline
        ? 'Turn Duty Online to accept bookings.'
        : null;

  return (
    <Box
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        bgcolor: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}
    >
      <Box
        sx={{
          flex: 1,
          width: '100%',
          maxWidth: 540,
          mx: 'auto',
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100dvh',
        }}
      >
        {/* Urgent Dark Fleet Header */}
        <Box sx={{ bgcolor: '#0F172A', color: '#FFFFFF', px: 2, pt: 'calc(18px + env(safe-area-inset-top, 0px))', pb: 1.75 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={1.25}>
              <Box
                className={isRinging ? 'online-pulse' : undefined}
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  bgcolor: isRinging ? '#DC2626' : '#334155',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BellIcon fontSize="small" />
              </Box>
              <Box>
                <Typography
                  variant="caption"
                  sx={{ color: '#FCA5A5', fontWeight: 800, fontSize: '0.67rem', letterSpacing: '0.07em' }}
                >
                  INCOMING VAYGO DISPATCH
                </Typography>
                <Typography className="tnum" sx={{ fontWeight: 900, fontSize: '1.08rem', color: '#FFFFFF', lineHeight: 1.2 }}>
                  Load #{activeAlert.orderNumber}
                </Typography>
              </Box>
            </Stack>

            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Chip
                size="small"
                className="tnum"
                label={isRinging ? `${secondsLeft}s` : 'Muted'}
                sx={{
                  bgcolor: isRinging ? '#DC2626' : '#334155',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  minWidth: 48,
                  height: 26,
                }}
              />
              <IconButton
                size="small"
                onClick={() => {
                  if (isRinging) {
                    stopOrderBellAlert();
                    setIsRinging(false);
                  }
                }}
                sx={{ color: '#E2E8F0', bgcolor: 'rgba(255,255,255,0.1)' }}
                aria-label="Mute ringtone"
              >
                {isRinging ? <SoundOnIcon fontSize="small" /> : <MuteIcon fontSize="small" />}
              </IconButton>
            </Stack>
          </Stack>

          <LinearProgress
            variant="determinate"
            value={isRinging ? progressPct : 0}
            sx={{
              mt: 1.5,
              height: 5,
              borderRadius: 999,
              bgcolor: 'rgba(255,255,255,0.14)',
              '& .MuiLinearProgress-bar': {
                bgcolor: secondsLeft <= 8 ? '#EF4444' : '#FCA5A5',
                borderRadius: 999,
              },
            }}
          />
          <Typography variant="caption" className="tnum" sx={{ color: '#CBD5E1', display: 'block', mt: 0.65, fontSize: '0.73rem' }}>
            {isRinging
              ? `Order bell ringing (${secondsLeft}s) — Accept or Decline to stop`
              : 'Bell muted — respond below'}
          </Typography>
        </Box>

        {/* Details Body */}
        <Box sx={{ flex: 1, p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {actionError && <Alert severity="error">{actionError}</Alert>}

          <Paper elevation={0} sx={{ p: 1.75, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.68rem', letterSpacing: '0.04em' }}>
                  PARTNER EARNING
                </Typography>
                <Typography variant="h4" className="tnum" sx={{ fontWeight: 900, color: '#059669', lineHeight: 1.15 }}>
                  {formatRupeesFromPaise(activeAlert.payoutPaise)}
                </Typography>
              </Box>
              <Stack alignItems="flex-end" spacing={0.5}>
                <Chip
                  size="small"
                  label="PREPAID · NO CASH"
                  sx={{ height: 24, fontWeight: 800, fontSize: '0.68rem', bgcolor: '#ECFDF5', color: '#047857' }}
                />
                <Typography variant="caption" className="tnum" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.75rem' }}>
                  {typeof activeAlert.distanceKm === 'number' ? `${activeAlert.distanceKm} km route` : 'VayGo Load'}
                </Typography>
              </Stack>
            </Stack>

            {activeAlert.carrierPackageInfo && (
              <Box sx={{ mt: 1.25, p: 1.1, borderRadius: 2, bgcolor: '#FFFBEB', border: '1px solid #FDE68A' }}>
                <Typography variant="caption" fontWeight={800} color="#92400E" display="block">
                  CARGO {activeAlert.carrierPackageInfo.isFragile ? '· FRAGILE' : ''} · {activeAlert.carrierPackageInfo.weightLabel}
                </Typography>
                <Typography variant="body2" fontWeight={700} fontSize="0.82rem">
                  {activeAlert.carrierPackageInfo.description}
                </Typography>
              </Box>
            )}
          </Paper>

          {/* Pickup Address */}
          <Paper elevation={0} sx={{ p: 1.75, borderRadius: 2.5, border: '1px solid #FECACA', bgcolor: '#FFFBFB' }}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <PickupIcon sx={{ color: '#DC2626', fontSize: 16 }} />
              <Typography variant="caption" sx={{ fontWeight: 800, color: '#B91C1C', fontSize: '0.69rem', letterSpacing: '0.04em' }}>
                PICKUP FROM SENDER
              </Typography>
            </Stack>
            <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', color: '#0F172A', lineHeight: 1.2, mt: 0.65, mb: 0.35 }}>
              {activeAlert.pickupLocation?.name || 'Sender'}
            </Typography>
            <Typography sx={{ fontSize: '0.84rem', lineHeight: 1.4, color: '#475569' }}>
              {formatStopAddress(activeAlert.pickupLocation)}
            </Typography>
          </Paper>

          {/* Masked Destination Zone */}
          <Paper elevation={0} sx={{ px: 1.75, py: 1.35, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
            <Stack direction="row" spacing={1.25} alignItems="flex-start">
              <Box
                sx={{
                  width: 30,
                  height: 30,
                  borderRadius: 1.75,
                  bgcolor: '#F1F5F9',
                  color: '#64748B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <LockIcon sx={{ fontSize: 16 }} />
              </Box>
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, fontSize: '0.67rem', color: '#64748B', textTransform: 'uppercase', display: 'block' }}>
                  Drop Area (Locked)
                </Typography>
                <Typography sx={{ fontWeight: 800, fontSize: '0.94rem', color: '#0F172A', lineHeight: 1.25 }}>
                  {dropZoneLabel}
                </Typography>
                <Typography variant="caption" sx={{ color: '#64748B', display: 'block', fontSize: '0.73rem', lineHeight: 1.35 }}>
                  Exact drop address and receiver contact unlock after Pickup OTP verification.
                </Typography>
              </Box>
            </Stack>
          </Paper>

          {!canAccept && blockedReason && <Alert severity="warning">{blockedReason}</Alert>}
        </Box>

        {/* Bottom Sticky Accept / Decline Dock */}
        <Paper
          elevation={0}
          sx={{
            p: 2,
            pb: 'calc(18px + env(safe-area-inset-bottom, 0px))',
            borderTop: '1px solid #E2E8F0',
            bgcolor: '#FFFFFF',
            borderRadius: 0,
          }}
        >
          <Stack direction="row" spacing={1.25} sx={{ mb: 1 }}>
            <Button
              fullWidth
              size="large"
              variant="outlined"
              color="error"
              disabled={acceptMutation.isPending || rejectMutation.isPending}
              onClick={() => rejectMutation.mutate(alertId)}
              startIcon={rejectMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <RejectIcon />}
              sx={{ fontWeight: 800 }}
            >
              {rejectMutation.isPending ? 'Declining...' : 'Decline'}
            </Button>
            <Button
              fullWidth
              size="large"
              variant="contained"
              color="success"
              disabled={!canAccept || acceptMutation.isPending || rejectMutation.isPending}
              onClick={() => acceptMutation.mutate(alertId)}
              startIcon={acceptMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <AcceptIcon />}
              sx={{ fontWeight: 800 }}
            >
              {acceptMutation.isPending ? 'Accepting...' : 'Accept Load'}
            </Button>
          </Stack>
          <Divider sx={{ my: 1 }} />
          <Button
            fullWidth
            size="small"
            color="inherit"
            disabled={acceptMutation.isPending || rejectMutation.isPending}
            onClick={handleMinimize}
            sx={{ color: '#64748B', fontSize: '0.78rem', fontWeight: 700 }}
          >
            Mute &amp; Decide Later in Dispatch
          </Button>
        </Paper>
      </Box>
    </Box>
  );
};
