import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { compressImageForUpload } from '../utils/compressImage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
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
  ContentCopy as CopyIcon,
  GpsFixed as GpsIcon,
  GpsOff as GpsOffIcon,
  Lock as LockIcon,
  MyLocation as LocateIcon,
  Navigation as NavigateIcon,
  Place as DropIcon,
  Refresh as RefreshIcon,
  Schedule as TimerIcon,
  Storefront as PickupIcon,
  UploadFile as UploadIcon,
  VerifiedUser as KycBadgeIcon,
  WarningAmberRounded as IssueIcon,
} from '@mui/icons-material';
import { DispatchRadarSearch } from '@/components/common/DispatchRadarSearch';
import { SwipeToConfirmButton } from '@/components/common/SwipeToConfirmButton';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';
import { IssueReportDialog } from '@/components/trip/IssueReportDialog';
import { OtpPodDialog } from '@/components/trip/OtpPodDialog';
import { useGeolocationSync } from '@/hooks/useGeolocationSync';
import { api, getApiErrorMessage } from '@/services/api';
import { stopOrderBellAlert } from '@/utils/orderAlertAudio';
import { useAuthStore } from '@/store/useAuthStore';
import { openGoogleMapsNavigation } from '@/utils/googleMaps';
import { registerBackHandler } from '@/utils/nativeBack';
import {
  evaluateStopGeofence,
  formatDestinationZone,
  formatDistanceMetersLabel,
  formatRupeesFromPaise,
  formatStopAddress,
  isAssignmentDropUnlocked,
  calculateStopDistanceMeters,
} from '@/utils/navigation';

const MILESTONES = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'arrived_pickup', label: 'At Pickup' },
  { key: 'picked_up', label: 'Picked Up' },
  { key: 'in_transit', label: 'On Way' },
  { key: 'delivered', label: 'Delivered' },
];

function resolveMilestoneIndex(status: string): number {
  if (status === 'arrived_customer') return 3;
  const idx = MILESTONES.findIndex((s) => s.key === status);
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
  const [checkedParcel, setCheckedParcel] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'pickup' | 'drop' | null>(null);
  const [otpDialogMode, setOtpDialogMode] = useState<'pickup' | 'delivery' | null>(null);
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    return registerBackHandler(() => {
      if (otpDialogMode !== null) {
        setOtpDialogMode(null);
        return true;
      }
      if (issueDialogOpen) {
        setIssueDialogOpen(false);
        return true;
      }
      if (feedTab === 'history') {
        setFeedTab('active');
        return true;
      }
      return false;
    });
  }, [otpDialogMode, issueDialogOpen, feedTab]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const isOnline =
    partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';
  const isActive = partner?.status === 'active' && Boolean(partner?.isActive);
  const isKycVerified = partner?.kycStatus === 'verified';

  const { data: liveProfile } = useQuery({
    queryKey: ['vaygo-partner-me', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/delivery/me');
      return resp.data?.data || null;
    },
    enabled: role === 'partner' && Boolean(partner?.partnerId),
    refetchInterval: 25_000,
  });

  useEffect(() => {
    if (liveProfile) updatePartner(liveProfile);
  }, [liveProfile, updatePartner]);

  const {
    data: assignments = [],
    isLoading,
    refetch: refetchAssignments,
  } = useQuery<any[]>({
    queryKey: ['vaygo-partner-assignments', partner?.partnerId],
    queryFn: async () => {
      const resp = await api.get('/carrier/partner/assignments', {
        params: isOnline ? { sweep: '1' } : undefined,
      });
      return resp.data?.data?.items || [];
    },
    enabled: role === 'partner' && Boolean(partner?.partnerId),
    refetchInterval: isOnline ? 8_000 : 20_000,
    placeholderData: (prev) => prev,
  });

  const incoming = assignments.filter((a) => a.status === 'assigned');
  const activeTrip = assignments.find((a) =>
    ['accepted', 'arrived_pickup', 'picked_up', 'in_transit', 'arrived_customer'].includes(a.status),
  );
  const completed = assignments.filter((a) => a.status === 'delivered');
  const activeTripId = activeTrip ? activeTrip.id || activeTrip._id : null;

  useEffect(() => {
    setCheckedParcel(false);
    setCopiedTarget(null);
  }, [activeTripId]);

  const geo = useGeolocationSync(activeTripId);
  const liveCoords = geo.isGpsReady ? geo.coords : null;

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['vaygo-partner-me'] });
    void queryClient.invalidateQueries({ queryKey: ['vaygo-partner-assignments'] });
  };

  const dutyMutation = useMutation({
    mutationFn: async (checked: boolean) => {
      const coords = checked ? await geo.pingNow() : null;
      if (checked && !coords) {
        throw new Error('Live GPS location is required to go online. Enable Location Services and retry.');
      }
      const resp = await api.patch('/delivery/me/availability', {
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
        text: checked ? 'You are ONLINE and scanning for VayGo bookings.' : 'You are OFFLINE.',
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
        throw new Error('Live GPS is required to accept a booking. Tap Refresh GPS and retry.');
      }
      const resp = await api.post(`/carrier/partner/assignments/${id}/${action}`, {
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      return resp.data;
    },
    onSuccess: (data) => {
      setBanner({ severity: 'success', text: data?.message || 'Booking updated.' });
      invalidateAll();
    },
    onError: (err) => setBanner({ severity: 'error', text: getApiErrorMessage(err) }),
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const coords = await geo.pingNow();
      if (!coords) {
        throw new Error('Fresh live GPS fix is required to confirm this milestone. Turn on Location Services.');
      }
      const resp = await api.patch(`/carrier/partner/assignments/${id}/status`, {
        status,
        lat: coords.lat,
        lng: coords.lng,
      });
      return resp.data;
    },
    onSuccess: (data) => {
      setBanner({ severity: 'success', text: data?.message || 'Trip milestone updated.' });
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
      const resp = await api.post('/delivery/me/documents', fd, {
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

  const handleCopy = async (text: string, target: 'pickup' | 'drop') => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget((p) => (p === target ? null : p)), 1800);
    } catch {
      // ignore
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
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: 'calc(100vh - 64px)', py: { xs: 2, md: 3 }, pb: { xs: 12, md: 6 } }}>
      <Container maxWidth="lg">
        {banner && (
          <Alert severity={banner.severity} onClose={() => setBanner(null)} sx={{ mb: 2, borderRadius: 2.5 }}>
            {banner.text}
          </Alert>
        )}

        <Grid container spacing={2.5} alignItems="flex-start">
          {/* Left Column: Duty Deck + GPS Health + KPIs + KYC */}
          <Grid item xs={12} md={4.5}>
            <Stack spacing={2}>
              <Card
                sx={{
                  p: { xs: 2, sm: 2.25 },
                  bgcolor: '#0F172A',
                  color: '#FFFFFF',
                  border: 0,
                  borderRadius: 3,
                  boxShadow: '0 10px 28px rgba(15, 23, 42, 0.16)',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
                  <Chip
                    size="small"
                    label={`${partner?.partnerId || 'PARTNER'} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                    sx={{
                      bgcolor: isActive ? 'rgba(16,185,129,0.2)' : 'rgba(220,38,38,0.22)',
                      color: isActive ? '#6EE7B7' : '#FCA5A5',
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
                          <GpsOffIcon sx={{ fontSize: '13px !important', color: '#FCA5A5 !important' }} />
                        )
                      }
                      label={geo.isGpsReady ? 'GPS Live' : 'GPS Off'}
                      sx={{
                        height: 26,
                        bgcolor: geo.isGpsReady ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.22)',
                        color: geo.isGpsReady ? '#6EE7B7' : '#FCA5A5',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                      }}
                    />
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => void refetchAssignments()}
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
                <Typography variant="caption" sx={{ color: '#94A3B8', mt: 0.35, display: 'block' }}>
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
                      <Typography fontWeight={800} fontSize="0.86rem" sx={{ color: isOnline ? '#34D399' : '#E2E8F0', lineHeight: 1.2 }}>
                        {isOnline ? 'ONLINE · Ready for Loads' : 'OFFLINE'}
                      </Typography>
                      {(!isActive || !isKycVerified) && (
                        <Typography variant="caption" sx={{ color: '#FCA5A5', fontSize: '0.68rem' }}>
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
                      {partner?.totalDeliveries ?? completed.length}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: 1.5, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Earnings</Typography>
                    <Typography variant="h6" fontWeight={900} color="#DC2626" className="tnum" sx={{ mt: 0.25 }}>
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
                      <KycBadgeIcon sx={{ fontSize: 19, color: '#DC2626' }} />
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
                              '&:hover': { borderColor: done ? '#059669' : '#DC2626', bgcolor: done ? '#D1FAE5' : '#FEF2F2' },
                            }}
                          >
                            {busy ? (
                              <CircularProgress size={20} color="secondary" sx={{ mb: 0.5 }} />
                            ) : done ? (
                              <DoneIcon sx={{ fontSize: 22, color: '#059669', mb: 0.5 }} />
                            ) : (
                              <UploadIcon sx={{ fontSize: 22, color: '#64748B', mb: 0.5 }} />
                            )}
                            <Typography variant="caption" fontWeight={800} sx={{ color: done ? '#065F46' : '#0F172A' }}>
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

          {/* Right Column: Live Dispatch + Active Trip Execution + History */}
          <Grid item xs={12} md={7.5}>
            <Stack spacing={2}>
              {!activeTrip && (
                <Paper elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #E2E8F0', overflow: 'hidden' }}>
                  <Tabs
                    value={feedTab}
                    onChange={(_e, v) => setFeedTab(v)}
                    variant="fullWidth"
                    sx={{ '& .MuiTab-root': { fontWeight: 800, minHeight: 44 } }}
                  >
                    <Tab value="active" label={`Dispatch (${incoming.length})`} />
                    <Tab value="history" label={`Completed (${completed.length})`} />
                  </Tabs>
                </Paper>
              )}

              {isLoading ? (
                <Card sx={{ py: 6, textAlign: 'center' }}><CircularProgress color="secondary" /></Card>
              ) : activeTrip ? (() => {
                const aid = activeTrip.id || activeTrip._id;
                const dropUnlocked = isAssignmentDropUnlocked(activeTrip);
                const milestoneIdx = resolveMilestoneIndex(activeTrip.status);
                const pickupBlockReason = evaluateStopGeofence({
                  milestone: 'pickup',
                  liveCoords,
                  pickupLocation: activeTrip.pickupLocation,
                  dropLocation: activeTrip.dropLocation,
                });
                const customerBlockReason = evaluateStopGeofence({
                  milestone: 'customer',
                  liveCoords,
                  pickupLocation: activeTrip.pickupLocation,
                  dropLocation: activeTrip.dropLocation,
                });
                const targetStop = dropUnlocked ? activeTrip.dropLocation : activeTrip.pickupLocation;
                const distMeters = calculateStopDistanceMeters(
                  liveCoords?.lat,
                  liveCoords?.lng,
                  targetStop?.lat,
                  targetStop?.lng,
                );
                const timerLabel =
                  activeTrip.status === 'arrived_pickup'
                    ? `Wait ${formatElapsed(activeTrip.arrivedPickupAt, nowMs) || '00:00'}`
                    : dropUnlocked
                      ? `Transit ${formatElapsed(activeTrip.pickedUpAt || activeTrip.acceptedAt, nowMs) || '00:00'}`
                      : `Trip ${formatElapsed(activeTrip.acceptedAt, nowMs) || '00:00'}`;

                return (
                  <Stack spacing={1.5}>
                    {/* Compact Stage Header + 5-Step Progress Track */}
                    <Card sx={{ p: 2 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                        <Box>
                          <Typography fontWeight={900} fontSize="1.02rem" className="tnum">
                            #{activeTrip.orderNumber}
                          </Typography>
                          <Typography variant="caption" className="tnum" color="text.secondary" fontWeight={700}>
                            Payout {formatRupeesFromPaise(activeTrip.payoutPaise)}
                            {distMeters !== null ? ` · ${formatDistanceMetersLabel(distMeters)} to ${dropUnlocked ? 'drop' : 'pickup'}` : ''}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            size="small"
                            icon={<TimerIcon sx={{ fontSize: '13px !important' }} />}
                            label={timerLabel}
                            className="tnum"
                            sx={{ height: 24, bgcolor: '#EFF6FF', color: '#1D4ED8', fontWeight: 800, fontSize: '0.7rem' }}
                          />
                          <Chip
                            size="small"
                            label={String(activeTrip.status).replace(/_/g, ' ').toUpperCase()}
                            color={dropUnlocked ? 'success' : 'secondary'}
                            sx={{ height: 24, fontWeight: 800, fontSize: '0.68rem' }}
                          />
                        </Stack>
                      </Stack>

                      <Box
                        sx={{
                          mt: 1.5,
                          display: 'grid',
                          gridTemplateColumns: `repeat(${MILESTONES.length}, 1fr)`,
                          gap: 0.75,
                        }}
                      >
                        {MILESTONES.map((step, idx) => {
                          const done = idx <= milestoneIdx;
                          const cur = idx === milestoneIdx;
                          return (
                            <Box key={step.key} sx={{ textAlign: 'center', minWidth: 0 }}>
                              <Box
                                sx={{
                                  height: 4,
                                  borderRadius: 99,
                                  mb: 0.5,
                                  bgcolor: done ? (idx >= 2 ? '#059669' : '#DC2626') : '#E2E8F0',
                                }}
                              />
                              <Typography
                                variant="caption"
                                noWrap
                                sx={{
                                  display: 'block',
                                  fontSize: '0.64rem',
                                  fontWeight: cur ? 800 : 600,
                                  color: cur ? '#0F172A' : done ? '#475569' : '#94A3B8',
                                }}
                              >
                                {step.key === 'in_transit' && activeTrip.status === 'arrived_customer' ? 'At Drop' : step.label}
                              </Typography>
                            </Box>
                          );
                        })}
                      </Box>
                    </Card>

                    {/* Route Map */}
                    <Card sx={{ p: 1, overflow: 'hidden' }}>
                      <Box sx={{ height: 215, borderRadius: 2, overflow: 'hidden' }}>
                        <MapLibreRouteMap
                          pickup={activeTrip.pickupLocation}
                          drop={dropUnlocked ? activeTrip.dropLocation : null}
                          riderLocation={liveCoords || activeTrip.lastKnownLocation}
                          height="100%"
                        />
                      </Box>
                    </Card>

                    {/* Step 1: Sender Pickup Card + Masked Drop Card */}
                    {!dropUnlocked ? (
                      <>
                        <Card sx={{ p: 2, borderColor: '#FECACA', bgcolor: '#FFFBFB' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                            <Stack direction="row" spacing={0.65} alignItems="center">
                              <PickupIcon sx={{ color: '#DC2626', fontSize: 17 }} />
                              <Typography variant="caption" fontWeight={800} color="#B91C1C" letterSpacing="0.04em">
                                STEP 1 · PICKUP FROM SENDER
                              </Typography>
                            </Stack>
                            <Stack direction="row" spacing={0.75}>
                              <Button
                                size="small"
                                variant="outlined"
                                color="inherit"
                                onClick={() => void handleCopy(formatStopAddress(activeTrip.pickupLocation), 'pickup')}
                                startIcon={<CopyIcon sx={{ fontSize: '13px !important' }} />}
                              >
                                {copiedTarget === 'pickup' ? 'Copied' : 'Copy'}
                              </Button>
                              {activeTrip.pickupLocation?.phone && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="secondary"
                                  component="a"
                                  href={`tel:${activeTrip.pickupLocation.phone}`}
                                  startIcon={<CallIcon sx={{ fontSize: '14px !important' }} />}
                                >
                                  Call
                                </Button>
                              )}
                            </Stack>
                          </Stack>

                          <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 1 }}>
                            {activeTrip.pickupLocation?.name || 'Sender'}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.84rem' }}>
                            {formatStopAddress(activeTrip.pickupLocation)}
                          </Typography>

                          {activeTrip.carrierPackageInfo && (
                            <Paper elevation={0} sx={{ mt: 1.25, p: 1.25, borderRadius: 2, bgcolor: '#FFFBEB', border: '1px solid #FDE68A' }}>
                              <Typography variant="caption" fontWeight={800} color="#92400E" display="block">
                                PARCEL {activeTrip.carrierPackageInfo.isFragile ? '· FRAGILE' : ''} · {activeTrip.carrierPackageInfo.weightLabel}
                              </Typography>
                              <Typography variant="body2" fontWeight={700} fontSize="0.83rem">
                                {activeTrip.carrierPackageInfo.description}
                              </Typography>
                            </Paper>
                          )}

                          <Box
                            onClick={() => setCheckedParcel((v) => !v)}
                            sx={{
                              mt: 1.25,
                              px: 1.25,
                              py: 0.9,
                              borderRadius: 2,
                              border: `1px solid ${checkedParcel ? '#10B981' : '#FCD34D'}`,
                              bgcolor: checkedParcel ? '#ECFDF5' : '#FFFBEB',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1,
                              cursor: 'pointer',
                            }}
                          >
                            <Checkbox checked={checkedParcel} size="small" color="success" sx={{ p: 0.25 }} />
                            <Typography variant="body2" fontWeight={700} fontSize="0.82rem">
                              Confirm parcel load &amp; condition verified at pickup
                            </Typography>
                          </Box>

                          <Button
                            fullWidth
                            variant="outlined"
                            startIcon={<NavigateIcon />}
                            onClick={() =>
                              openGoogleMapsNavigation({
                                lat: activeTrip.pickupLocation?.lat,
                                lng: activeTrip.pickupLocation?.lng,
                                address: formatStopAddress(activeTrip.pickupLocation),
                              })
                            }
                            sx={{ mt: 1.5 }}
                          >
                            Navigate to Pickup in Google Maps
                          </Button>
                        </Card>

                        <Paper elevation={0} sx={{ p: 1.75, borderRadius: 2.5, border: '1px solid #E2E8F0', bgcolor: '#F8FAFC' }}>
                          <Stack direction="row" spacing={1.25} alignItems="flex-start">
                            <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: '#E2E8F0', color: '#64748B', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                              <LockIcon fontSize="small" />
                            </Box>
                            <Box>
                              <Typography variant="caption" fontWeight={800} color="text.secondary" letterSpacing="0.04em">
                                DESTINATION LOCKED
                              </Typography>
                              <Typography fontWeight={800} fontSize="0.92rem">
                                {formatDestinationZone(activeTrip.dropLocation, activeTrip.dropAreaLabel)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                Receiver street address and phone number unlock after verifying Pickup OTP.
                              </Typography>
                            </Box>
                          </Stack>
                        </Paper>
                      </>
                    ) : (
                      /* Step 2: Unlocked Drop Delivery Card */
                      <Card sx={{ p: 2, borderColor: '#A7F3D0' }}>
                        <Alert severity="success" sx={{ mb: 1.5, py: 0.35, fontWeight: 700, borderRadius: 2 }}>
                          Prepaid VayGo Booking — Do NOT collect cash at drop.
                        </Alert>

                        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                          <Stack direction="row" spacing={0.65} alignItems="center">
                            <DropIcon sx={{ color: '#059669', fontSize: 17 }} />
                            <Typography variant="caption" fontWeight={800} color="#047857" letterSpacing="0.04em">
                              STEP 2 · RECEIVER DROP
                            </Typography>
                          </Stack>
                          <Stack direction="row" spacing={0.75}>
                            <Button
                              size="small"
                              variant="outlined"
                              color="inherit"
                              onClick={() => void handleCopy(formatStopAddress(activeTrip.dropLocation), 'drop')}
                              startIcon={<CopyIcon sx={{ fontSize: '13px !important' }} />}
                            >
                              {copiedTarget === 'drop' ? 'Copied' : 'Copy'}
                            </Button>
                            {activeTrip.dropLocation?.phone && (
                              <Button
                                size="small"
                                variant="contained"
                                color="success"
                                component="a"
                                href={`tel:${activeTrip.dropLocation.phone}`}
                                startIcon={<CallIcon sx={{ fontSize: '14px !important' }} />}
                              >
                                Call
                              </Button>
                            )}
                          </Stack>
                        </Stack>

                        <Typography variant="subtitle1" fontWeight={800} sx={{ mt: 1 }}>
                          {activeTrip.dropLocation?.name || 'Receiver'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.84rem' }}>
                          {formatStopAddress(activeTrip.dropLocation)}
                        </Typography>

                        <Button
                          fullWidth
                          variant="outlined"
                          color="success"
                          startIcon={<NavigateIcon />}
                          onClick={() =>
                            openGoogleMapsNavigation({
                              lat: activeTrip.dropLocation?.lat,
                              lng: activeTrip.dropLocation?.lng,
                              address: formatStopAddress(activeTrip.dropLocation),
                            })
                          }
                          sx={{ mt: 1.5 }}
                        >
                          Navigate to Drop in Google Maps
                        </Button>
                      </Card>
                    )}

                    {/* Geofence Guard Banner + Swipe / OTP Action Panel */}
                    <Card sx={{ p: 2 }}>
                      <Stack spacing={1.25}>
                        {!dropUnlocked && pickupBlockReason && (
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
                            {pickupBlockReason}
                          </Alert>
                        )}

                        {dropUnlocked &&
                          (activeTrip.status === 'in_transit' || activeTrip.status === 'arrived_customer') &&
                          customerBlockReason && (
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
                              {customerBlockReason}
                            </Alert>
                          )}

                        {activeTrip.status === 'accepted' && (
                          <SwipeToConfirmButton
                            label="Slide When Arrived at Pickup"
                            loadingLabel="Marking Arrived..."
                            helperText="Enabled only within 300 m of sender pickup."
                            color="red"
                            disabled={Boolean(pickupBlockReason) || statusMutation.isPending}
                            isLoading={statusMutation.isPending}
                            onConfirm={() => statusMutation.mutate({ id: aid, status: 'arrived_pickup' })}
                          />
                        )}

                        {activeTrip.status === 'arrived_pickup' && (
                          <Button
                            fullWidth
                            size="large"
                            variant="contained"
                            color="secondary"
                            disabled={Boolean(pickupBlockReason) || !checkedParcel}
                            onClick={() => setOtpDialogMode('pickup')}
                            sx={{ fontWeight: 800 }}
                          >
                            {!checkedParcel
                              ? 'Tick Parcel Checklist Above First'
                              : 'Verify Pickup OTP & Unlock Drop'}
                          </Button>
                        )}

                        {activeTrip.status === 'picked_up' && (
                          <SwipeToConfirmButton
                            label="Slide to Start Drop Ride"
                            loadingLabel="Starting Transit..."
                            helperText="Slide when departing pickup point with the load."
                            color="blue"
                            disabled={!liveCoords || statusMutation.isPending}
                            isLoading={statusMutation.isPending}
                            onConfirm={() => statusMutation.mutate({ id: aid, status: 'in_transit' })}
                          />
                        )}

                        {activeTrip.status === 'in_transit' && (
                          <SwipeToConfirmButton
                            label="Slide When Arrived at Drop"
                            loadingLabel="Marking Arrived..."
                            helperText="Enabled only within 300 m of receiver drop destination."
                            color="red"
                            disabled={Boolean(customerBlockReason) || statusMutation.isPending}
                            isLoading={statusMutation.isPending}
                            onConfirm={() => statusMutation.mutate({ id: aid, status: 'arrived_customer' })}
                          />
                        )}

                        {activeTrip.status === 'arrived_customer' && (
                          <Button
                            fullWidth
                            size="large"
                            variant="contained"
                            color="success"
                            disabled={Boolean(customerBlockReason)}
                            onClick={() => setOtpDialogMode('delivery')}
                            sx={{ fontWeight: 800 }}
                          >
                            Verify Delivery OTP &amp; Complete Trip
                          </Button>
                        )}

                        <Button
                          fullWidth
                          size="small"
                          variant="outlined"
                          color="inherit"
                          startIcon={<IssueIcon sx={{ color: '#D97706' }} />}
                          onClick={() => setIssueDialogOpen(true)}
                          sx={{ color: '#475569', borderColor: '#E2E8F0' }}
                        >
                          Report an Issue
                        </Button>
                      </Stack>
                    </Card>

                    <OtpPodDialog
                      open={otpDialogMode !== null}
                      mode={otpDialogMode || 'pickup'}
                      assignmentId={aid}
                      orderNumber={activeTrip.orderNumber}
                      contactName={
                        otpDialogMode === 'delivery' ? activeTrip.dropLocation?.name : activeTrip.pickupLocation?.name
                      }
                      receiverPhone={
                        otpDialogMode === 'delivery' ? activeTrip.dropLocation?.phone : undefined
                      }
                      coords={liveCoords}
                      onClose={() => setOtpDialogMode(null)}
                      onSuccess={() => {
                        setOtpDialogMode(null);
                        setBanner({
                          severity: 'success',
                          text:
                            otpDialogMode === 'pickup'
                              ? 'Pickup OTP verified! Receiver drop address is now unlocked.'
                              : 'Delivery verified & completed! Earnings credited.',
                        });
                        invalidateAll();
                      }}
                    />

                    <IssueReportDialog
                      open={issueDialogOpen}
                      assignmentId={aid}
                      coords={liveCoords}
                      onClose={() => setIssueDialogOpen(false)}
                      onReported={() => {
                        setIssueDialogOpen(false);
                        setBanner({ severity: 'success', text: 'Issue reported cleanly.' });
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
                        Turn on live GPS to accept incoming VayGo bookings.
                      </Alert>
                    )}
                    {incoming.map((a) => {
                      const aid = a.id || a._id;
                      return (
                        <Card key={aid} sx={{ p: 2.25, border: '2px solid #DC2626', bgcolor: '#FFFBFB' }}>
                          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                            <Chip size="small" color="secondary" label="INCOMING VAYGO REQUEST" sx={{ fontWeight: 800 }} />
                            <Typography fontWeight={900} className="tnum" color="#DC2626">
                              {formatRupeesFromPaise(a.payoutPaise)}
                            </Typography>
                          </Stack>
                          <Typography fontWeight={800} className="tnum">
                            #{a.orderNumber} · {a.distanceKm} km
                          </Typography>
                          <Typography variant="body2" sx={{ mt: 0.75 }}>
                            <strong>Pickup:</strong> {a.pickupLocation?.line1}, {a.pickupLocation?.city}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            <strong>Drop Zone:</strong> {formatDestinationZone(a.dropLocation, a.dropAreaLabel)}
                          </Typography>
                          <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
                            <Button
                              fullWidth
                              variant="outlined"
                              color="error"
                              startIcon={<RejectIcon />}
                              disabled={acceptRejectMutation.isPending}
                              onClick={() => acceptRejectMutation.mutate({ id: aid, action: 'reject' })}
                            >
                              Decline
                            </Button>
                            <Button
                              fullWidth
                              variant="contained"
                              color="secondary"
                              startIcon={<AcceptIcon />}
                              disabled={!liveCoords || acceptRejectMutation.isPending}
                              onClick={() => acceptRejectMutation.mutate({ id: aid, action: 'accept' })}
                            >
                              Accept Job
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
                  <Typography fontWeight={800} sx={{ mb: 1.5 }}>Completed VayGo Trips</Typography>
                  {completed.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No completed trips yet. Go online to accept VayGo freight bookings.
                    </Typography>
                  ) : (
                    <Stack divider={<Divider />} spacing={1.25}>
                      {completed.slice(0, 20).map((t) => (
                        <Stack key={t.id || t._id} direction="row" justifyContent="space-between" alignItems="center" sx={{ pt: 0.5 }}>
                          <Box>
                            <Typography variant="body2" fontWeight={800} className="tnum">#{t.orderNumber}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {t.pickupLocation?.city} → {t.dropLocation?.city}
                            </Typography>
                          </Box>
                          <Typography fontWeight={900} color="#059669" className="tnum">
                            +{formatRupeesFromPaise(t.payoutPaise)}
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
