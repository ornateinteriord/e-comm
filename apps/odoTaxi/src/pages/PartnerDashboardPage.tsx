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
  Close as RejectIcon,
  Navigation as NavigateIcon,
  Refresh as RefreshIcon,
  UploadFile as UploadIcon,
} from '@mui/icons-material';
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

  const isOnline = partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_ride';

  const refresh = async () => {
    try {
      const [meRes, ridesRes] = await Promise.all([
        api.get('/taxi-partners/me').catch(() => null),
        api.get('/taxi/partner/rides').catch(() => ({ data: { data: { items: [] } } })),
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

  if (role !== 'partner') return <Navigate to="/login?role=partner" replace />;

  const toggleDuty = async (checked: boolean) => {
    setBanner(null);
    try {
      const status = checked ? 'online' : 'offline';
      const resp = await api.patch('/taxi-partners/me/availability', { availabilityStatus: status });
      if (resp.data?.data) updatePartner(resp.data.data);
      else if (partner) updatePartner({ ...partner, availabilityStatus: status });
      setBanner({ severity: 'success', text: checked ? 'You are ONLINE and ready for ride requests.' : 'You are OFFLINE.' });
    } catch (err) {
      setBanner({ severity: 'error', text: getApiErrorMessage(err) });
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

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: 3, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="md">
        <Stack spacing={2.5}>
          <Card sx={{ p: 2.5, bgcolor: '#0B0D0E', color: '#FFFFFF', border: 0 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={2}>
              <Box>
                <Chip
                  size="small"
                  label={`${partner?.partnerId || ''} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                  sx={{ bgcolor: 'rgba(255,133,9,0.22)', color: '#FDBA74', fontWeight: 800, mb: 0.75 }}
                />
                <Typography variant="h5" fontWeight={800}>{partner?.name}</Typography>
                <Typography variant="caption" sx={{ color: '#D1D5DB' }}>
                  {partner?.vehicleType} · {partner?.vehicleNumber} · {partner?.city}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(isOnline)}
                      disabled={partner?.status !== 'active'}
                      onChange={(e) => void toggleDuty(e.target.checked)}
                      color="secondary"
                    />
                  }
                  label={
                    <Typography fontWeight={800} sx={{ color: isOnline ? '#34D399' : '#9CA3AF' }}>
                      {isOnline ? 'ONLINE' : 'OFFLINE'}
                    </Typography>
                  }
                />
                <Button size="small" variant="outlined" onClick={() => void refresh()} sx={{ borderColor: 'rgba(255,255,255,0.25)', color: '#FFFFFF', minWidth: 36 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>
          </Card>

          {banner && <Alert severity={banner.severity} onClose={() => setBanner(null)}>{banner.text}</Alert>}

          {(partner?.status !== 'active' || partner?.kycStatus !== 'verified') && (
            <Card sx={{ p: 2.5 }}>
              <Typography fontWeight={800} sx={{ mb: 0.5 }}>KYC Verification ({partner?.kycStatus || 'unverified'})</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Upload your documents so Admin can activate your driver account for live ride requests.
              </Typography>
              <Grid container spacing={1.25}>
                {[
                  { key: 'drivingLicenseUrl', label: 'Driving License' },
                  { key: 'vehicleRcUrl', label: 'Vehicle RC' },
                  { key: 'idProofUrl', label: 'ID Proof' },
                  { key: 'profilePhotoUrl', label: 'Driver Photo' },
                ].map((doc) => {
                  const done = Boolean(partner?.kycDocuments?.[doc.key]);
                  return (
                    <Grid item xs={6} sm={3} key={doc.key}>
                      <Button
                        component="label"
                        fullWidth
                        size="small"
                        variant={done ? 'outlined' : 'contained'}
                        color={done ? 'success' : 'primary'}
                        startIcon={uploadingDoc === doc.key ? <CircularProgress size={14} color="inherit" /> : <UploadIcon />}
                        sx={{ py: 1.2, fontWeight: 700 }}
                      >
                        {done ? `${doc.label} ✓` : doc.label}
                        <input hidden type="file" accept="image/*" onChange={(e) => void handleDocUpload(doc.key, e.target.files?.[0])} />
                      </Button>
                    </Grid>
                  );
                })}
              </Grid>
            </Card>
          )}

          <Grid container spacing={1.5}>
            <Grid item xs={4}>
              <Card sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Trips</Typography>
                <Typography variant="h5" fontWeight={900}>{partner?.totalTrips ?? completed.length}</Typography>
              </Card>
            </Grid>
            <Grid item xs={4}>
              <Card sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Earnings</Typography>
                <Typography variant="h5" fontWeight={900} color="#FF8509">
                  ₹{Math.round((partner?.totalEarningsPaise || 0) / 100)}
                </Typography>
              </Card>
            </Grid>
            <Grid item xs={4}>
              <Card sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Rating</Typography>
                <Typography variant="h5" fontWeight={900}>{(partner?.rating ?? 5).toFixed(1)}</Typography>
              </Card>
            </Grid>
          </Grid>

          {loading ? (
            <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>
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

              <Card sx={{ p: 2.5 }}>
                <Typography fontWeight={800} sx={{ mb: 1.5 }}>Recent Completed Rides</Typography>
                {completed.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No completed rides yet.</Typography>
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
      </Container>
    </Box>
  );
};
