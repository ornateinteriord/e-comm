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
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);
  const [pickupOtp, setPickupOtp] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);

  const isOnline = partner?.availabilityStatus === 'online' || partner?.availabilityStatus === 'on_delivery';

  const refreshProfileAndJobs = async () => {
    try {
      const [meRes, jobsRes] = await Promise.all([
        api.get('/delivery/me').catch(() => null),
        api.get('/carrier/partner/assignments').catch(() => ({ data: { data: { items: [] } } })),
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

  if (role !== 'partner') return <Navigate to="/login?role=partner" replace />;

  const toggleDuty = async (checked: boolean) => {
    setBanner(null);
    try {
      const status = checked ? 'online' : 'offline';
      const resp = await api.patch('/delivery/me/availability', { availabilityStatus: status });
      if (resp.data?.data) updatePartner(resp.data.data);
      else if (partner) updatePartner({ ...partner, availabilityStatus: status });
      setBanner({ severity: 'success', text: checked ? 'You are now ONLINE and ready for VayGo bookings.' : 'You are now OFFLINE.' });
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

  return (
    <Box sx={{ bgcolor: '#F9FAFB', minHeight: 'calc(100vh - 64px)', py: 3, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="md">
        <Stack spacing={2.5}>
          {/* Partner Header & Online Toggle */}
          <Card sx={{ p: 2.5, bgcolor: '#111827', color: '#FFFFFF', border: 0 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} gap={2}>
              <Box>
                <Chip
                  size="small"
                  label={`${partner?.partnerId || ''} · ${String(partner?.status || 'pending').replace(/_/g, ' ').toUpperCase()}`}
                  sx={{ bgcolor: 'rgba(220,38,38,0.22)', color: '#FCA5A5', fontWeight: 800, mb: 0.75 }}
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
                <Button size="small" variant="outlined" onClick={() => void refreshProfileAndJobs()} sx={{ borderColor: 'rgba(255,255,255,0.25)', color: '#FFFFFF', minWidth: 36 }}>
                  <RefreshIcon fontSize="small" />
                </Button>
              </Stack>
            </Stack>
          </Card>

          {banner && <Alert severity={banner.severity} onClose={() => setBanner(null)}>{banner.text}</Alert>}

          {/* Pending Approval / KYC Upload */}
          {(partner?.status !== 'active' || partner?.kycStatus !== 'verified') && (
            <Card sx={{ p: 2.5 }}>
              <Typography fontWeight={800} sx={{ mb: 0.5 }}>KYC Verification ({partner?.kycStatus || 'unverified'})</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Upload your documents so Admin can activate your VayGo account for live bookings.
              </Typography>
              <Grid container spacing={1.25}>
                {[
                  { key: 'drivingLicenseUrl', label: 'Driving License' },
                  { key: 'vehicleRcUrl', label: 'Vehicle RC' },
                  { key: 'idProofUrl', label: 'Aadhaar / ID Proof' },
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

          {/* KPI Summary */}
          <Grid container spacing={1.5}>
            <Grid item xs={4}>
              <Card sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Trips</Typography>
                <Typography variant="h5" fontWeight={900}>{partner?.totalDeliveries ?? completed.length}</Typography>
              </Card>
            </Grid>
            <Grid item xs={4}>
              <Card sx={{ p: 2, textAlign: 'center' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>Earnings</Typography>
                <Typography variant="h5" fontWeight={900} color="#DC2626">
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
              <Card sx={{ p: 2.5 }}>
                <Typography fontWeight={800} sx={{ mb: 1.5 }}>Recent Completed Trips</Typography>
                {completed.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No completed trips yet.</Typography>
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
      </Container>
    </Box>
  );
};
