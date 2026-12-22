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
  const [rides, setRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [startOtp, setStartOtp] = useState('');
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

  const isOnline = partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_ride';

  const refresh = async (forceSweep = false) => {
    try {
      const [meRes, ridesRes] = await Promise.all([
        api.get('/taxi-partners/me').catch(() => null),
        api.get('/taxi/partner/rides', {
          params: forceSweep ? { sweep: '1' } : undefined,
        }).catch(() => ({ data: { data: { items: [] } } })),
      ]);
      if (meRes?.data?.data) updatePartner(meRes.data.data);
      setRides(ridesRes?.data?.data?.items || []);
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'partner') {
      void refresh();
      const t = window.setInterval(() => void refresh(), 12_000);
      return () => window.clearInterval(t);
    }
  }, [role]);

  // Send live GPS while online
  useEffect(() => {
    if (role !== 'partner' || !isOnline || !navigator.geolocation) return;
    const sendLoc = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void api.post('/taxi-partners/me/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }).catch(() => undefined);
          const active = rides.find((r) => ['driver_accepted', 'arrived_pickup', 'in_progress'].includes(r.status));
          if (active) {
            void api.post(`/taxi/partner/rides/${active.id || active._id}/location`, {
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
    const timer = window.setInterval(sendLoc, 20_000);
    return () => window.clearInterval(timer);
  }, [role, isOnline, rides.length]);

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
      const resp = await api.patch('/taxi-partners/me/availability', {
        availabilityStatus: status,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      if (resp.data?.data) updatePartner(resp.data.data);
      else if (partner) updatePartner({ ...partner, availabilityStatus: status });
      setBanner({
        severity: 'success',
        text: checked ? 'You are ONLINE and ready for ride requests.' : 'You are OFFLINE.',
      });
      if (checked) {
        await refresh(true);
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
      const resp = await api.post('/taxi-partners/me/documents', fd, {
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
      const resp = await api.post(`/taxi/partner/rides/${id}/${action}`, {});
      setBanner({ severity: 'success', text: resp.data?.message || `Ride ${action}ed.` });
      await refresh();
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusStep = async (id: string, status: 'arrived_pickup' | 'in_progress' | 'completed') => {
    setBusyId(id);
    setBanner(null);
    try {
      const resp = await api.patch(`/taxi/partner/rides/${id}/status`, {
        status,
        startOtp: status === 'in_progress' ? startOtp : undefined,
      });
      setStartOtp('');
      setBanner({ severity: 'success', text: resp.data?.message || 'Ride updated.' });
      await refresh();
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const incoming = rides.filter((r) => r.status === 'driver_assigned');
  const activeRide = rides.find((r) => ['driver_accepted', 'arrived_pickup', 'in_progress'].includes(r.status));
  const completed = rides.filter((r) => r.status === 'completed');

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
              <Card
                sx={{
                  p: { xs: 2, sm: 2.5 },
                  bgcolor: '#0B0D0E',
                  color: '#FFFFFF',
                  border: 0,
                  borderRadius: 3,
                  boxShadow: '0 10px 28px rgba(11, 13, 14, 0.18)',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Chip
                    size="small"
                    label={`${partner?.partnerId || 'DRIVER'} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                    sx={{
                      bgcolor: isActive ? 'rgba(16,185,129,0.2)' : 'rgba(255,133,9,0.22)',
                      color: isActive ? '#6EE7B7' : '#FDBA74',
                      fontWeight: 800,
                      fontSize: '0.68rem',
                      letterSpacing: '0.03em',
                    }}
                  />
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => void refresh()}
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
                        {isOnline ? 'ONLINE · Accepting Rides' : 'OFFLINE'}
                      </Typography>
                      {!isActive && (
                        <Typography variant="caption" sx={{ color: '#FDBA74', fontSize: '0.68rem' }}>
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

              <Grid container spacing={1.25}>
                <Grid item xs={4}>
                  <Card sx={{ p: { xs: 1.5, sm: 2 }, textAlign: 'center', borderRadius: 2.5, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Trips</Typography>
                    <Typography variant="h5" fontWeight={900} sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
                      {partner?.totalTrips ?? completed.length}
                    </Typography>
                  </Card>
                </Grid>
                <Grid item xs={4}>
                  <Card sx={{ p: { xs: 1.5, sm: 2 }, textAlign: 'center', borderRadius: 2.5, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">Earnings</Typography>
                    <Typography variant="h5" fontWeight={900} color="#FF8509" sx={{ fontVariantNumeric: 'tabular-nums', mt: 0.25 }}>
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

              {(partner?.status !== 'active' || partner?.kycStatus !== 'verified') && (
                <Card sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <KycBadgeIcon sx={{ fontSize: 19, color: '#FF8509' }} />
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
                    Status: <strong style={{ textTransform: 'uppercase' }}>{partner?.kycStatus || 'unverified'}</strong> · Upload clear photos so Admin can verify &amp; activate your driver account.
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
                              '&:hover': { borderColor: done ? '#059669' : '#FF8509', bgcolor: done ? '#D1FAE5' : '#FFF7ED' },
                            }}
                          >
                            {busy ? (
                              <CircularProgress size={20} color="secondary" sx={{ mb: 0.75 }} />
                            ) : done ? (
                              <DoneIcon sx={{ fontSize: 22, color: '#059669', mb: 0.5 }} />
                            ) : (
                              <UploadIcon sx={{ fontSize: 22, color: '#64748B', mb: 0.5 }} />
                            )}
                            <Typography variant="caption" fontWeight={800} sx={{ color: done ? '#065F46' : '#0B0D0E', lineHeight: 1.25 }}>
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

          {/* Right Column: Live Requests + Active Ride + Recent Completed Rides */}
          <Grid item xs={12} md={7}>
            <Stack spacing={2}>
          {loading ? (
            <Card sx={{ py: 6, textAlign: 'center', borderRadius: 3 }}><CircularProgress color="secondary" /></Card>
          ) : (
            <>
              {incoming.map((r) => {
                const rid = r.id || r._id;
                return (
                  <Card key={rid} sx={{ p: 2.5, border: '2px solid #FF8509', bgcolor: '#FFF7ED' }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Chip size="small" color="secondary" label="NEW RIDE REQUEST" sx={{ fontWeight: 800 }} />
                      <Typography fontWeight={900}>Earn ₹{Math.round((r.pricing?.driverPayoutPaise || 0) / 100)}</Typography>
                    </Stack>
                    <Typography fontWeight={800}>#{r.rideCode} · {r.distanceKm} km</Typography>
                    <Typography variant="body2" sx={{ mt: 0.5 }}><strong>Pickup:</strong> {r.pickupLocation?.line1}</Typography>
                    <Typography variant="body2"><strong>Drop:</strong> {r.dropLocation?.line1}</Typography>
                    <Stack direction="row" spacing={1.25} sx={{ mt: 2 }}>
                      <Button fullWidth variant="contained" color="secondary" startIcon={<AcceptIcon />} disabled={busyId === rid} onClick={() => void handleAction(rid, 'accept')} sx={{ fontWeight: 800 }}>
                        Accept
                      </Button>
                      <Button fullWidth variant="outlined" color="error" startIcon={<RejectIcon />} disabled={busyId === rid} onClick={() => void handleAction(rid, 'reject')} sx={{ fontWeight: 800 }}>
                        Reject
                      </Button>
                    </Stack>
                  </Card>
                );
              })}

              {activeRide && (() => {
                const rid = activeRide.id || activeRide._id;
                const headingToDrop = activeRide.status === 'in_progress';
                const navTarget = headingToDrop ? activeRide.dropLocation : activeRide.pickupLocation;
                return (
                  <Card sx={{ overflow: 'hidden' }}>
                    <Box sx={{ height: 220 }}>
                      <MapLibreRouteMap pickup={activeRide.pickupLocation} drop={activeRide.dropLocation} height="100%" />
                    </Box>
                    <Box sx={{ p: 2.5 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                        <Box>
                          <Typography fontWeight={800}>Active Ride #{activeRide.rideCode}</Typography>
                          <Chip size="small" label={String(activeRide.status).replace(/_/g, ' ')} color="primary" sx={{ fontWeight: 800, textTransform: 'capitalize', mt: 0.5 }} />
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
                      <Typography variant="body2"><strong>Passenger:</strong> {activeRide.customerName} · {activeRide.customerPhone}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        <strong>{headingToDrop ? 'Drop:' : 'Pickup:'}</strong> {navTarget?.line1}
                      </Typography>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 2 }}>
                        {activeRide.status === 'driver_accepted' && (
                          <Button fullWidth variant="contained" disabled={busyId === rid} onClick={() => void handleStatusStep(rid, 'arrived_pickup')}>
                            Mark Arrived at Pickup
                          </Button>
                        )}
                        {activeRide.status === 'arrived_pickup' && (
                          <>
                            <TextField
                              size="small"
                              placeholder="4-digit Start OTP"
                              value={startOtp}
                              onChange={(e) => setStartOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              sx={{ minWidth: 160 }}
                            />
                            <Button fullWidth variant="contained" color="secondary" disabled={busyId === rid || startOtp.length !== 4} onClick={() => void handleStatusStep(rid, 'in_progress')}>
                              Start Ride
                            </Button>
                          </>
                        )}
                        {activeRide.status === 'in_progress' && (
                          <Button fullWidth variant="contained" color="success" disabled={busyId === rid} onClick={() => void handleStatusStep(rid, 'completed')}>
                            Complete Ride
                          </Button>
                        )}
                      </Stack>
                    </Box>
                  </Card>
                );
              })()}

              <Card sx={{ p: 2.5, borderRadius: 3, border: '1px solid #E5E7EB', boxShadow: 'none' }}>
                <Typography fontWeight={800} sx={{ mb: 1.5 }}>Recent Completed Rides</Typography>
                {completed.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No completed rides yet. Go online to receive ride requests.</Typography>
                ) : (
                  <Stack spacing={1}>
                    {completed.slice(0, 10).map((r) => (
                      <Stack key={r.id || r._id} direction="row" justifyContent="space-between" sx={{ py: 0.75, borderBottom: '1px solid #F3F4F6' }}>
                        <Box>
                          <Typography variant="body2" fontWeight={700}>#{r.rideCode}</Typography>
                          <Typography variant="caption" color="text.secondary">{r.distanceKm} km · {r.vehicleLabel}</Typography>
                        </Box>
                        <Typography fontWeight={800} color="#059669">+₹{Math.round((r.pricing?.driverPayoutPaise || 0) / 100)}</Typography>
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
