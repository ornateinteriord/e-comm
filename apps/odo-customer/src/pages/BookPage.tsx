import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  GpsFixed as GpsIcon,
  Group as SeatsIcon,
  LocalTaxi as TaxiIcon,
  Lock as LockIcon,
  SwapVert as SwapIcon,
  VerifiedUser as VerifiedIcon,
} from '@mui/icons-material';
import { useAuthStore, type CustomerProfile } from '@/store/useAuthStore';
import { useBookingStore } from '@/store/useBookingStore';
import { api, getApiErrorMessage } from '@/services/api';
import { TAXI_VEHICLE_MAP } from '@/data/vehicles';
import {
  MapLibreRouteMap,
  MapPinPickerDrawer,
  type PickedMapAddress,
  type StopLocation,
} from '@/components/map/MapLibreRouteMap';
import { BookingAuthSheet } from '@/components/auth/BookingAuthSheet';
import { fetchCurrentGpsAddress } from '@/utils/gpsAddress';
import { launchTaxiRazorpayCheckout } from '@/utils/razorpay';
import { registerBackHandler } from '@/utils/nativeBack';
import { isNativeApp } from '@/utils/platform';

interface TaxiQuoteOption {
  vehicleType: string;
  label: string;
  subtitle: string;
  seats: number;
  distanceKm: number;
  etaMinutes: number;
  estimatedTripMinutes: number;
  nearbyDriversCount: number;
  nearestDriverKm?: number;
  noExactMatch: boolean;
  noMatchMessage?: string;
  baseFarePaise: number;
  distanceFarePaise: number;
  gstPaise: number;
  totalFarePaise: number;
}

const rupees = (paise: number) => `₹${Math.round((paise || 0) / 100)}`;

export const BookPage: React.FC = () => {
  const { role, user } = useAuthStore();
  const navigate = useNavigate();
  const native = isNativeApp();

  const {
    pickup,
    drop,
    selectedType,
    setPickup,
    setDrop,
    swapStops,
    setSelectedType,
    resetDraft,
  } = useBookingStore();

  const [step, setStep] = useState<'route' | 'rides'>('route');
  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'drop' | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteData, setQuoteData] = useState<{
    distanceKm: number;
    estimatedDurationMin: number;
    vehicles: TaxiQuoteOption[];
  } | null>(null);

  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const pendingResumeRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [riderPhoneOverride, setRiderPhoneOverride] = useState('');

  useEffect(() => {
    return registerBackHandler(() => {
      if (pickerTarget !== null) {
        setPickerTarget(null);
        return true;
      }
      if (authSheetOpen) {
        pendingResumeRef.current = false;
        setAuthSheetOpen(false);
        return true;
      }
      if (step === 'rides') {
        setStep('route');
        return true;
      }
      return false;
    });
  }, [pickerTarget, authSheetOpen, step]);

  // Pre-fill passenger contact details when signed in
  useEffect(() => {
    if (role === 'customer' && user) {
      const digits = (user.phone || user.mobileNumber || '').replace(/\D/g, '').slice(-10);
      setPickup((p) => ({
        ...p,
        name: p.name || user.name || 'Passenger',
        phone: p.phone || digits,
      }));
      if (digits && !riderPhoneOverride) {
        setRiderPhoneOverride(digits);
      }
    }
  }, [role, user, setPickup, riderPhoneOverride]);

  // Auto-seed current GPS pickup on initial load if empty
  const autoSeedAttempted = useRef(false);
  const handleDetectCurrentPickup = useCallback(async () => {
    setDetectingGps(true);
    try {
      const gps = await fetchCurrentGpsAddress();
      setPickup((p) => ({
        ...p,
        line1: gps.line1,
        city: gps.city || p.city || 'Bengaluru',
        state: gps.state || p.state || 'Karnataka',
        pincode: gps.pincode || p.pincode || '560001',
        lat: gps.lat,
        lng: gps.lng,
      }));
    } catch {
      // User can tap pickup row to pick on map
    } finally {
      setDetectingGps(false);
    }
  }, [setPickup]);

  useEffect(() => {
    if (!autoSeedAttempted.current && !pickup.line1) {
      autoSeedAttempted.current = true;
      void handleDetectCurrentPickup();
    }
  }, [pickup.line1, handleDetectCurrentPickup]);

  const fetchTaxiQuote = useCallback(async () => {
    if (!pickup.line1 || !drop.line1) return;
    setQuoteError('');
    setQuoteLoading(true);
    try {
      const resp = await api.post('/taxi/quote', {
        pickupLocation: {
          line1: pickup.line1,
          city: pickup.city || 'Bengaluru',
          state: pickup.state || 'Karnataka',
          pincode: pickup.pincode || '560001',
          lat: pickup.lat,
          lng: pickup.lng,
        },
        dropLocation: {
          line1: drop.line1,
          city: drop.city || pickup.city || 'Bengaluru',
          state: drop.state || 'Karnataka',
          pincode: drop.pincode || '560002',
          lat: drop.lat,
          lng: drop.lng,
        },
      });
      const data = resp.data?.data;
      setQuoteData(data);
      const list: TaxiQuoteOption[] = data?.vehicles || [];
      if (list.length > 0 && (!selectedType || !list.some((v) => v.vehicleType === selectedType))) {
        setSelectedType(list[0].vehicleType);
      }
      setStep('rides');
    } catch (err) {
      setQuoteError(getApiErrorMessage(err));
    } finally {
      setQuoteLoading(false);
    }
  }, [pickup, drop, selectedType, setSelectedType]);

  // Automatically fetch rides once both pickup & drop are selected via map picker
  const handlePickedAddress = (picked: PickedMapAddress) => {
    const patch: Partial<StopLocation> = {
      line1: picked.line1,
      city: picked.city || 'Bengaluru',
      state: picked.state || 'Karnataka',
      pincode: picked.pincode || '560001',
      lat: picked.lat,
      lng: picked.lng,
    };
    const nextPickup = pickerTarget === 'pickup' ? { ...pickup, ...patch } : pickup;
    const nextDrop = pickerTarget === 'drop' ? { ...drop, ...patch } : drop;

    if (pickerTarget === 'pickup') {
      setPickup(nextPickup);
    } else if (pickerTarget === 'drop') {
      setDrop(nextDrop);
    }
    setPickerTarget(null);

    if (nextPickup.line1 && nextDrop.line1) {
      // Trigger quote immediately on next tick once both map pins exist
      setTimeout(() => {
        void (async () => {
          setQuoteError('');
          setQuoteLoading(true);
          try {
            const resp = await api.post('/taxi/quote', {
              pickupLocation: {
                line1: nextPickup.line1,
                city: nextPickup.city || 'Bengaluru',
                state: nextPickup.state || 'Karnataka',
                pincode: nextPickup.pincode || '560001',
                lat: nextPickup.lat,
                lng: nextPickup.lng,
              },
              dropLocation: {
                line1: nextDrop.line1,
                city: nextDrop.city || nextPickup.city || 'Bengaluru',
                state: nextDrop.state || 'Karnataka',
                pincode: nextDrop.pincode || '560002',
                lat: nextDrop.lat,
                lng: nextDrop.lng,
              },
            });
            const data = resp.data?.data;
            setQuoteData(data);
            const list: TaxiQuoteOption[] = data?.vehicles || [];
            if (list.length > 0 && (!selectedType || !list.some((v) => v.vehicleType === selectedType))) {
              setSelectedType(list[0].vehicleType);
            }
            setStep('rides');
          } catch (err) {
            setQuoteError(getApiErrorMessage(err));
          } finally {
            setQuoteLoading(false);
          }
        })();
      }, 20);
    }
  };

  const selectedRideOption = useMemo(
    () => quoteData?.vehicles.find((v) => v.vehicleType === selectedType) || quoteData?.vehicles[0],
    [quoteData, selectedType],
  );

  const executeCheckout = useCallback(
    async (authedUser?: CustomerProfile | null) => {
      if (!selectedRideOption) return;
      const activeUser = authedUser || user;
      const phoneDigits = (
        riderPhoneOverride ||
        pickup.phone ||
        activeUser?.phone ||
        activeUser?.mobileNumber ||
        ''
      )
        .replace(/\D/g, '')
        .slice(-10);

      setSubmitError('');
      setSubmitting(true);
      try {
        const resp = await api.post('/taxi/rides', {
          vehicleType: selectedRideOption.vehicleType,
          pickupLocation: {
            ...pickup,
            name: pickup.name || activeUser?.name || 'Passenger',
            phone: phoneDigits || '9999999999',
            city: pickup.city || 'Bengaluru',
            state: pickup.state || 'Karnataka',
            pincode: pickup.pincode || '560001',
          },
          dropLocation: {
            ...drop,
            name: drop.name || activeUser?.name || 'Passenger',
            phone: phoneDigits || '9999999999',
            city: drop.city || pickup.city || 'Bengaluru',
            state: drop.state || 'Karnataka',
            pincode: drop.pincode || '560002',
          },
        });

        const ride = resp.data?.data;
        if (!ride) throw new Error('Could not initialize ride.');
        const rid = ride.id || ride._id || ride.rideCode;

        await launchTaxiRazorpayCheckout({
          ride,
          onSuccess: (verifiedRide) => {
            setSubmitting(false);
            resetDraft();
            const finalId = verifiedRide?.id || verifiedRide?._id || rid;
            navigate(`/rides/${finalId}`, { replace: true });
          },
          onError: (msg) => {
            setSubmitting(false);
            setSubmitError(msg);
          },
          onDismiss: () => {
            setSubmitting(false);
            navigate(`/rides/${rid}`);
          },
        });
      } catch (err) {
        setSubmitting(false);
        setSubmitError(getApiErrorMessage(err));
      }
    },
    [selectedRideOption, user, riderPhoneOverride, pickup, drop, navigate, resetDraft],
  );

  const handleBookRideClick = () => {
    if (!selectedRideOption) return;
    setSubmitError('');

    if (role !== 'customer' || !user) {
      pendingResumeRef.current = true;
      setAuthSheetOpen(true);
      return;
    }
    void executeCheckout(user);
  };

  return (
    <Box
      sx={{
        position: 'relative',
        display: { xs: 'flex', md: 'grid' },
        flexDirection: 'column',
        gridTemplateColumns: { md: 'minmax(0, 1fr) 440px', lg: 'minmax(0, 1fr) 470px' },
        height: {
          xs: native ? 'calc(100dvh - 58px)' : 'calc(100dvh - 118px)',
          md: 'calc(100vh - 64px)',
        },
        overflow: 'hidden',
        bgcolor: '#F7F8FA',
      }}
    >
      {/* Floating APK Header Pill (only in Capacitor native APK) */}
      {native && (
        <Box
          sx={{
            position: 'fixed',
            top: 'calc(env(safe-area-inset-top, 0px) + 10px)',
            left: 12,
            right: 12,
            zIndex: 1100,
            pointerEvents: 'none',
            display: { xs: 'flex', md: 'none' },
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box
            sx={{
              pointerEvents: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              px: 1.4,
              py: 0.7,
              borderRadius: 99,
              bgcolor: 'rgba(255,255,255,0.95)',
              backdropFilter: 'blur(12px)',
              border: '1px solid #E2E8F0',
              boxShadow: '0 8px 20px -10px rgba(11,13,14,0.28)',
            }}
          >
            <Box
              component="img"
              src="/odootaxi-logo.png"
              alt="ODOO Taxi"
              sx={{ height: 22, width: 'auto', objectFit: 'contain' }}
            />
          </Box>

          {role === 'customer' && user ? (
            <Button
              component={RouterLink}
              to="/profile"
              size="small"
              sx={{
                pointerEvents: 'auto',
                minHeight: 36,
                px: 1.2,
                borderRadius: 99,
                bgcolor: 'rgba(255,255,255,0.95)',
                backdropFilter: 'blur(12px)',
                border: '1px solid #E2E8F0',
                color: '#0B0D0E',
                fontWeight: 800,
                fontSize: '0.78rem',
                gap: 0.75,
                boxShadow: '0 8px 20px -10px rgba(11,13,14,0.28)',
              }}
            >
              <Avatar sx={{ width: 22, height: 22, bgcolor: '#0B0D0E', color: '#FF8509', fontSize: '0.7rem', fontWeight: 900 }}>
                {user.name.charAt(0).toUpperCase()}
              </Avatar>
              <span style={{ maxWidth: 96, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name.split(' ')[0]}
              </span>
            </Button>
          ) : (
            <Button
              size="small"
              onClick={() => setAuthSheetOpen(true)}
              sx={{
                pointerEvents: 'auto',
                minHeight: 36,
                px: 1.5,
                borderRadius: 99,
                bgcolor: '#0B0D0E',
                color: '#FF8509',
                fontWeight: 800,
                fontSize: '0.78rem',
                boxShadow: '0 8px 20px -10px rgba(11,13,14,0.45)',
              }}
            >
              Sign In
            </Button>
          )}
        </Box>
      )}

      {/* Map Canvas */}
      <Box
        sx={{
          position: 'relative',
          flex: { xs: step === 'route' ? '1 1 56%' : '0 0 38%', md: 'unset' },
          minHeight: { xs: step === 'route' ? 240 : 180, md: '100%' },
          height: { md: '100%' },
          order: { xs: 1, md: 2 },
        }}
      >
        <MapLibreRouteMap
          pickup={pickup.line1 ? pickup : null}
          drop={drop.line1 ? drop : null}
          driverLocation={null}
          height="100%"
          borderRadius={0}
          onRecenterGps={handleDetectCurrentPickup}
        />

        {quoteData && (
          <Chip
            size="small"
            label={`${quoteData.distanceKm} km · ~${quoteData.estimatedDurationMin} min ride`}
            className="tnum"
            sx={{
              position: 'absolute',
              top: native ? { xs: 62, md: 16 } : 16,
              left: 16,
              bgcolor: 'rgba(11,13,14,0.9)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '0.76rem',
              backdropFilter: 'blur(8px)',
              boxShadow: '0 8px 18px -6px rgba(11,13,14,0.45)',
            }}
          />
        )}
      </Box>

      {/* Bottom Interactive Uber/Ola Style Dock */}
      <Box
        sx={{
          position: 'relative',
          zIndex: 20,
          order: { xs: 2, md: 1 },
          bgcolor: '#FFFFFF',
          borderTopLeftRadius: { xs: 22, md: 0 },
          borderTopRightRadius: { xs: 22, md: 0 },
          mt: { xs: -2.2, md: 0 },
          borderRight: { md: '1px solid #E2E8F0' },
          boxShadow: { xs: '0 -12px 32px -12px rgba(11,13,14,0.22)', md: 'none' },
          display: 'flex',
          flexDirection: 'column',
          maxHeight: { xs: step === 'route' ? '58%' : '70%', md: '100%' },
          height: { md: '100%' },
          overflow: 'hidden',
        }}
      >
        <Box sx={{ display: { xs: 'flex', md: 'none' }, justifyContent: 'center', pt: 1, pb: 0.25 }}>
          <Box sx={{ width: 38, height: 4, borderRadius: 99, bgcolor: '#CBD5E1' }} />
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 2, sm: 2.5 }, py: { xs: 1.25, md: 2.25 } }}>
          {step === 'route' && (
            <Stack spacing={1.75}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography variant="h6" fontWeight={900} color="#0B0D0E" sx={{ lineHeight: 1.15 }}>
                    Where are you heading?
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Pin pickup &amp; drop directly on the map to view instant fares.
                  </Typography>
                </Box>
                <TaxiIcon sx={{ color: '#FF8509', fontSize: 28 }} />
              </Stack>

              {/* Signature: Precision-Aligned Uber/Ola Route Well */}
              <Box
                sx={{
                  position: 'relative',
                  borderRadius: 2.5,
                  border: '1px solid #CBD5E1',
                  bgcolor: '#FFFFFF',
                  overflow: 'hidden',
                  boxShadow: '0 2px 10px -4px rgba(11,13,14,0.06)',
                }}
              >
                {/* Row 1: Pickup */}
                <Box
                  role="button"
                  tabIndex={0}
                  onClick={() => setPickerTarget('pickup')}
                  onKeyDown={(e) => e.key === 'Enter' && setPickerTarget('pickup')}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr) 44px',
                    alignItems: 'stretch',
                    cursor: 'pointer',
                    bgcolor: '#F8FAFC',
                    '&:hover': { bgcolor: '#F1F5F9' },
                  }}
                >
                  <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <Box sx={{ flex: 1 }} />
                    <Box
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        bgcolor: '#059669',
                        border: '3px solid #D1FAE5',
                        zIndex: 2,
                        flexShrink: 0,
                      }}
                    />
                    <Box sx={{ flex: 1, width: 0, borderLeft: '2px dashed #CBD5E1', my: '1px' }} />
                  </Box>
                  <Box sx={{ py: 1.35, minWidth: 0, borderBottom: '1px solid #E2E8F0' }}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        letterSpacing: '0.07em',
                        color: '#059669',
                        textTransform: 'uppercase',
                      }}
                    >
                      Pickup Spot
                    </Typography>
                    <Typography variant="body2" fontWeight={700} noWrap sx={{ color: pickup.line1 ? '#0B0D0E' : '#64748B', fontSize: '0.88rem' }}>
                      {detectingGps && !pickup.line1
                        ? 'Detecting live GPS pickup...'
                        : pickup.line1
                          ? `${pickup.line1}${pickup.city ? `, ${pickup.city}` : ''}`
                          : 'Tap to pin pickup on map'}
                    </Typography>
                  </Box>
                  <Box sx={{ borderBottom: '1px solid #E2E8F0' }} />
                </Box>

                {/* Row 2: Drop */}
                <Box
                  role="button"
                  tabIndex={0}
                  onClick={() => setPickerTarget('drop')}
                  onKeyDown={(e) => e.key === 'Enter' && setPickerTarget('drop')}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr) 44px',
                    alignItems: 'stretch',
                    cursor: 'pointer',
                    bgcolor: '#FFFFFF',
                    '&:hover': { bgcolor: '#FFF7ED' },
                  }}
                >
                  <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <Box sx={{ flex: 1, width: 0, borderLeft: '2px dashed #CBD5E1', my: '1px' }} />
                    <Box
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '3px',
                        bgcolor: '#FF8509',
                        border: '3px solid #FFEDD5',
                        zIndex: 2,
                        flexShrink: 0,
                      }}
                    />
                    <Box sx={{ flex: 1 }} />
                  </Box>
                  <Box sx={{ py: 1.45, minWidth: 0 }}>
                    <Typography
                      variant="caption"
                      sx={{
                        display: 'block',
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        letterSpacing: '0.07em',
                        color: '#EA580C',
                        textTransform: 'uppercase',
                      }}
                    >
                      Drop Destination
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={drop.line1 ? 700 : 800}
                      noWrap
                      sx={{ color: drop.line1 ? '#0B0D0E' : '#EA580C', fontSize: '0.88rem' }}
                    >
                      {drop.line1
                        ? `${drop.line1}${drop.city ? `, ${drop.city}` : ''}`
                        : 'Where to? Search or pin on map →'}
                    </Typography>
                  </Box>
                  <Box />
                </Box>

                <IconButton
                  size="small"
                  aria-label="Swap pickup and drop"
                  onClick={swapStops}
                  sx={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    bgcolor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    width: 32,
                    height: 32,
                    boxShadow: '0 2px 6px rgba(11,13,14,0.08)',
                  }}
                >
                  <SwapIcon sx={{ fontSize: 17, color: '#0B0D0E' }} />
                </IconButton>
              </Box>

              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: -0.5 }}>
                <Button
                  size="small"
                  onClick={handleDetectCurrentPickup}
                  disabled={detectingGps}
                  startIcon={detectingGps ? <CircularProgress size={12} /> : <GpsIcon sx={{ fontSize: 14 }} />}
                  sx={{ color: '#059669', fontWeight: 700, fontSize: '0.74rem', minHeight: 28, px: 0.5 }}
                >
                  Refresh GPS Pickup
                </Button>
                {pickup.lat && (
                  <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: '#047857' }}>
                    <VerifiedIcon sx={{ fontSize: 14 }} />
                    <Typography variant="caption" fontWeight={700} sx={{ fontSize: '0.72rem' }}>
                      GPS Locked
                    </Typography>
                  </Stack>
                )}
              </Stack>

              {quoteError && <Alert severity="error">{quoteError}</Alert>}
            </Stack>
          )}

          {step === 'rides' && (
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Button
                  size="small"
                  startIcon={<BackIcon sx={{ fontSize: 16 }} />}
                  onClick={() => setStep('route')}
                  sx={{ fontWeight: 800, color: '#0B0D0E', px: 0.75 }}
                >
                  Edit Route
                </Button>
                <Typography variant="caption" color="text.secondary" fontWeight={700} noWrap sx={{ maxWidth: 210 }}>
                  {pickup.line1} → {drop.line1}
                </Typography>
              </Stack>

              {quoteError && <Alert severity="error">{quoteError}</Alert>}
              {submitError && <Alert severity="error">{submitError}</Alert>}

              {quoteLoading && !quoteData ? (
                <Box sx={{ py: 5, textAlign: 'center' }}>
                  <CircularProgress size={28} color="secondary" />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Finding nearby Autos, Cabs &amp; Executive rides...
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={1}>
                  {(quoteData?.vehicles || []).map((v) => {
                    const meta = TAXI_VEHICLE_MAP[v.vehicleType];
                    const selected = selectedRideOption?.vehicleType === v.vehicleType;
                    return (
                      <Box
                        key={v.vehicleType}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedType(v.vehicleType)}
                        sx={{
                          p: 1.35,
                          borderRadius: 2.5,
                          cursor: 'pointer',
                          border: selected ? '2px solid #0B0D0E' : '1px solid #E2E8F0',
                          bgcolor: selected ? '#FFF7ED' : '#FFFFFF',
                          transition: 'all 140ms ease',
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={1.5}>
                          <Box
                            component="img"
                            src={meta?.image || '/vehicles/taxi-sedan.jpg'}
                            alt={v.label}
                            sx={{
                              width: 58,
                              height: 44,
                              objectFit: 'contain',
                              borderRadius: 1.5,
                              bgcolor: '#F8FAFC',
                              p: 0.4,
                              flexShrink: 0,
                            }}
                          />
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Stack direction="row" alignItems="center" spacing={0.75}>
                              <Typography fontWeight={800} fontSize="0.92rem" noWrap>
                                {v.label}
                              </Typography>
                              <Chip
                                size="small"
                                icon={<SeatsIcon sx={{ fontSize: 12 }} />}
                                label={`${v.seats}`}
                                sx={{ height: 19, fontSize: '0.67rem', fontWeight: 700, bgcolor: '#F1F5F9' }}
                              />
                            </Stack>
                            <Typography variant="caption" color="text.secondary" display="block" noWrap>
                              {v.etaMinutes} min pickup · {v.subtitle}
                            </Typography>
                            {v.noExactMatch ? (
                              <Typography variant="caption" color="#B45309" fontWeight={700} display="block">
                                Assigns next free driver
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="#059669" fontWeight={700} display="block">
                                {v.nearbyDriversCount} nearby now
                              </Typography>
                            )}
                          </Box>
                          <Box textAlign="right" flexShrink={0}>
                            <Typography fontWeight={900} fontSize="1.04rem" className="tnum" color="#0B0D0E">
                              {rupees(v.totalFarePaise)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem' }}>
                              Prepaid
                            </Typography>
                          </Box>
                        </Stack>
                      </Box>
                    );
                  })}

                  {/* Optional Passenger Phone Confirmation Strip (shown when logged in) */}
                  {role === 'customer' && (
                    <Box sx={{ pt: 0.5 }}>
                      <TextField
                        size="small"
                        fullWidth
                        label="Passenger Contact Mobile"
                        value={riderPhoneOverride || pickup.phone || ''}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setRiderPhoneOverride(val);
                          setPickup((p) => ({ ...p, phone: val }));
                        }}
                        helperText="Used by driver to coordinate your exact pickup point."
                      />
                    </Box>
                  )}
                </Stack>
              )}
            </Stack>
          )}
        </Box>

        {/* Pinned Sticky Action CTA */}
        <Box sx={{ p: { xs: 1.5, sm: 2 }, borderTop: '1px solid #E2E8F0', bgcolor: '#FFFFFF' }}>
          {step === 'route' ? (
            <Button
              fullWidth
              size="large"
              variant="contained"
              disabled={!pickup.line1 || !drop.line1 || quoteLoading}
              endIcon={quoteLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
              onClick={() => void fetchTaxiQuote()}
              sx={{
                minHeight: 46,
                fontWeight: 900,
                fontSize: '0.94rem',
                borderRadius: 2,
                bgcolor: '#0B0D0E',
                color: '#FF8509',
                '&:hover': { bgcolor: '#1E2326' },
              }}
            >
              {!pickup.line1
                ? 'Select Pickup on Map'
                : !drop.line1
                  ? 'Select Drop on Map to See Rides'
                  : quoteLoading
                    ? 'Calculating Fares...'
                    : 'Choose Your Ride'}
            </Button>
          ) : (
            <Button
              fullWidth
              size="large"
              variant="contained"
              color="secondary"
              disabled={!selectedRideOption || submitting || quoteLoading}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <LockIcon sx={{ fontSize: 17 }} />}
              onClick={handleBookRideClick}
              sx={{ minHeight: 48, fontWeight: 900, fontSize: '0.96rem', borderRadius: 2.5 }}
            >
              {submitting
                ? 'Starting Razorpay Checkout...'
                : !selectedRideOption
                  ? 'Select a Ride'
                  : role === 'customer'
                    ? `Pay ${rupees(selectedRideOption.totalFarePaise)} & Book ${selectedRideOption.label}`
                    : `Sign In to Book ${selectedRideOption.label} (${rupees(selectedRideOption.totalFarePaise)})`}
            </Button>
          )}
        </Box>
      </Box>

      {/* Fullscreen Map Crosshair Pin Picker */}
      <MapPinPickerDrawer
        open={Boolean(pickerTarget)}
        title={pickerTarget === 'pickup' ? 'Pin Pickup Point on Map' : 'Pin Drop Destination on Map'}
        pinColor={pickerTarget === 'pickup' ? '#059669' : '#FF8509'}
        initialLat={pickerTarget === 'pickup' ? pickup.lat : drop.lat || pickup.lat}
        initialLng={pickerTarget === 'pickup' ? pickup.lng : drop.lng || pickup.lng}
        onClose={() => setPickerTarget(null)}
        onConfirm={handlePickedAddress}
      />

      {/* Guest Slide-Up Auth & Instant Checkout Resume */}
      <BookingAuthSheet
        open={authSheetOpen}
        onClose={() => {
          pendingResumeRef.current = false;
          setAuthSheetOpen(false);
        }}
        onAuthenticated={(loggedInUser) => {
          setAuthSheetOpen(false);
          const digits = (loggedInUser.phone || loggedInUser.mobileNumber || '').replace(/\D/g, '').slice(-10);
          setRiderPhoneOverride(digits);
          setPickup((p) => ({
            ...p,
            name: p.name || loggedInUser.name || 'Passenger',
            phone: p.phone || digits,
          }));
          if (pendingResumeRef.current) {
            pendingResumeRef.current = false;
            void executeCheckout(loggedInUser);
          }
        }}
      />
    </Box>
  );
};
