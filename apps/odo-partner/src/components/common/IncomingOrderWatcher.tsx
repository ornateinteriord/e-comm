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
  LocalTaxi as TaxiIcon,
  Lock as LockIcon,
  NotificationsActive as BellIcon,
  NotificationsOff as MuteIcon,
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
import { formatRupeesFromPaise, formatStopAddress } from '@/utils/navigation';

const TOTAL_RING_SECONDS = Math.round(ORDER_BELL_DURATION_MS / 1000);

async function acquireDriverCoords(fallback?: PartnerGeoPoint | null): Promise<PartnerGeoPoint | null> {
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

export const IncomingRideWatcher: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role, partner, updatePartner } = useAuthStore();

  const isPartnerAuth = role === 'partner' && Boolean(partner?.partnerId);
  const isOnline =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_ride';
  const isActive = partner?.status === 'active' && Boolean(partner?.isActive);
  const isKycVerified = partner?.kycStatus === 'verified';

  const { data: rides = [] } = useQuery<any[]>({
    queryKey: ['odo-partner-rides', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/taxi/partner/rides', {
        params: isOnline ? { sweep: '1' } : undefined,
      });
      return resp.data?.data?.items || [];
    },
    enabled: isPartnerAuth,
    refetchInterval: isOnline ? 8_000 : 20_000,
    placeholderData: (prev) => prev,
  });

  const activeRide = useMemo(
    () => rides.find((r) => ['driver_accepted', 'arrived_pickup', 'in_progress'].includes(r.status)),
    [rides],
  );
  const incomingList = useMemo(
    () => rides.filter((r) => r.status === 'driver_assigned'),
    [rides],
  );

  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_RING_SECONDS);
  const [isRinging, setIsRinging] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const activeRingingIdRef = useRef<string | null>(null);

  const activeAlert = useMemo(() => {
    if (activeRide) return null;
    return incomingList.find((item) => {
      const id = String(item.id || item._id || '');
      return id && !dismissedIds.has(id);
    }) || null;
  }, [activeRide, incomingList, dismissedIds]);

  const alertId = activeAlert ? String(activeAlert.id || activeAlert._id || '') : '';

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['odo-partner-me'] });
    void queryClient.invalidateQueries({ queryKey: ['odo-partner-rides'] });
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
      orderNumber: activeAlert.rideCode || alertId.slice(-6).toUpperCase(),
      pickupName: activeAlert.customerName || 'Passenger Pickup',
      pickupCity: activeAlert.pickupLocation?.city || '',
      payoutText: formatRupeesFromPaise(activeAlert.pricing?.driverPayoutPaise),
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
      const coords = await acquireDriverCoords(partner?.currentLocation);
      if (!coords) {
        throw new Error('Live GPS location is required to accept this ride. Enable Location Services.');
      }
      const resp = await api.post(`/taxi/partner/rides/${id}/accept`, {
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
      updatePartner({ availabilityStatus: 'on_ride' });
      invalidateAll();
      navigate('/', { replace: true });
    },
    onError: (err) => setActionError(getApiErrorMessage(err)),
  });

  const rejectMutation = useMutation({
    mutationFn: async (id: string) => {
      stopOrderBellAlert();
      const resp = await api.post(`/taxi/partner/rides/${id}/reject`, {
        reason: 'Declined by ODOO Taxi driver',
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
  const dropZoneLabel = activeAlert.isDropLocked
    ? activeAlert.dropAreaLabel || activeAlert.dropLocation?.city || 'Drop Area'
    : formatStopAddress(activeAlert.dropLocation);
  const canAccept = isActive && isKycVerified && isOnline;
  const blockedReason = !isKycVerified
    ? 'Complete KYC verification before accepting rides.'
    : !isActive
      ? 'Account pending Admin activation.'
      : !isOnline
        ? 'Turn Duty Online to accept rides.'
        : null;

  return (
    <Box
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        bgcolor: '#F7F8FA',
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
        {/* Urgent Tarmac Black + Meter Orange Header */}
        <Box sx={{ bgcolor: '#0B0D0E', color: '#FFFFFF', px: 2, pt: 'calc(18px + env(safe-area-inset-top, 0px))', pb: 1.75 }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
            <Stack direction="row" alignItems="center" spacing={1.25}>
              <Box
                className={isRinging ? 'online-pulse' : undefined}
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  bgcolor: isRinging ? '#FF8509' : '#272A2E',
                  color: '#0B0D0E',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <BellIcon fontSize="small" sx={{ color: '#FFFFFF' }} />
              </Box>
              <Box>
                <Typography
                  variant="caption"
                  sx={{ color: '#FDBA74', fontWeight: 800, fontSize: '0.67rem', letterSpacing: '0.07em' }}
                >
                  INCOMING ODOO RIDE
                </Typography>
                <Typography className="tnum" sx={{ fontWeight: 900, fontSize: '1.08rem', color: '#FFFFFF', lineHeight: 1.2 }}>
                  Ride #{activeAlert.rideCode}
                </Typography>
              </Box>
            </Stack>

            <Stack direction="row" alignItems="center" spacing={0.75}>
              <Chip
                size="small"
                className="tnum"
                label={isRinging ? `${secondsLeft}s` : 'Muted'}
                sx={{
                  bgcolor: isRinging ? '#FF8509' : '#272A2E',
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
                sx={{ color: '#E5E7EB', bgcolor: 'rgba(255,255,255,0.1)' }}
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
                bgcolor: secondsLeft <= 8 ? '#EF4444' : '#FF8509',
                borderRadius: 999,
              },
            }}
          />
          <Typography variant="caption" className="tnum" sx={{ color: '#CBD5E1', display: 'block', mt: 0.65, fontSize: '0.73rem' }}>
            {isRinging
              ? `Ride bell ringing (${secondsLeft}s) — Accept or Decline to stop`
              : 'Bell muted — respond below'}
          </Typography>
        </Box>

        {/* Ride Offer Body */}
        <Box sx={{ flex: 1, p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {actionError && <Alert severity="error">{actionError}</Alert>}

          <Paper elevation={0} sx={{ p: 1.75, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.68rem', letterSpacing: '0.04em' }}>
                  DRIVER EARNING
                </Typography>
                <Typography variant="h4" className="tnum" sx={{ fontWeight: 900, color: '#059669', lineHeight: 1.15 }}>
                  {formatRupeesFromPaise(activeAlert.pricing?.driverPayoutPaise)}
                </Typography>
              </Box>
              <Stack alignItems="flex-end" spacing={0.5}>
                <Chip
                  size="small"
                  label={activeAlert.vehicleLabel || String(activeAlert.vehicleType || 'CAB').toUpperCase()}
                  sx={{ height: 24, fontWeight: 800, fontSize: '0.68rem', bgcolor: '#FFF7ED', color: '#C2410C' }}
                />
                <Typography variant="caption" className="tnum" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.75rem' }}>
                  {typeof activeAlert.distanceKm === 'number' ? `${activeAlert.distanceKm} km trip` : 'ODOO Ride'}
                </Typography>
              </Stack>
            </Stack>
          </Paper>

          {/* Pickup Address */}
          <Paper elevation={0} sx={{ p: 1.75, borderRadius: 2.5, border: '1px solid #FED7AA', bgcolor: '#FFFBF5' }}>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <TaxiIcon sx={{ color: '#FF8509', fontSize: 16 }} />
              <Typography variant="caption" sx={{ fontWeight: 800, color: '#C2410C', fontSize: '0.69rem', letterSpacing: '0.04em' }}>
                PICKUP PASSENGER
              </Typography>
            </Stack>
            <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', color: '#0B0D0E', lineHeight: 1.2, mt: 0.65, mb: 0.35 }}>
              {activeAlert.customerName || 'Passenger'}
            </Typography>
            <Typography sx={{ fontSize: '0.84rem', lineHeight: 1.4, color: '#475569' }}>
              {formatStopAddress(activeAlert.pickupLocation)}
            </Typography>
          </Paper>

          {/* Drop Area Locked */}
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
                <Typography sx={{ fontWeight: 800, fontSize: '0.94rem', color: '#0B0D0E', lineHeight: 1.25 }}>
                  {dropZoneLabel}
                </Typography>
                <Typography variant="caption" sx={{ color: '#64748B', display: 'block', fontSize: '0.73rem', lineHeight: 1.35 }}>
                  Full destination unlocks once passenger shares their 4-digit Start PIN.
                </Typography>
              </Box>
            </Stack>
          </Paper>

          {!canAccept && blockedReason && <Alert severity="warning">{blockedReason}</Alert>}
        </Box>

        {/* Bottom Sticky Controls */}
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
              {acceptMutation.isPending ? 'Accepting...' : 'Accept Ride'}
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
            Mute &amp; Decide Later in Requests
          </Button>
        </Paper>
      </Box>
    </Box>
  );
};
