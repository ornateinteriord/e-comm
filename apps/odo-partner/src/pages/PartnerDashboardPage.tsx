import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { compressImageForUpload } from '../utils/compressImage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  Divider,
  FormControlLabel,
  Grid,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import {
  Call as CallIcon,
  Check as AcceptIcon,
  CheckCircle as DoneIcon,
  Close as RejectIcon,
  GpsFixed as GpsIcon,
  GpsOff as GpsOffIcon,
  MyLocation as LocateIcon,
  Navigation as NavigateIcon,
  Place as DropIcon,
  Refresh as RefreshIcon,
  Schedule as TimerIcon,
  TripOrigin as PickupIcon,
  UploadFile as UploadIcon,
  VerifiedUser as KycBadgeIcon,
  WarningAmberRounded as IssueIcon,
} from '@mui/icons-material';
import { DispatchRadarSearch } from '@/components/common/DispatchRadarSearch';
import { SwipeToConfirmButton } from '@/components/common/SwipeToConfirmButton';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { RideIssueDialog } from '@/components/trip/RideIssueDialog';
import { StartOtpDialog } from '@/components/trip/StartOtpDialog';
import { useGeolocationSync } from '@/hooks/useGeolocationSync';
import { api, getApiErrorMessage } from '@/services/api';
import { stopOrderBellAlert } from '@/utils/orderAlertAudio';
import { useAuthStore } from '@/store/useAuthStore';
import { openGoogleMapsNavigation } from '@/utils/googleMaps';
import { registerBackHandler } from '@/utils/nativeBack';
import {
  calculateStopDistanceMeters,
  evaluateStopGeofence,
  formatDistanceMetersLabel,
  formatRupeesFromPaise,
  formatStopAddress,
} from '@/utils/navigation';

const RIDE_MILESTONES = [
  { key: 'driver_accepted', label: 'Accepted' },
  { key: 'arrived_pickup', label: 'At Pickup' },
  { key: 'in_progress', label: 'On Ride' },
  { key: 'completed', label: 'Completed' },
];

function resolveRideStepIndex(status: string): number {
  const idx = RIDE_MILESTONES.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

function formatElapsed(iso?: string | null, nowMs = Date.now()): string | null {
  if (!iso) return null;
  const start = Date.parse(iso);
  if (Number.isNaN(start)) return null;
  const sec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const PartnerDashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { role, partner, updatePartner } = useAuthStore();
  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [feedTab, setFeedTab] = useState<'active' | 'history'>('active');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [startOtpOpen, setStartOtpOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    return registerBackHandler(() => {
      if (startOtpOpen) {
        setStartOtpOpen(false);
        return true;
      }
      if (issueOpen) {
        setIssueOpen(false);
        return true;
      }
      if (feedTab === 'history') {
        setFeedTab('active');
        return true;
      }
      return false;
    });
  }, [startOtpOpen, issueOpen, feedTab]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const isOnline =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_ride';
  const isActive = partner?.status === 'active' && Boolean(partner?.isActive);
  const isKycVerified = partner?.kycStatus === 'verified';

  const { data: liveProfile } = useQuery({
    queryKey: ['odo-partner-me', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/taxi-partners/me');
      return resp.data?.data || null;
    },
    enabled: role === 'partner' && Boolean(partner?.partnerId),
    refetchInterval: 25_000,
  });

  useEffect(() => {
    if (liveProfile) updatePartner(liveProfile);
  }, [liveProfile, updatePartner]);

  const {
    data: rides = [],
    isLoading,
    refetch: refetchRides,
  } = useQuery<any[]>({
    queryKey: ['odo-partner-rides', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/taxi/partner/rides', {
        params: isOnline ? { sweep: '1' } : undefined,
      });
      return resp.data?.data?.items || [];
    },
    enabled: role === 'partner' && Boolean(partner?.partnerId),
    refetchInterval: isOnline ? 8_000 : 20_000,
    placeholderData: (prev) => prev,
  });

  const incoming = rides.filter((r) => r.status === 'driver_assigned');
  const activeRide = rides.find((r) =>
    ['driver_accepted', 'arrived_pickup', 'in_progress'].includes(r.status),
  );
  const completed = rides.filter((r) => r.status === 'completed');
  const activeRideId = activeRide ? activeRide.id || activeRide._id : null;

  const geo = useGeolocationSync(activeRideId);
  const liveCoords = geo.isGpsReady ? geo.coords : null;

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['odo-partner-me'] });
    void queryClient.invalidateQueries({ queryKey: ['odo-partner-rides'] });
  };

  const dutyMutation = useMutation({
    mutationFn: async (checked: boolean) => {
      const coords = checked ? await geo.pingNow() : null;
      if (checked && !coords) {
        throw new Error('Live GPS location is required to go online. Turn on Location Services and retry.');
      }
      const resp = await api.patch('/taxi-partners/me/availability', {
        availabilityStatus: checked ? 'online' : 'offline',
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      return { checked, partner: resp.data?.data };
    },
    onSuccess: ({ checked, partner: nextPartner }) => {
      if (nextPartner) updatePartner(nextPartner);
      else updatePartner({ availabilityStatus: checked ? 'online' : 'offline' });
      setBanner({
        severity: 'success',
        text: checked ? 'You are ONLINE and ready for ride requests.' : 'You are OFFLINE.',
      });
      invalidateAll();
    },
    onError: (err) => setBanner({ severity: 'error', text: getApiErrorMessage(err) }),
  });

  const acceptRejectMutation = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'accept' | 'reject' }) => {
      stopOrderBellAlert();
      const coords = action === 'accept' ? liveCoords || (await geo.pingNow()) : null;
      if (action === 'accept' && !coords) {
        throw new Error('Live GPS is required to accept rides. Tap Refresh GPS and retry.');
      }
      const resp = await api.post(`/taxi/partner/rides/${id}/${action}`, {
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      return resp.data;
    },
    onSuccess: (data) => {
      setBanner({ severity: 'success', text: data?.message || 'Ride updated.' });
      invalidateAll();
    },
    onError: (err) => setBanner({ severity: 'error', text: getApiErrorMessage(err) }),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'arrived_pickup' | 'completed' }) => {
      const coords = await geo.pingNow();
      if (!coords) {
        throw new Error('Fresh live GPS fix is required to confirm this ride milestone. Enable Location Services.');
      }
      const resp = await api.patch(`/taxi/partner/rides/${id}/status`, {
        status,
        lat: coords.lat,
        lng: coords.lng,
      });
      return resp.data;
    },
    onSuccess: (data) => {
      setBanner({ severity: 'success', text: data?.message || 'Ride milestone updated.' });
      invalidateAll();
    },
    onError: (err) => setBanner({ severity: 'error', text: getApiErrorMessage(err) }),
  });

  if (role !== 'partner') return <Navigate to="/login" replace />;

  const handleDocUpload = async (field: string, file?: File) => {
    if (!file) return;
    setUploadingDoc(field);
    setBanner(null);
    try {
      const compressed = await compressImageForUpload(file);
      const fd = new FormData();
      fd.append('docType', field);
      fd.append('file', compressed);
      const resp = await api.post('/taxi-partners/me/documents', fd, {
        headers: { 'Content-Type': undefined },
      });
      const updatedPartner = resp.data?.data?.partner || resp.data?.data;
      if (updatedPartner) updatePartner(updatedPartner);
      setBanner({ severity: 'success', text: 'KYC document uploaded cleanly.' });
      invalidateAll();
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setUploadingDoc(null);
    }
  };

  const kycDocs = [
    { key: 'drivingLicenseUrl', label: 'Driving License', hint: 'Front side' },
    { key: 'vehicleRcUrl', label: 'Vehicle RC', hint: 'RC book/card' },
    { key: 'idProofUrl', label: 'Aadhaar / ID', hint: 'Govt. ID proof' },
    { key: 'profilePhotoUrl', label: 'Driver Photo', hint: 'Clear selfie' },
  ];
  const uploadedDocCount = kycDocs.filter((d) => Boolean(partner?.kycDocuments?.[d.key])).length;

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: { xs: 2, md: 3 }, pb: { xs: 12, md: 6 } }}>
      <Container maxWidth="lg">
        {banner && (
          <Alert severity={banner.severity} onClose={() => setBanner(null)} sx={{ mb: 2, borderRadius: 2.5 }}>
            {banner.text}
          </Alert>
        )}

        <Grid container spacing={2.5} alignItems="flex-start">
          {/* Left Column: Duty Deck + GPS Pill + KPIs + KYC */}
          <Grid item xs={12} md={4.5}>
            <Stack spacing={2}>
              <Card
                sx={{
                  p: { xs: 2, sm: 2.25 },
                  bgcolor: '#0B0D0E',
                  color: '#FFFFFF',
                  border: 0,
                  borderRadius: 3,
                  boxShadow: '0 10px 28px rgba(11, 13, 14, 0.18)',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
                  <Chip
                    size="small"
                    label={`${partner?.partnerId || 'DRIVER'} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                    sx={{
                      bgcolor: isActive ? 'rgba(16,185,129,0.2)' : 'rgba(255,133,9,0.22)',
                      color: isActive ? '#6EE7B7' : '#FDBA74',
                      fontWeight: 800,
                      fontSize: '0.67rem',
                      letterSpacing: '0.03em',
                    }}
                  />
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Chip
                      size="small"
                      clickable
                      onClick={() => void geo.pingNow()}
                      icon={
                        geo.isGpsReady ? (
                          <GpsIcon sx={{ fontSize: '13px !important', color: '#34D399 !important' }} />
                        ) : (
                          <GpsOffIcon sx={{ fontSize: '13px !important', color: '#FDBA74 !important' }} />
                        )
                      }
                      label={geo.isGpsReady ? 'GPS Live' : 'GPS Off'}
                      sx={{
                        height: 26,
                        bgcolor: geo.isGpsReady ? 'rgba(16,185,129,0.16)' : 'rgba(249,115,22,0.22)',
                        color: geo.isGpsReady ? '#6EE7B7' : '#FDBA74',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                      }}
                    />
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => void refetchRides()}
                      aria-label="Refresh dashboard"
                      sx={{
                        borderColor: 'rgba(255,255,255,0.22)',
                        color: '#FFFFFF',
                        minWidth: 34,
                        width: 34,
                        height: 34,
                        p: 0,
                        borderRadius: 2,
                      }}
                    >
                      <RefreshIcon fontSize="small" />
                    </Button>
                  </Stack>
                </Stack>

                <Typography variant="h6" fontWeight={900} sx={{ lineHeight: 1.2 }}>
                  {partner?.name}
                </Typography>
                <Typography variant="caption" sx={{ color: '#9CA3AF', mt: 0.35, display: 'block' }}>
                  {String(partner?.vehicleType || '').replace(/_/g, ' ').toUpperCase()} · {partner?.vehicleNumber} · {partner?.city}
                </Typography>

                <Box
                  sx={{
                    mt: 1.75,
                    px: 1.75,
                    py: 1,
                    borderRadius: 2.5,
                    bgcolor: isOnline ? 'rgba(16,185,129,0.14)' : 'rgba(255,255,255,0.06)',
                    border: `1px solid ${isOnline ? 'rgba(52,211,153,0.4)' : 'rgba(255,255,255,0.12)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Box
                      className={isOnline ? 'online-pulse' : undefined}
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: isOnline ? '#10B981' : '#6B7280',
                      }}
                    />
                    <Box>
                      <Typography fontWeight={800} fontSize="0.86rem" sx={{ color: isOnline ? '#34D399' : '#E5E7EB', lineHeight: 1.2 }}>
                        {isOnline ? 'ONLINE · Accepting Rides' : 'OFFLINE'}
                      </Typography>
                      {(!isActive || !isKycVerified) && (
                        <Typography variant="caption" sx={{ color: '#FDBA74', fontSize: '0.68rem' }}>
                          Complete KYC &amp; wait for Admin activation
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  <FormControlLabel
                    sx={{ m: 0 }}
                    control={
                      <Switch
                        checked={Boolean(isOnline)}
                        disabled={!isActive || !isKycVerified || dutyMutation.isPending}
                        onChange={(e) => dutyMutation.mutate(e.target.checked)}
                        color="success"
                      />
                    }
                    label=""
                  />
                </Box>
              </Card>

              <Grid container spacing={1.25}>
                <Grid item xs={4}>
                  <Card sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Trips</Typography>
                    <Typography variant="h6" fontWeight={900} className="tnum" sx={{ mt: 0.25 }}>
                      {partner?.totalTrips ?? completed.length}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Earnings</Typography>
                    <Typography variant="h6" fontWeight={900} color="#FF8509" className="tnum" sx={{ mt: 0.25 }}>
                      {formatRupeesFromPaise(partner?.totalEarningsPaise)}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Rating</Typography>
                    <Typography variant="h6" fontWeight={900} className="tnum" sx={{ mt: 0.25 }}>
                      {(partner?.rating ?? 5).toFixed(1)}
                    </Typography>
                  </Card>
                </Grid>
              </Grid>

              {(!isActive || !isKycVerified) && (
                <Card sx={{ p: 2 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <KycBadgeIcon sx={{ fontSize: 19, color: '#FF8509' }} />
                      <Typography fontWeight={800} fontSize="0.95rem">KYC Verification</Typography>
                    </Stack>
                    <Chip
                      size="small"
                      label={`${uploadedDocCount}/${kycDocs.length} Uploaded`}
                      color={uploadedDocCount === kycDocs.length ? 'success' : 'warning'}
                      sx={{ fontWeight: 800, fontSize: '0.68rem', height: 22 }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                    Status: <strong style={{ textTransform: 'uppercase' }}>{partner?.kycStatus || 'unverified'}</strong> · Upload all 4 clear photos for Admin activation.
                  </Typography>
                  <Grid container spacing={1.25}>
                    {kycDocs.map((doc) => {
                      const done = Boolean(partner?.kycDocuments?.[doc.key]);
                      const busy = uploadingDoc === doc.key;
                      return (
                        <Grid item xs={6} key={doc.key}>
                          <Box
                            component="label"
                            sx={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              textAlign: 'center',
                              minHeight: 96,
                              p: 1.25,
                              borderRadius: 2.5,
                              cursor: busy ? 'wait' : 'pointer',
                              border: `1.5px ${done ? 'solid #10B981' : 'dashed #CBD5E1'}`,
                              bgcolor: done ? '#ECFDF5' : '#F8FAFC',
                              '&:hover': { borderColor: done ? '#059669' : '#FF8509', bgcolor: done ? '#D1FAE5' : '#FFF7ED' },
                            }}
                          >
                            {busy ? (
                              <CircularProgress size={20} color="secondary" sx={{ mb: 0.5 }} />
                            ) : done ? (
                              <DoneIcon sx={{ fontSize: 22, color: '#059669', mb: 0.5 }} />
                            ) : (
                              <UploadIcon sx={{ fontSize: 22, color: '#64748B', mb: 0.5 }} />
                            )}
                            <Typography variant="caption" fontWeight={800} sx={{ color: done ? '#065F46' : '#0B0D0E' }}>
                              {doc.label}
                            </Typography>
                            <Typography variant="caption" sx={{ fontSize: '0.66rem', color: done ? '#047857' : '#64748B' }}>
                              {done ? 'Uploaded ✓' : doc.hint}
                            </Typography>
                            <input
                              hidden
                              type="file"
                              accept="image/*"
                              disabled={busy}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.currentTarget.value = '';
                                void handleDocUpload(doc.key, file);
                              }}
                            />
                          </Box>
                        </Grid>
                      );
                    })}
                  </Grid>
                </Card>
              )}
            </Stack>
          </Grid>

          {/* Right Column: Live Requests + Active Ride Cockpit + History */}
          <Grid item xs={12} md={7.5}>
            <Stack spacing={2}>
              {!activeRide && (
                <Paper elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #E2E8F0', overflow: 'hidden' }}>
                  <Tabs
                    value={feedTab}
                    onChange={(_e, v) => setFeedTab(v)}
                    variant="fullWidth"
                    sx={{ '& .MuiTab-root': { fontWeight: 800, minHeight: 44 } }}
                  >
                    <Tab value="active" label={`Requests (${incoming.length})`} />
                    <Tab value="history" label={`Completed (${completed.length})`} />
                  </Tabs>
                </Paper>
              )}

              {isLoading ? (
                <Card sx={{ py: 6, textAlign: 'center' }}><CircularProgress color="secondary" /></Card>
              ) : activeRide ? (() => {
                const rid = activeRide.id || activeRide._id;
                const headingToDrop = activeRide.status === 'in_progress' && !activeRide.isDropLocked;
                const navTarget = headingToDrop ? activeRide.dropLocation : activeRide.pickupLocation;
                const stepIdx = resolveRideStepIndex(activeRide.status);
                const pickupBlock = evaluateStopGeofence({
                  milestone: 'pickup',
                  liveCoords,
                  pickupLocation: activeRide.pickupLocation,
                  dropLocation: activeRide.dropLocation,
                });
                const dropBlock = evaluateStopGeofence({
                  milestone: 'customer',
                  liveCoords,
                  pickupLocation: activeRide.pickupLocation,
                  dropLocation: activeRide.dropLocation,
                });
                const distMeters = calculateStopDistanceMeters(
                  liveCoords?.lat,
                  liveCoords?.lng,
                  navTarget?.lat,
                  navTarget?.lng,
                );
                const timerLabel =
                  activeRide.status === 'arrived_pickup'
                    ? `Wait ${formatElapsed(activeRide.driverDetails?.arrivedAt, nowMs) || '00:00'}`
                    : headingToDrop
                      ? `Trip ${formatElapsed(activeRide.driverDetails?.startedAt, nowMs) || '00:00'}`
                      : `Pickup ${formatElapsed(activeRide.driverDetails?.acceptedAt, nowMs) || '00:00'}`;

                return (
                  <Stack spacing={1.5}>
                    <Card sx={{ p: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                        <Box>
                          <Typography fontWeight={900} fontSize="1.02rem" className="tnum">
                            #{activeRide.rideCode}
                          </Typography>
                          <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={700}>
                            Earn {formatRupeesFromPaise(activeRide.pricing?.driverPayoutPaise)}
                            {distMeters !== null ? ` · ${formatDistanceMetersLabel(distMeters)} to ${headingToDrop ? 'drop' : 'pickup'}` : ''}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            size="small"
                            icon={<TimerIcon sx={{ fontSize: '13px !important' }} />}
                            label={timerLabel}
                            className="tnum"
                            sx={{ height: 24, bgcolor: '#FFF7ED', color: '#C2410C', fontWeight: 800, fontSize: '0.7rem' }}
                          />
                          <Chip
                            size="small"
                            label={String(activeRide.status).replace(/_/g, ' ').toUpperCase()}
                            color={headingToDrop ? 'success' : 'secondary'}
                            sx={{ height: 24, fontWeight: 800, fontSize: '0.68rem' }}
                          />
                        </Stack>
                      </Stack>

                      <Box
                        sx={{
                          mt: 1.5,
                          display: 'grid',
                          gridTemplateColumns: `repeat(${RIDE_MILESTONES.length}, 1fr)`,
                          gap: 0.75,
                        }}
                      >
                        {RIDE_MILESTONES.map((step, idx) => {
                          const done = idx <= stepIdx;
                          const cur = idx === stepIdx;
                          return (
                            <Box key={step.key} sx={{ textAlign: 'center', minWidth: 0 }}>
                              <Box
                                sx={{
                                  height: 4,
                                  borderRadius: 99,
                                  mb: 0.5,
                                  bgcolor: done ? (idx >= 2 ? '#059669' : '#FF8509') : '#E2E8F0',
                                }}
                              />
                              <Typography
                                variant="caption"
                                noWrap
                                sx={{
                                  display: 'block',
                                  fontSize: '0.65rem',
                                  fontWeight: cur ? 800 : 600,
                                  color: cur ? '#0B0D0E' : done ? '#475569' : '#94A3B8',
                                }}
                              >
                                {step.label}
                              </Typography>
                            </Box>
                          );
                        })}
                      </Box>
                    </Card>

                    <Card sx={{ p: 1, overflow: 'hidden' }}>
                      <Box sx={{ height: 215, borderRadius: 2, overflow: 'hidden' }}>
                        <MapLibreRouteMap
                          pickup={activeRide.pickupLocation}
                          drop={headingToDrop ? activeRide.dropLocation : null}
                          driverLocation={liveCoords || activeRide.driverDetails?.lastKnownLocation}
                          height="100%"
                        />
                      </Box>
                    </Card>

                    <Card sx={{ p: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                        <Stack direction="row" spacing={0.65} alignItems="center">
                          {headingToDrop ? (
                            <DropIcon sx={{ color: '#059669', fontSize: 17 }} />
                          ) : (
                            <PickupIcon sx={{ color: '#FF8509', fontSize: 15 }} />
                          )}
                          <Typography variant="caption" fontWeight={800} color={headingToDrop ? '#047857' : '#C2410C'}>
                            {headingToDrop ? 'DROP DESTINATION' : 'PICKUP PASSENGER'}
                          </Typography>
                        </Stack>
                        {activeRide.customerPhone && (
                          <Button
                            size="small"
                            variant="outlined"
                            color="secondary"
                            component="a"
                            href={`tel:${activeRide.customerPhone}`}
                            startIcon={<CallIcon sx={{ fontSize: '14px !important' }} />}
                          >
                            Call Passenger
                          </Button>
                        )}
                      </Stack>

                      <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 1 }}>
                        {activeRide.customerName || 'Passenger'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.84rem' }}>
                        {formatStopAddress(navTarget)}
                      </Typography>

                      <Button
                        fullWidth
                        variant="outlined"
                        startIcon={<NavigateIcon />}
                        onClick={() =>
                          openGoogleMapsNavigation({
                            lat: navTarget?.lat,
                            lng: navTarget?.lng,
                            address: formatStopAddress(navTarget),
                          })
                        }
                        sx={{ mt: 1.5 }}
                      >
                        Navigate to {headingToDrop ? 'Drop' : 'Pickup'} in Google Maps
                      </Button>
                    </Card>

                    {!headingToDrop && (
                      <Paper
                        elevation={0}
                        sx={{
                          p: 1.75,
                          borderRadius: 2.5,
                          bgcolor: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                        }}
                      >
                        <Typography variant="caption" fontWeight={800} color="text.secondary" letterSpacing="0.04em" display="block">
                          DROP DESTINATION LOCKED
                        </Typography>
                        <Typography variant="body2" fontWeight={800} sx={{ mt: 0.25 }}>
                          {activeRide.dropAreaLabel || activeRide.dropLocation?.city || 'Drop Area'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Full passenger drop address &amp; Drop navigation unlock after entering the 4-digit Start PIN.
                        </Typography>
                      </Paper>
                    )}

                    <Card sx={{ p: 2 }}>
                      <Stack spacing={1.25}>
                        {!headingToDrop && pickupBlock && (
                          <Alert
                            severity={!liveCoords ? 'warning' : 'info'}
                            icon={!liveCoords ? <GpsOffIcon /> : <LocateIcon />}
                            action={
                              !liveCoords ? (
                                <Button size="small" color="inherit" onClick={() => void geo.pingNow()}>
                                  Refresh GPS
                                </Button>
                              ) : undefined
                            }
                            sx={{ borderRadius: 2, fontSize: '0.78rem' }}
                          >
                            {pickupBlock}
                          </Alert>
                        )}

                        {headingToDrop && dropBlock && (
                          <Alert
                            severity={!liveCoords ? 'warning' : 'info'}
                            icon={!liveCoords ? <GpsOffIcon /> : <LocateIcon />}
                            action={
                              !liveCoords ? (
                                <Button size="small" color="inherit" onClick={() => void geo.pingNow()}>
                                  Refresh GPS
                                </Button>
                              ) : undefined
                            }
                            sx={{ borderRadius: 2, fontSize: '0.78rem' }}
                          >
                            {dropBlock}
                          </Alert>
                        )}

                        {activeRide.status === 'driver_accepted' && (
                          <SwipeToConfirmButton
                            label="Slide When Arrived at Pickup"
                            loadingLabel="Marking Arrived..."
                            helperText="Enabled only within 300 m of passenger pickup."
                            color="orange"
                            disabled={Boolean(pickupBlock) || statusMutation.isPending}
                            isLoading={statusMutation.isPending}
                            onConfirm={() => statusMutation.mutate({ id: rid, status: 'arrived_pickup' })}
                          />
                        )}

                        {activeRide.status === 'arrived_pickup' && (
                          <Button
                            fullWidth
                            size="large"
                            variant="contained"
                            color="secondary"
                            disabled={Boolean(pickupBlock)}
                            onClick={() => setStartOtpOpen(true)}
                            sx={{ fontWeight: 800 }}
                          >
                            Enter Start OTP &amp; Begin Trip
                          </Button>
                        )}

                        {activeRide.status === 'in_progress' && (
                          <SwipeToConfirmButton
                            label="Slide to Complete Ride"
                            loadingLabel="Completing..."
                            helperText="Enabled only within 300 m of drop destination."
                            color="green"
                            disabled={Boolean(dropBlock) || statusMutation.isPending}
                            isLoading={statusMutation.isPending}
                            onConfirm={() => statusMutation.mutate({ id: rid, status: 'completed' })}
                          />
                        )}

                        {activeRide.status !== 'in_progress' && (
                          <Button
                            fullWidth
                            size="small"
                            variant="outlined"
                            color="inherit"
                            startIcon={<IssueIcon sx={{ color: '#D97706' }} />}
                            onClick={() => setIssueOpen(true)}
                            sx={{ color: '#475569', borderColor: '#E2E8F0' }}
                          >
                            Report Ride Issue / Passenger No-Show
                          </Button>
                        )}
                      </Stack>
                    </Card>

                    <StartOtpDialog
                      open={startOtpOpen}
                      rideId={rid}
                      rideCode={activeRide.rideCode}
                      passengerName={activeRide.customerName}
                      coords={liveCoords}
                      onClose={() => setStartOtpOpen(false)}
                      onStarted={() => {
                        setStartOtpOpen(false);
                        setBanner({ severity: 'success', text: 'Start OTP verified! Trip is now in progress.' });
                        invalidateAll();
                      }}
                    />

                    <RideIssueDialog
                      open={issueOpen}
                      rideId={rid}
                      coords={liveCoords}
                      onClose={() => setIssueOpen(false)}
                      onCancelled={() => {
                        setIssueOpen(false);
                        setBanner({ severity: 'success', text: 'Ride issue recorded.' });
                        invalidateAll();
                      }}
                    />
                  </Stack>
                );
              })() : feedTab === 'active' ? (
                incoming.length > 0 ? (
                  <Stack spacing={1.5}>
                    {!liveCoords && (
                      <Alert
                        severity="warning"
                        action={<Button size="small" color="inherit" onClick={() => void geo.pingNow()}>Refresh GPS</Button>}
                      >
                        Turn on live GPS to accept incoming rides.
                      </Alert>
                    )}
                    {incoming.map((r) => {
                      const rid = r.id || r._id;
                      return (
                        <Card key={rid} sx={{ p: 2.25, border: '2px solid #FF8509', bgcolor: '#FFFBF5' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                            <Chip size="small" color="secondary" label="INCOMING RIDE REQUEST" sx={{ fontWeight: 800 }} />
                            <Typography fontWeight={900} className="tnum" color="#EA580C">
                              {formatRupeesFromPaise(r.pricing?.driverPayoutPaise)}
                            </Typography>
                          </Stack>
                          <Typography fontWeight={800} className="tnum">
                            #{r.rideCode} · {r.distanceKm} km
                          </Typography>
                          <Typography variant="body2" sx={{ mt: 0.75 }}>
                            <strong>Pickup:</strong> {r.pickupLocation?.line1}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            <strong>Drop Area:</strong> {r.isDropLocked ? (r.dropAreaLabel || r.dropLocation?.city || 'Unlocks on Start PIN') : r.dropLocation?.line1}
                          </Typography>
                          <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
                            <Button
                              fullWidth
                              variant="outlined"
                              color="error"
                              startIcon={<RejectIcon />}
                              disabled={acceptRejectMutation.isPending}
                              onClick={() => acceptRejectMutation.mutate({ id: rid, action: 'reject' })}
                            >
                              Decline
                            </Button>
                            <Button
                              fullWidth
                              variant="contained"
                              color="secondary"
                              startIcon={<AcceptIcon />}
                              disabled={!liveCoords || acceptRejectMutation.isPending}
                              onClick={() => acceptRejectMutation.mutate({ id: rid, action: 'accept' })}
                            >
                              Accept Ride
                            </Button>
                          </Stack>
                        </Card>
                      );
                    })}
                  </Stack>
                ) : (
                  <Card>
                    <DispatchRadarSearch isOnline={isOnline} />
                  </Card>
                )
              ) : (
                <Card sx={{ p: 2.25 }}>
                  <Typography fontWeight={800} sx={{ mb: 1.5 }}>Completed Rides</Typography>
                  {completed.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No completed rides yet. Go online to receive passenger trips.
                    </Typography>
                  ) : (
                    <Stack divider={<Divider />} spacing={1.25}>
                      {completed.slice(0, 20).map((r) => (
                        <Stack key={r.id || r._id} direction="row" justifyContent="space-between" alignItems="center" sx={{ pt: 0.5 }}>
                          <Box>
                            <Typography variant="body2" fontWeight={800} className="tnum">#{r.rideCode}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {r.distanceKm} km · {r.vehicleLabel}
                            </Typography>
                          </Box>
                          <Typography fontWeight={900} color="#059669" className="tnum">
                            +{formatRupeesFromPaise(r.pricing?.driverPayoutPaise)}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  )}
                </Card>
              )}
            </Stack>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};
