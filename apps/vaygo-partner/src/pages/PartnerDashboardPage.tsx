import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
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
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import {
  Check as AcceptIcon,
  CheckCircle as DoneIcon,
  Close as RejectIcon,
  Navigation as NavigateIcon,
  Refresh as RefreshIcon,
  UploadFile as UploadIcon,
  VerifiedUser as KycBadgeIcon,
} from '@mui/icons-material';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
import { openGoogleMapsNavigation } from '@/utils/googleMaps';
import { MapLibreRouteMap } from '@/components/map/MapLibreRouteMap';

export const PartnerDashboardPage: React.FC = () => {
  const { role, partner, updatePartner } = useAuthStore();
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [pickupOtp, setPickupOtp] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [togglingDuty, setTogglingDuty] = useState(false);

  const getCurrentGpsCoords = async (): Promise<{ lat: number; lng: number } | null> => {
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions().catch(() => null);
        if (perm && perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          await Geolocation.requestPermissions().catch(() => null);
        }
        const pos = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 15000,
        });
        return { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
    } catch {
      // Fall through to browser geolocation
    }
    if (!navigator.geolocation) return null;
    return await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 },
      );
    });
  };

  const isOnline = partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';

  const refreshProfileAndJobs = async (forceSweep = false) => {
    try {
      const [meRes, jobsRes] = await Promise.all([
        api.get('/delivery/me').catch(() => null),
        api.get('/carrier/partner/assignments', {
          params: forceSweep ? { sweep: '1' } : undefined,
        }).catch(() => ({ data: { data: { items: [] } } })),
      ]);
      if (meRes?.data?.data) {
        updatePartner(meRes.data.data);
      }
      setAssignments(jobsRes?.data?.data?.items || []);
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'partner') {
      void refreshProfileAndJobs();
      const t = window.setInterval(() => void refreshProfileAndJobs(), 15_000);
      return () => window.clearInterval(t);
    }
  }, [role]);

  // Send live GPS heartbeat while online
  useEffect(() => {
    if (role !== 'partner' || !isOnline || !navigator.geolocation) return;
    const sendLoc = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void api.post('/delivery/me/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }).catch(() => undefined);
          const active = assignments.find((a) => ['accepted', 'arrived_pickup', 'picked_up', 'in_transit', 'arrived_customer'].includes(a.status));
          if (active) {
            void api.post(`/carrier/partner/assignments/${active.id || active._id}/location`, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }).catch(() => undefined);
          }
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 8000 },
      );
    };
    sendLoc();
    const timer = window.setInterval(sendLoc, 25_000);
    return () => window.clearInterval(timer);
  }, [role, isOnline, assignments.length]);

  if (role !== 'partner') return <Navigate to="/login" replace />;

  const toggleDuty = async (checked: boolean) => {
    setBanner(null);
    setTogglingDuty(true);
    try {
      const status = checked ? 'online' : 'offline';
      const coords = checked ? await getCurrentGpsCoords() : null;
      if (checked && !coords) {
        setBanner({
          severity: 'error',
          text: 'Live GPS fix could not be obtained. Turn on Location Services (GPS) and try again.',
        });
        return;
      }
      const resp = await api.patch('/delivery/me/availability', {
        availabilityStatus: status,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      if (resp.data?.data) updatePartner(resp.data.data);
      else if (partner) updatePartner({ ...partner, availabilityStatus: status });
      setBanner({
        severity: 'success',
        text: checked ? 'You are now ONLINE and ready for VayGo bookings.' : 'You are now OFFLINE.',
      });
      if (checked) {
        await refreshProfileAndJobs(true);
      }
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setTogglingDuty(false);
    }
  };

  const handleDocUpload = async (field: string, file?: File) => {
    if (!file) return;
    setUploadingDoc(field);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append(field, file);
      const resp = await api.post('/delivery/me/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (resp.data?.data) updatePartner(resp.data.data);
      setBanner({ severity: 'success', text: 'KYC document uploaded.' });
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setUploadingDoc(null);
    }
  };

  const handleAction = async (id: string, action: 'accept' | 'reject') => {
    setBusyId(id);
    setBanner(null);
    try {
      const resp = await api.post(`/carrier/partner/assignments/${id}/${action}`, {});
      setBanner({ severity: 'success', text: resp.data?.message || `Booking ${action}ed.` });
      await refreshProfileAndJobs();
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusStep = async (id: string, status: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      const resp = await api.patch(`/carrier/partner/assignments/${id}/status`, {
        status,
        pickupOtp: status === 'picked_up' ? pickupOtp : undefined,
      });
      setPickupOtp('');
      setBanner({ severity: 'success', text: resp.data?.message || 'Status updated.' });
      await refreshProfileAndJobs();
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const incoming = assignments.filter((a) => a.status === 'assigned');
  const activeTrip = assignments.find((a) => ['accepted', 'arrived_pickup', 'picked_up', 'in_transit', 'arrived_customer'].includes(a.status));
  const completed = assignments.filter((a) => a.status === 'delivered');

  const isActive = partner?.status === 'active';
  const kycDocs = [
    { key: 'drivingLicenseUrl', label: 'Driving License', hint: 'Front side' },
    { key: 'vehicleRcUrl', label: 'Vehicle RC', hint: 'RC book/card' },
    { key: 'idProofUrl', label: 'Aadhaar / ID', hint: 'Govt. ID proof' },
    { key: 'profilePhotoUrl', label: 'Driver Photo', hint: 'Clear selfie' },
  ];
  const uploadedDocCount = kycDocs.filter((d) => Boolean(partner?.kycDocuments?.[d.key])).length;

  return (
    <Box sx={{ bgcolor: '#F3F4F6', minHeight: 'calc(100vh - 64px)', py: { xs: 2, md: 3.5 }, pb: { xs: 12, md: 6 } }}>
      <Container maxWidth="lg">
        {banner && (
          <Alert severity={banner.severity} onClose={() => setBanner(null)} sx={{ mb: 2, borderRadius: 2.5 }}>
            {banner.text}
          </Alert>
        )}

        <Grid container spacing={2.5} alignItems="flex-start">
          {/* Left Column: Duty Deck + KPIs + KYC */}
          <Grid item xs={12} md={5}>
            <Stack spacing={2}>
              {/* Partner Duty Header (Inspired by E-Shopy Rider deck) */}
              <Card
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  bgcolor: '#111827',
                  color: '#FFFFFF',
                  border: 0,
                  borderRadius: 3,
                  boxShadow: '0 10px 28px rgba(17, 24, 39, 0.16)',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Chip
                    size="small"
                    label={`${partner?.partnerId || 'PARTNER'} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                    sx={{
                      bgcolor: isActive ? 'rgba(16,185,129,0.2)' : 'rgba(220,38,38,0.22)',
                      color: isActive ? '#6EE7B7' : '#FCA5A5',
                      fontWeight: 800,
                      fontSize: '0.68rem',
                      letterSpacing: '0.03em',
                    }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => void refreshProfileAndJobs()}
                    aria-label="Refresh dashboard"
                    sx={{
                      borderColor: 'rgba(255,255,255,0.22)',
                      color: '#FFFFFF',
                      minWidth: 36,
                      width: 36,
                      height: 36,
                      p: 0,
                      borderRadius: 2,
                      '&:hover': { borderColor: 'rgba(255,255,255,0.5)', bgcolor: 'rgba(255,255,255,0.08)' },
                    }}
                  >
                    <RefreshIcon fontSize="small" />
                  </Button>
                </Stack>

                <Typography variant="h5" fontWeight={900} sx={{ lineHeight: 1.2 }}>
                  {partner?.name}
                </Typography>
                <Typography variant="body2" sx={{ color: '#9CA3AF', mt: 0.4 }}>
                  {String(partner?.vehicleType || '').replace(/_/g, ' ').toUpperCase()} · {partner?.vehicleNumber} · {partner?.city}
                </Typography>

                <Box
                  sx={{
                    mt: 2,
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
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: isOnline ? '#10B981' : '#6B7280',
                      }}
                    />
                    <Box>
                      <Typography fontWeight={800} fontSize="0.88rem" sx={{ color: isOnline ? '#34D399' : '#E5E7EB', lineHeight: 1.2 }}>
                        {isOnline ? 'ONLINE · Accepting Loads' : 'OFFLINE'}
                      </Typography>
                      {!isActive && (
                        <Typography variant="caption" sx={{ color: '#FCA5A5', fontSize: '0.68rem' }}>
                          Waiting for Admin KYC activation
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  <FormControlLabel
                    sx={{ m: 0 }}
                    control={
                      <Switch
                        checked={Boolean(isOnline)}
                        disabled={!isActive || togglingDuty}
                        onChange={(e) => void toggleDuty(e.target.checked)}
                        color="success"
                      />
                    }
                    label=""
                  />
                </Box>
              </Card>

              {/* KPI Summary Row */}
              <Grid container spacing={1.25}>
                <Grid item xs={4}>
                  <Card sx={{ p: { xs: 1.5, sm: 2 }, textAlign: 'center', borderRadius: 2.5, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Trips</Typography>
                    <Typography variant="h5" fontWeight={900} sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                      {partner?.totalDeliveries ?? completed.length}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: { xs: 1.5, sm: 2 }, textAlign: 'center', borderRadius: 2.5, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Earnings</Typography>
                    <Typography variant="h5" fontWeight={900} color="#DC2626" sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                      ₹{Math.round((partner?.totalEarningsPaise || 0) / 100)}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: { xs: 1.5, sm: 2 }, textAlign: 'center', borderRadius: 2.5, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Rating</Typography>
                    <Typography variant="h5" fontWeight={900} sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                      {(partner?.rating ?? 5).toFixed(1)}
                    </Typography>
                  </Card>
                </Grid>
              </Grid>

              {/* Pending Approval / KYC Upload Checklist */}
              {(partner?.status !== 'active' || partner?.kycStatus !== 'verified') && (
                <Card sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <KycBadgeIcon sx={{ fontSize: 19, color: '#DC2626' }} />
                      <Typography fontWeight={800} fontSize="0.98rem">KYC Verification</Typography>
                    </Stack>
                    <Chip
                      size="small"
                      label={`${uploadedDocCount}/${kycDocs.length} Uploaded`}
                      color={uploadedDocCount === kycDocs.length ? 'success' : 'warning'}
                      sx={{ fontWeight: 800, fontSize: '0.68rem', height: 22 }}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.75 }}>
                    Status: <strong style={{ textTransform: 'uppercase' }}>{partner?.kycStatus || 'unverified'}</strong> · Upload clear photos so Admin can verify &amp; activate your account.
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
                              height: '100%',
                              minHeight: 102,
                              p: 1.25,
                              borderRadius: 2.5,
                              cursor: busy ? 'wait' : 'pointer',
                              border: `1.5px ${done ? 'solid #10B981' : 'dashed #CBD5E1'}`,
                              bgcolor: done ? '#ECFDF5' : '#F8FAFC',
                              transition: 'all 0.15s ease',
                              '&:hover': { borderColor: done ? '#059669' : '#DC2626', bgcolor: done ? '#D1FAE5' : '#FEF2F2' },
                            }}
                          >
                            {busy ? (
                              <CircularProgress size={20} color="secondary" sx={{ mb: 0.75 }} />
                            ) : done ? (
                              <DoneIcon sx={{ fontSize: 22, color: '#059669', mb: 0.5 }} />
                            ) : (
                              <UploadIcon sx={{ fontSize: 22, color: '#64748B', mb: 0.5 }} />
                            )}
                            <Typography variant="caption" fontWeight={800} sx={{ color: done ? '#065F46' : '#111827', lineHeight: 1.25 }}>
                              {doc.label}
                            </Typography>
                            <Typography variant="caption" sx={{ fontSize: '0.66rem', color: done ? '#047857' : '#64748B', mt: 0.25 }}>
                              {done ? 'Uploaded ✓' : doc.hint}
                            </Typography>
                            <input
                              hidden
                              type="file"
                              accept="image/*"
                              disabled={busy}
                              onChange={(e) => void handleDocUpload(doc.key, e.target.files?.[0])}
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

          {/* Right Column: Live Requests + Active Trip + Recent Completed Trips */}
          <Grid item xs={12} md={7}>
            <Stack spacing={2}>
          {loading ? (
            <Card sx={{ py: 6, textAlign: 'center', borderRadius: 3 }}><CircularProgress color="secondary" /></Card>
          ) : (
            <>
              {/* Incoming Booking Requests */}
              {incoming.map((a) => {
                const aid = a.id || a._id;
                return (
                  <Card key={aid} sx={{ p: 2.5, border: '2px solid #DC2626', bgcolor: '#FEF2F2' }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Chip size="small" color="secondary" label="NEW VAYGO REQUEST" sx={{ fontWeight: 800 }} />
                      <Typography fontWeight={900}>Payout ₹{Math.round((a.payoutPaise || 0) / 100)}</Typography>
                    </Stack>
                    <Typography fontWeight={800}>#{a.orderNumber} · {a.distanceKm} km</Typography>
                    <Typography variant="body2" sx={{ mt: 0.5 }}><strong>Pickup:</strong> {a.pickupLocation?.line1}, {a.pickupLocation?.city}</Typography>
                    <Typography variant="body2"><strong>Drop:</strong> {a.dropLocation?.line1}, {a.dropLocation?.city}</Typography>
                    <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
                      <Button
                        fullWidth
                        variant="contained"
                        color="secondary"
                        startIcon={<AcceptIcon />}
                        disabled={busyId === aid}
                        onClick={() => void handleAction(aid, 'accept')}
                        sx={{ fontWeight: 800 }}
                      >
                        Accept
                      </Button>
                      <Button
                        fullWidth
                        variant="outlined"
                        color="error"
                        startIcon={<RejectIcon />}
                        disabled={busyId === aid}
                        onClick={() => void handleAction(aid, 'reject')}
                        sx={{ fontWeight: 800 }}
                      >
                        Reject
                      </Button>
                    </Stack>
                  </Card>
                );
              })}

              {/* Active Trip Card + Google Maps Navigate */}
              {activeTrip && (() => {
                const aid = activeTrip.id || activeTrip._id;
                const headingToDrop = ['picked_up', 'in_transit', 'arrived_customer'].includes(activeTrip.status);
                const navTarget = headingToDrop ? activeTrip.dropLocation : activeTrip.pickupLocation;
                return (
                  <Card sx={{ overflow: 'hidden' }}>
                    <Box sx={{ height: 220 }}>
                      <MapLibreRouteMap pickup={activeTrip.pickupLocation} drop={activeTrip.dropLocation} height="100%" />
                    </Box>
                    <Box sx={{ p: 2.5 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                        <Box>
                          <Typography fontWeight={800}>Active Trip #{activeTrip.orderNumber}</Typography>
                          <Chip size="small" label={String(activeTrip.status).replace(/_/g, ' ')} color="primary" sx={{ fontWeight: 800, textTransform: 'capitalize', mt: 0.5 }} />
                        </Box>
                        <Button
                          variant="contained"
                          color="secondary"
                          startIcon={<NavigateIcon />}
                          onClick={() =>
                            openGoogleMapsNavigation({
                              lat: navTarget?.lat,
                              lng: navTarget?.lng,
                              address: `${navTarget?.line1 || ''}, ${navTarget?.city || ''}`,
                            })
                          }
                          sx={{ fontWeight: 800 }}
                        >
                          Navigate ({headingToDrop ? 'Drop' : 'Pickup'})
                        </Button>
                      </Stack>

                      <Divider sx={{ my: 2 }} />
                      <Typography variant="body2"><strong>{headingToDrop ? 'Drop Address' : 'Pickup Address'}:</strong> {navTarget?.line1}, {navTarget?.city}</Typography>
                      <Typography variant="body2" color="text.secondary">Contact: {navTarget?.name} · {navTarget?.phone}</Typography>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 2 }}>
                        {activeTrip.status === 'accepted' && (
                          <Button fullWidth variant="contained" disabled={busyId === aid} onClick={() => void handleStatusStep(aid, 'arrived_pickup')}>
                            Mark Arrived at Pickup
                          </Button>
                        )}
                        {activeTrip.status === 'arrived_pickup' && (
                          <>
                            <TextField
                              size="small"
                              placeholder="4-digit Pickup OTP"
                              value={pickupOtp}
                              onChange={(e) => setPickupOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              sx={{ minWidth: 160 }}
                            />
                            <Button fullWidth variant="contained" color="secondary" disabled={busyId === aid} onClick={() => void handleStatusStep(aid, 'picked_up')}>
                              Confirm Pickup
                            </Button>
                          </>
                        )}
                        {activeTrip.status === 'picked_up' && (
                          <Button fullWidth variant="contained" disabled={busyId === aid} onClick={() => void handleStatusStep(aid, 'in_transit')}>
                            Start Transit
                          </Button>
                        )}
                        {activeTrip.status === 'in_transit' && (
                          <Button fullWidth variant="contained" disabled={busyId === aid} onClick={() => void handleStatusStep(aid, 'arrived_customer')}>
                            Arrived at Drop
                          </Button>
                        )}
                        {activeTrip.status === 'arrived_customer' && (
                          <Button fullWidth variant="contained" color="success" disabled={busyId === aid} onClick={() => void handleStatusStep(aid, 'delivered')}>
                            Complete Delivery
                          </Button>
                        )}
                      </Stack>
                    </Box>
                  </Card>
                );
              })()}

              {/* Completed Trip History */}
              <Card sx={{ p: 2.5, borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                <Typography fontWeight={800} sx={{ mb: 1.5 }}>Recent Completed Trips</Typography>
                {completed.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No completed trips yet. Go online to receive VayGo bookings.</Typography>
                ) : (
                  <Stack spacing={1}>
                    {completed.slice(0, 10).map((t) => (
                      <Stack key={t.id || t._id} direction="row" justifyContent="space-between" sx={{ py: 0.75, borderBottom: '1px solid #F3F4F6' }}>
                        <Box>
                          <Typography variant="body2" fontWeight={700}>#{t.orderNumber}</Typography>
                          <Typography variant="caption" color="text.secondary">{t.pickupLocation?.city} → {t.dropLocation?.city}</Typography>
                        </Box>
                        <Typography fontWeight={800} color="#059669">+₹{Math.round((t.payoutPaise || 0) / 100)}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Card>
            </>
          )}
            </Stack>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
};
