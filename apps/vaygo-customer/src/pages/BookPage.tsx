import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  ChevronRight as ChevronRightIcon,
  GpsFixed as GpsIcon,
  Handyman as HelperIcon,
  HomeWork as PackersIcon,
  LocalShipping as TruckIcon,
  Lock as LockIcon,
  SwapVert as SwapIcon,
  VerifiedUser as VerifiedIcon,
} from '@mui/icons-material';
import { useAuthStore, type CustomerProfile } from '@/store/useAuthStore';
import { useBookingStore } from '@/store/useBookingStore';
import { api, getApiErrorMessage } from '@/services/api';
import { VAYGO_VEHICLE_MAP } from '@/data/vehicles';
import {
  MapLibreRouteMap,
  MapPinPickerDrawer,
  type PickedMapAddress,
  type StopLocation,
} from '@/components/map/MapLibreRouteMap';
import { BookingAuthSheet } from '@/components/auth/BookingAuthSheet';
import { fetchCurrentGpsAddress } from '@/utils/gpsAddress';
import { launchVayGoRazorpayCheckout } from '@/utils/razorpay';
import { registerBackHandler } from '@/utils/nativeBack';
import { isNativeApp } from '@/utils/platform';

interface NearbyAlternative {
  partnerId: string;
  name: string;
  vehicleType: string;
  truckSubType?: string;
  distanceKm: number;
  serviceScope?: string;
  maxHelpers?: number;
  helperServiceType?: string;
  packersMoversEnabled?: boolean;
  mismatchReasons: string[];
}

interface QuoteVehicle {
  vehicleKey: string;
  label: string;
  subtitle: string;
  capacityKg: number;
  dimensionsLabel: string;
  distanceKm: number;
  etaMinutes: number;
  nearbyRidersCount: number;
  nearestRiderKm?: number;
  baseFarePaise: number;
  distanceFarePaise: number;
  outstationChargePaise: number;
  helperFarePaise: number;
  gstPaise: number;
  totalFarePaise: number;
  noExactMatch: boolean;
  noMatchMessage?: string;
  nearbyAlternatives?: NearbyAlternative[];
}

type BookingStage = 'locations' | 'vehicles' | 'checkout';

const rupees = (paise: number) => `₹${Math.round((paise || 0) / 100)}`;

const STOP_PLACEHOLDER_CITY = 'Bengaluru';

export const BookPage: React.FC = () => {
  const { role, user } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const native = isNativeApp();

  const {
    serviceMode,
    tripScope,
    pickup,
    drop,
    selectedKey,
    withHelper,
    helperCount,
    helperServiceType,
    loadSize,
    floorsWithoutLift,
    packingMaterial,
    packageDescription,
    setServiceMode,
    setTripScope,
    setPickup,
    setDrop,
    swapStops,
    setSelectedKey,
    setHelperOptions,
    setPackersOptions,
    setPackageDescription,
    resetDraft,
  } = useBookingStore();

  const [stage, setStage] = useState<BookingStage>('locations');
  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'drop' | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [quoteData, setQuoteData] = useState<{
    tripScope: 'within_city' | 'outstation';
    distanceKm: number;
    estimatedDurationMin: number;
    vehicles: QuoteVehicle[];
  } | null>(null);

  const [packageCategory, setPackageCategory] = useState<
    'parcel' | 'furniture' | 'electronics' | 'household' | 'business_cargo' | 'other'
  >('parcel');
  const [mobileAltOpen, setMobileAltOpen] = useState(false);
  const [authSheetOpen, setAuthSheetOpen] = useState(false);
  const pendingResumeRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [pendingUnpaidId, setPendingUnpaidId] = useState<string | null>(null);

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
      if (mobileAltOpen) {
        setMobileAltOpen(false);
        return true;
      }
      if (stage === 'checkout') {
        setStage('vehicles');
        return true;
      }
      if (stage === 'vehicles') {
        setStage('locations');
        return true;
      }
      return false;
    });
  }, [pickerTarget, authSheetOpen, mobileAltOpen, stage]);

  // Respect query params cleanly (?mode=packers)
  useEffect(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'packers') {
      setServiceMode('packers');
    } else if (modeParam === 'trucks') {
      setServiceMode('trucks');
    }
  }, [searchParams, setServiceMode]);

  // Pre-fill sender details when customer is signed in
  useEffect(() => {
    if (role === 'customer' && user) {
      setPickup((prev) => ({
        ...prev,
        name: prev.name || user.name || '',
        phone: prev.phone || (user.phone || user.mobileNumber || '').replace(/\D/g, '').slice(-10),
      }));
    }
  }, [role, user, setPickup]);

  // Auto-seed pickup via live GPS once on initial boot if no pickup line1 yet
  const autoSeedAttempted = useRef(false);
  const handleDetectCurrentPickup = useCallback(async () => {
    setDetectingGps(true);
    try {
      const gps = await fetchCurrentGpsAddress();
      setPickup((prev) => ({
        ...prev,
        line1: gps.line1,
        city: gps.city || prev.city || STOP_PLACEHOLDER_CITY,
        state: gps.state || prev.state || 'Karnataka',
        pincode: gps.pincode || prev.pincode || '560001',
        lat: gps.lat,
        lng: gps.lng,
      }));
    } catch {
      // User can tap pickup row to pick on map manually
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

  // Fetch vehicle rates whenever entering vehicles/checkout or helper/packers options change
  const fetchQuote = useCallback(async () => {
    if (!pickup.line1 || !drop.line1) return;
    if (
      tripScope === 'outstation' &&
      pickup.city &&
      drop.city &&
      pickup.city.trim().toLowerCase() === drop.city.trim().toLowerCase()
    ) {
      setQuoteError(
        `For Outstation trips, drop city cannot match pickup city (${pickup.city}). Choose Within City or pick an intercity drop on the map.`,
      );
      return;
    }

    setQuoteError('');
    setQuoteLoading(true);
    try {
      const resp = await api.post('/carrier/quote', {
        pickupLocation: {
          line1: pickup.line1,
          city: pickup.city || STOP_PLACEHOLDER_CITY,
          state: pickup.state || 'Karnataka',
          pincode: pickup.pincode || '560001',
          lat: pickup.lat,
          lng: pickup.lng,
        },
        dropLocation: {
          line1: drop.line1,
          city: drop.city || (tripScope === 'outstation' ? 'Mysuru' : pickup.city || STOP_PLACEHOLDER_CITY),
          state: drop.state || 'Karnataka',
          pincode: drop.pincode || '560002',
          lat: drop.lat,
          lng: drop.lng,
        },
        isPackersMovers: serviceMode === 'packers',
        packersMoversOptions:
          serviceMode === 'packers' ? { loadSize, floorsWithoutLift, packingMaterial } : undefined,
        helperBooking:
          selectedKey === 'tata_ace' && withHelper
            ? { withHelper: true, helperCount, serviceType: helperServiceType }
            : undefined,
      });

      const data = resp.data?.data;
      setQuoteData(data);
      const list: QuoteVehicle[] = data?.vehicles || [];
      if (list.length > 0 && (!selectedKey || !list.some((v) => v.vehicleKey === selectedKey))) {
        setSelectedKey(list[0].vehicleKey);
      }
      setStage((prev) => (prev === 'locations' ? 'vehicles' : prev));
    } catch (err) {
      setQuoteError(getApiErrorMessage(err));
    } finally {
      setQuoteLoading(false);
    }
  }, [
    pickup,
    drop,
    tripScope,
    serviceMode,
    loadSize,
    floorsWithoutLift,
    packingMaterial,
    selectedKey,
    withHelper,
    helperCount,
    helperServiceType,
    setSelectedKey,
  ]);

  // Live refresh quote when helper/packers options change while viewing vehicles
  useEffect(() => {
    if (stage === 'vehicles' && pickup.line1 && drop.line1) {
      const t = setTimeout(() => {
        void fetchQuote();
      }, 260);
      return () => clearTimeout(t);
    }
  }, [
    stage,
    serviceMode,
    withHelper,
    helperCount,
    helperServiceType,
    loadSize,
    floorsWithoutLift,
    packingMaterial,
    pickup.line1,
    drop.line1,
    fetchQuote,
  ]);

  const selectedVehicle = useMemo(
    () => quoteData?.vehicles.find((v) => v.vehicleKey === selectedKey) || quoteData?.vehicles[0],
    [quoteData, selectedKey],
  );

  const handlePickedAddress = (picked: PickedMapAddress) => {
    const nextPatch: Partial<StopLocation> = {
      line1: picked.line1,
      city: picked.city || STOP_PLACEHOLDER_CITY,
      state: picked.state || 'Karnataka',
      pincode: picked.pincode || '560001',
      lat: picked.lat,
      lng: picked.lng,
    };
    if (pickerTarget === 'pickup') {
      setPickup((p) => ({ ...p, ...nextPatch }));
    } else if (pickerTarget === 'drop') {
      setDrop((p) => ({ ...p, ...nextPatch }));
    }
    setPickerTarget(null);
  };

  const executeCheckout = useCallback(
    async (authedUser?: CustomerProfile | null) => {
      if (!selectedVehicle) return;
      const activeUser = authedUser || user;

      const senderName = (pickup.name || activeUser?.name || 'Customer').trim();
      const senderPhone = (pickup.phone || activeUser?.phone || activeUser?.mobileNumber || '')
        .replace(/\D/g, '')
        .slice(-10);
      const receiverName = (drop.name || '').trim();
      const receiverPhone = (drop.phone || '').replace(/\D/g, '').slice(-10);
      const desc = packageDescription.trim();

      if (!senderName || senderPhone.length !== 10) {
        setSubmitError('Enter a valid sender name and 10-digit mobile number.');
        return;
      }
      if (!receiverName || receiverPhone.length !== 10) {
        setSubmitError('Enter a valid receiver name and 10-digit mobile number.');
        return;
      }
      if (!desc) {
        setSubmitError(
          serviceMode === 'packers'
            ? 'Describe the household or office items for packing.'
            : 'Describe the goods or cargo being transported.',
        );
        return;
      }

      setSubmitError('');
      setPendingUnpaidId(null);
      setSubmitting(true);

      try {
        const resp = await api.post('/carrier/orders', {
          vehicleKey: selectedVehicle.vehicleKey,
          pickupLocation: {
            ...pickup,
            name: senderName,
            phone: senderPhone,
            city: pickup.city || STOP_PLACEHOLDER_CITY,
            state: pickup.state || 'Karnataka',
            pincode: pickup.pincode || '560001',
          },
          dropLocation: {
            ...drop,
            name: receiverName,
            phone: receiverPhone,
            city: drop.city || pickup.city || STOP_PLACEHOLDER_CITY,
            state: drop.state || pickup.state || 'Karnataka',
            pincode: drop.pincode || '560002',
          },
          packageInfo: {
            category: serviceMode === 'packers' ? 'household' : packageCategory,
            description: desc,
            weightKg: Math.min(selectedVehicle.capacityKg, 150),
            fragile: packageCategory === 'electronics' || serviceMode === 'packers',
          },
          isPackersMovers: serviceMode === 'packers',
          packersMoversOptions:
            serviceMode === 'packers' ? { loadSize, floorsWithoutLift, packingMaterial } : undefined,
          helperBooking:
            selectedVehicle.vehicleKey === 'tata_ace' && withHelper
              ? { withHelper: true, helperCount, serviceType: helperServiceType }
              : undefined,
          paymentMode: 'razorpay',
        });

        const booking = resp.data?.data;
        if (!booking) throw new Error('Booking creation failed.');
        const oid = booking.id || booking._id || booking.bookingCode;

        await launchVayGoRazorpayCheckout({
          booking,
          userEmail: activeUser?.email,
          onSuccess: (verifiedOrder) => {
            setSubmitting(false);
            resetDraft();
            const finalId = verifiedOrder?.id || verifiedOrder?._id || oid;
            navigate(`/orders/${finalId}`, { replace: true });
          },
          onError: (msg) => {
            setSubmitting(false);
            setSubmitError(msg);
          },
          onDismiss: () => {
            setSubmitting(false);
            navigate(`/orders/${oid}`);
          },
        });
      } catch (err: any) {
        setSubmitting(false);
        const existingId = err?.response?.data?.data?.id || err?.response?.data?.data?._id;
        if (err?.response?.status === 409 && existingId) {
          setPendingUnpaidId(String(existingId));
        }
        setSubmitError(getApiErrorMessage(err));
      }
    },
    [
      selectedVehicle,
      user,
      pickup,
      drop,
      packageDescription,
      serviceMode,
      packageCategory,
      loadSize,
      floorsWithoutLift,
      packingMaterial,
      withHelper,
      helperCount,
      helperServiceType,
      navigate,
      resetDraft,
    ],
  );

  const handlePayAndBookClick = () => {
    if (!selectedVehicle) return;
    setSubmitError('');

    // Validate receiver & goods locally before opening auth sheet so there is no surprise error later
    const receiverDigits = (drop.phone || '').replace(/\D/g, '').slice(-10);
    if (!drop.name?.trim() || receiverDigits.length !== 10) {
      setSubmitError('Enter the receiver’s name and 10-digit mobile number.');
      return;
    }
    if (!packageDescription.trim()) {
      setSubmitError('Describe your cargo or goods in a few words.');
      return;
    }

    if (role !== 'customer' || !user) {
      pendingResumeRef.current = true;
      setAuthSheetOpen(true);
      return;
    }
    void executeCheckout(user);
  };

  const handleCancelStalePending = async () => {
    if (!pendingUnpaidId) return;
    setSubmitting(true);
    try {
      await api.post(`/carrier/orders/${pendingUnpaidId}/cancel`, {
        reason: 'Replaced by new VayGo booking',
      });
      setPendingUnpaidId(null);
      setSubmitError('');
      await executeCheckout(user);
    } catch (err) {
      setSubmitError(getApiErrorMessage(err));
      setSubmitting(false);
    }
  };

  const handlePickupFocus = () => setPickerTarget('pickup');
  const handleDropFocus = () => setPickerTarget('drop');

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
        bgcolor: '#F8FAFC',
      }}
    >
      {/* Floating APK Header Pill (only in Capacitor native app where website navbar is hidden) */}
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
              gap: 1,
              px: 1.4,
              py: 0.7,
              borderRadius: 99,
              bgcolor: 'rgba(255,255,255,0.95)',
              backdropFilter: 'blur(12px)',
              border: '1px solid #E2E8F0',
              boxShadow: '0 8px 20px -10px rgba(15,23,42,0.3)',
            }}
          >
            <Box
              component="img"
              src="/vaygo-logo.png"
              alt="VayGo"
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
                color: '#0F172A',
                fontWeight: 800,
                fontSize: '0.78rem',
                gap: 0.75,
                boxShadow: '0 8px 20px -10px rgba(15,23,42,0.3)',
              }}
            >
              <Avatar sx={{ width: 22, height: 22, bgcolor: '#DC2626', fontSize: '0.7rem', fontWeight: 900 }}>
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
                bgcolor: '#0F172A',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.78rem',
                boxShadow: '0 8px 20px -10px rgba(15,23,42,0.45)',
              }}
            >
              Sign In
            </Button>
          )}
        </Box>
      )}

      {/* Map Canvas (Full screen primary backdrop on mobile; left canvas on desktop) */}
      <Box
        sx={{
          position: 'relative',
          flex: { xs: stage === 'locations' ? '1 1 54%' : '0 0 36%', md: 'unset' },
          minHeight: { xs: stage === 'locations' ? 240 : 180, md: '100%' },
          height: { md: '100%' },
          order: { xs: 1, md: 2 },
        }}
      >
        <MapLibreRouteMap
          pickup={pickup.line1 ? pickup : null}
          drop={drop.line1 ? drop : null}
          height="100%"
          borderRadius={0}
          onRecenterGps={handleDetectCurrentPickup}
        />

        {quoteData && (
          <Chip
            size="small"
            label={`${quoteData.distanceKm} km · ~${quoteData.estimatedDurationMin} min`}
            className="tnum"
            sx={{
              position: 'absolute',
              top: native ? { xs: 62, md: 16 } : 16,
              left: 16,
              bgcolor: 'rgba(15,23,42,0.9)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '0.76rem',
              backdropFilter: 'blur(8px)',
              boxShadow: '0 8px 18px -6px rgba(15,23,42,0.4)',
            }}
          />
        )}
      </Box>

      {/* Bottom Interactive Dock (Mobile) / Left Dispatch Rail (Desktop) */}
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
          boxShadow: { xs: '0 -12px 32px -12px rgba(15,23,42,0.22)', md: 'none' },
          display: 'flex',
          flexDirection: 'column',
          maxHeight: { xs: stage === 'locations' ? '64%' : '72%', md: '100%' },
          height: { md: '100%' },
          overflow: 'hidden',
        }}
      >
        {/* Drag Handle (Mobile) */}
        <Box sx={{ display: { xs: 'flex', md: 'none' }, justifyContent: 'center', pt: 1, pb: 0.25 }}>
          <Box sx={{ width: 38, height: 4, borderRadius: 99, bgcolor: '#CBD5E1' }} />
        </Box>

        {/* Scrollable Sheet Body */}
        <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 2, sm: 2.5 }, py: { xs: 1.25, md: 2.25 } }}>
          {/* ════════ STAGE 1: MAP-FIRST LOCATIONS & SERVICE ════════ */}
          {stage === 'locations' && (
            <Stack spacing={1.75}>
              {/* Mode & Trip Scope Integrated Studio Header */}
              <Box>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    p: 0.45,
                    borderRadius: 2,
                    bgcolor: '#F1F5F9',
                    border: '1px solid #E2E8F0',
                    mb: 1,
                  }}
                >
                  <Button
                    size="small"
                    onClick={() => setServiceMode('trucks')}
                    startIcon={<TruckIcon sx={{ fontSize: 16 }} />}
                    sx={{
                      minHeight: 36,
                      borderRadius: 1.6,
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      bgcolor: serviceMode === 'trucks' ? '#FFFFFF' : 'transparent',
                      color: serviceMode === 'trucks' ? '#DC2626' : '#475569',
                      boxShadow: serviceMode === 'trucks' ? '0 1px 4px rgba(15,23,42,0.08)' : 'none',
                    }}
                  >
                    Trucks
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setServiceMode('packers')}
                    startIcon={<PackersIcon sx={{ fontSize: 16 }} />}
                    sx={{
                      minHeight: 36,
                      borderRadius: 1.6,
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      bgcolor: serviceMode === 'packers' ? '#FFFFFF' : 'transparent',
                      color: serviceMode === 'packers' ? '#DC2626' : '#475569',
                      boxShadow: serviceMode === 'packers' ? '0 1px 4px rgba(15,23,42,0.08)' : 'none',
                    }}
                  >
                    Packers &amp; Movers
                  </Button>
                </Box>

                <Stack direction="row" spacing={2} sx={{ px: 0.25, borderBottom: '1px solid #F1F5F9' }}>
                  <Box
                    role="button"
                    tabIndex={0}
                    onClick={() => setTripScope('within_city')}
                    sx={{
                      pb: 0.85,
                      pt: 0.25,
                      cursor: 'pointer',
                      borderBottom: tripScope === 'within_city' ? '2px solid #0F172A' : '2px solid transparent',
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={tripScope === 'within_city' ? 800 : 600}
                      sx={{ color: tripScope === 'within_city' ? '#0F172A' : '#64748B', fontSize: '0.78rem' }}
                    >
                      Within City
                    </Typography>
                  </Box>
                  <Box
                    role="button"
                    tabIndex={0}
                    onClick={() => setTripScope('outstation')}
                    sx={{
                      pb: 0.85,
                      pt: 0.25,
                      cursor: 'pointer',
                      borderBottom: tripScope === 'outstation' ? '2px solid #0F172A' : '2px solid transparent',
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={tripScope === 'outstation' ? 800 : 600}
                      sx={{ color: tripScope === 'outstation' ? '#0F172A' : '#64748B', fontSize: '0.78rem' }}
                    >
                      Outstation (Intercity)
                    </Typography>
                  </Box>
                </Stack>
              </Box>

              {/* Signature: Precision-Aligned Dual-Node Route Well */}
              <Box
                sx={{
                  position: 'relative',
                  borderRadius: 2.5,
                  border: '1px solid #CBD5E1',
                  bgcolor: '#FFFFFF',
                  overflow: 'hidden',
                  boxShadow: '0 2px 10px -4px rgba(15,23,42,0.06)',
                }}
              >
                {/* Row 1: Pickup */}
                <Box
                  role="button"
                  tabIndex={0}
                  onClick={handlePickupFocus}
                  onKeyDown={(e) => e.key === 'Enter' && handlePickupFocus()}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr) 44px',
                    alignItems: 'stretch',
                    cursor: 'pointer',
                    bgcolor: '#F8FAFC',
                    '&:hover': { bgcolor: '#F1F5F9' },
                  }}
                >
                  {/* Mathematically Centered Left Rail Column */}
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
                      Pickup
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={700}
                      noWrap
                      sx={{ color: pickup.line1 ? '#0F172A' : '#64748B', fontSize: '0.88rem' }}
                    >
                      {detectingGps && !pickup.line1
                        ? 'Detecting current GPS...'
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
                  onClick={handleDropFocus}
                  onKeyDown={(e) => e.key === 'Enter' && handleDropFocus()}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '32px minmax(0, 1fr) 44px',
                    alignItems: 'stretch',
                    cursor: 'pointer',
                    bgcolor: '#FFFFFF',
                    '&:hover': { bgcolor: '#FEF2F2' },
                  }}
                >
                  {/* Mathematically Centered Left Rail Column */}
                  <Box sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <Box sx={{ flex: 1, width: 0, borderLeft: '2px dashed #CBD5E1', my: '1px' }} />
                    <Box
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '3px',
                        bgcolor: '#DC2626',
                        border: '3px solid #FEE2E2',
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
                        color: '#DC2626',
                        textTransform: 'uppercase',
                      }}
                    >
                      Drop Destination
                    </Typography>
                    <Typography
                      variant="body2"
                      fontWeight={drop.line1 ? 700 : 800}
                      noWrap
                      sx={{ color: drop.line1 ? '#0F172A' : '#DC2626', fontSize: '0.88rem' }}
                    >
                      {drop.line1
                        ? `${drop.line1}${drop.city ? `, ${drop.city}` : ''}`
                        : 'Where to? Select drop on map →'}
                    </Typography>
                  </Box>
                  <Box />
                </Box>

                {/* Swap Stops Button anchored neatly in right column */}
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
                    boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
                    '&:hover': { bgcolor: '#F8FAFC' },
                  }}
                >
                  <SwapIcon sx={{ fontSize: 17, color: '#0F172A' }} />
                </IconButton>
              </Box>

              {/* Slim GPS utility strip */}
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

              {/* Compact Packers & Movers Configuration (only shown when Packers tab is active) */}
              <Collapse in={serviceMode === 'packers'}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: 2.5,
                    bgcolor: '#FFFBEB',
                    border: '1px solid #FDE68A',
                  }}
                >
                  <Typography variant="caption" fontWeight={800} color="#92400E" display="block" sx={{ mb: 1 }}>
                    HOME / OFFICE SHIFTING SIZE
                  </Typography>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                    {(
                      [
                        { v: 'few_items', l: 'Few Items' },
                        { v: '1bhk', l: '1 BHK' },
                        { v: '2bhk', l: '2 BHK' },
                        { v: '3bhk', l: '3 BHK' },
                        { v: 'office', l: 'Office' },
                      ] as const
                    ).map((opt) => (
                      <Chip
                        key={opt.v}
                        size="small"
                        clickable
                        onClick={() => setPackersOptions({ loadSize: opt.v })}
                        label={opt.l}
                        sx={{
                          fontWeight: 800,
                          bgcolor: loadSize === opt.v ? '#0F172A' : '#FFFFFF',
                          color: loadSize === opt.v ? '#FFFFFF' : '#78350F',
                          border: '1px solid',
                          borderColor: loadSize === opt.v ? '#0F172A' : '#FCD34D',
                        }}
                      />
                    ))}
                  </Stack>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={packingMaterial}
                          onChange={(e) => setPackersOptions({ packingMaterial: e.target.checked })}
                        />
                      }
                      label={<Typography variant="caption" fontWeight={700}>Bubble wrap &amp; cartons</Typography>}
                    />
                    <TextField
                      size="small"
                      select
                      label="No-lift floors"
                      value={floorsWithoutLift}
                      onChange={(e) => setPackersOptions({ floorsWithoutLift: Number(e.target.value) })}
                      sx={{ width: 112, bgcolor: '#FFFFFF' }}
                    >
                      {[0, 1, 2, 3, 4, 5].map((n) => (
                        <MenuItem key={n} value={n}>
                          {n === 0 ? 'Lift / Ground' : `${n} Floor`}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Stack>
                </Box>
              </Collapse>

              {quoteError && (
                <Alert severity="error" sx={{ borderRadius: 2 }}>
                  {quoteError}
                </Alert>
              )}
            </Stack>
          )}

          {/* ════════ STAGE 2: VEHICLE SELECTION & TATA ACE HELPERS ════════ */}
          {stage === 'vehicles' && (
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Button
                  size="small"
                  startIcon={<BackIcon sx={{ fontSize: 16 }} />}
                  onClick={() => setStage('locations')}
                  sx={{ fontWeight: 800, color: '#0F172A', px: 0.75 }}
                >
                  Edit Route
                </Button>
                <Typography variant="caption" color="text.secondary" fontWeight={700} noWrap sx={{ maxWidth: 210 }}>
                  {pickup.city || 'Pickup'} → {drop.city || 'Drop'}
                </Typography>
              </Stack>

              {quoteError && <Alert severity="error">{quoteError}</Alert>}

              {quoteLoading && !quoteData ? (
                <Box sx={{ py: 5, textAlign: 'center' }}>
                  <CircularProgress size={28} color="secondary" />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Calculating fleet rates &amp; nearby drivers...
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={1}>
                  {(quoteData?.vehicles || []).map((v) => {
                    const meta = VAYGO_VEHICLE_MAP[v.vehicleKey];
                    const selected = selectedVehicle?.vehicleKey === v.vehicleKey;
                    return (
                      <Box
                        key={v.vehicleKey}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedKey(v.vehicleKey)}
                        sx={{
                          p: 1.35,
                          borderRadius: 2.5,
                          cursor: 'pointer',
                          border: selected ? '2px solid #DC2626' : '1px solid #E2E8F0',
                          bgcolor: selected ? '#FEF2F2' : '#FFFFFF',
                          transition: 'all 140ms ease',
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={1.5}>
                          <Box
                            component="img"
                            src={meta?.image || '/vehicles/vaygo-tata-ace.jpg'}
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
                                label={`${v.capacityKg} kg`}
                                sx={{ height: 19, fontSize: '0.67rem', fontWeight: 700, bgcolor: '#F1F5F9' }}
                              />
                            </Stack>
                            <Typography variant="caption" color="text.secondary" display="block" noWrap>
                              {v.dimensionsLabel} · ~{v.etaMinutes} min pickup
                            </Typography>
                            {v.noExactMatch ? (
                              <Typography variant="caption" color="#B45309" fontWeight={700} display="block">
                                Standby dispatch · assigns next free partner
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="#059669" fontWeight={700} display="block">
                                {v.nearbyRidersCount} online nearby
                              </Typography>
                            )}
                          </Box>
                          <Box textAlign="right" flexShrink={0}>
                            <Typography fontWeight={900} fontSize="1.02rem" className="tnum" color="#0F172A">
                              {rupees(v.totalFarePaise)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem' }}>
                              incl. GST
                            </Typography>
                          </Box>
                        </Stack>

                        {/* Tata Ace Helper Add-on */}
                        {selected && v.vehicleKey === 'tata_ace' && (
                          <Box
                            onClick={(e) => e.stopPropagation()}
                            sx={{
                              mt: 1.25,
                              pt: 1.25,
                              borderTop: '1px dashed #FECACA',
                            }}
                          >
                            <Stack direction="row" alignItems="center" justifyContent="space-between">
                              <Stack direction="row" alignItems="center" spacing={0.75}>
                                <HelperIcon sx={{ fontSize: 16, color: '#DC2626' }} />
                                <Typography variant="caption" fontWeight={800}>
                                  Need Loading/Unloading Helper?
                                </Typography>
                              </Stack>
                              <Switch
                                size="small"
                                checked={withHelper}
                                onChange={(e) => setHelperOptions({ withHelper: e.target.checked })}
                              />
                            </Stack>
                            {withHelper && (
                              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                                <TextField
                                  size="small"
                                  select
                                  label="Helpers"
                                  value={helperCount}
                                  onChange={(e) => setHelperOptions({ helperCount: Number(e.target.value) })}
                                  sx={{ width: 96, bgcolor: '#FFFFFF' }}
                                >
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <MenuItem key={n} value={n}>{n}</MenuItem>
                                  ))}
                                </TextField>
                                <TextField
                                  size="small"
                                  select
                                  label="Service"
                                  value={helperServiceType}
                                  onChange={(e) =>
                                    setHelperOptions({
                                      helperServiceType: e.target.value as 'loading' | 'unloading' | 'both',
                                    })
                                  }
                                  sx={{ flex: 1, bgcolor: '#FFFFFF' }}
                                >
                                  <MenuItem value="loading">Loading only</MenuItem>
                                  <MenuItem value="unloading">Unloading only</MenuItem>
                                  <MenuItem value="both">Both Load &amp; Unload</MenuItem>
                                </TextField>
                              </Stack>
                            )}
                          </Box>
                        )}
                      </Box>
                    );
                  })}
                </Stack>
              )}

              {selectedVehicle?.noExactMatch && selectedVehicle.nearbyAlternatives && selectedVehicle.nearbyAlternatives.length > 0 && (
                <Alert
                  severity="info"
                  action={
                    <Button size="small" color="inherit" onClick={() => setMobileAltOpen(true)}>
                      View ({selectedVehicle.nearbyAlternatives.length})
                    </Button>
                  }
                  sx={{ borderRadius: 2 }}
                >
                  {selectedVehicle.noMatchMessage}
                </Alert>
              )}
            </Stack>
          )}

          {/* ════════ STAGE 3: RECEIVER, GOODS & PREPAID RAZORPAY CHECKOUT ════════ */}
          {stage === 'checkout' && selectedVehicle && (
            <Stack spacing={1.6}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Button
                  size="small"
                  startIcon={<BackIcon sx={{ fontSize: 16 }} />}
                  onClick={() => setStage('vehicles')}
                  sx={{ fontWeight: 800, color: '#0F172A', px: 0.75 }}
                >
                  Change Vehicle
                </Button>
                <Chip
                  size="small"
                  label={`${selectedVehicle.label} · ${rupees(selectedVehicle.totalFarePaise)}`}
                  sx={{ fontWeight: 900, bgcolor: '#0F172A', color: '#FFFFFF' }}
                />
              </Stack>

              {/* Compact Route & Fare Summary */}
              <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                  <Typography variant="caption" fontWeight={800} color="text.secondary">
                    FARE BREAKDOWN
                  </Typography>
                  <Typography variant="caption" fontWeight={800} className="tnum" color="#059669">
                    {selectedVehicle.distanceKm} km
                  </Typography>
                </Stack>
                <Stack spacing={0.45}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="caption" color="text.secondary">Base + Distance Fare</Typography>
                    <Typography variant="caption" fontWeight={700} className="tnum">
                      {rupees(selectedVehicle.baseFarePaise + selectedVehicle.distanceFarePaise)}
                    </Typography>
                  </Stack>
                  {selectedVehicle.outstationChargePaise > 0 && (
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="caption" color="text.secondary">Outstation Permit</Typography>
                      <Typography variant="caption" fontWeight={700} className="tnum">
                        {rupees(selectedVehicle.outstationChargePaise)}
                      </Typography>
                    </Stack>
                  )}
                  {selectedVehicle.helperFarePaise > 0 && (
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="caption" color="text.secondary">Helper Charges</Typography>
                      <Typography variant="caption" fontWeight={700} className="tnum">
                        {rupees(selectedVehicle.helperFarePaise)}
                      </Typography>
                    </Stack>
                  )}
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="caption" color="text.secondary">Taxes &amp; GST</Typography>
                    <Typography variant="caption" fontWeight={700} className="tnum">
                      {rupees(selectedVehicle.gstPaise)}
                    </Typography>
                  </Stack>
                  <Divider sx={{ my: 0.5 }} />
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" fontWeight={800}>Prepaid Total (Razorpay)</Typography>
                    <Typography variant="body2" fontWeight={900} color="#DC2626" className="tnum">
                      {rupees(selectedVehicle.totalFarePaise)}
                    </Typography>
                  </Stack>
                </Stack>
              </Box>

              {/* Sender & Receiver Contact Row */}
              <Box>
                <Typography variant="caption" fontWeight={800} color="text.secondary" display="block" sx={{ mb: 0.85 }}>
                  SENDER &amp; RECEIVER CONTACT
                </Typography>
                <Stack spacing={1.2}>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Sender Name *"
                      value={pickup.name || ''}
                      onChange={(e) => setPickup((p) => ({ ...p, name: e.target.value }))}
                    />
                    <TextField
                      size="small"
                      fullWidth
                      label="Sender Phone *"
                      value={pickup.phone || ''}
                      onChange={(e) =>
                        setPickup((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                      }
                    />
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Receiver Name *"
                      value={drop.name || ''}
                      onChange={(e) => setDrop((p) => ({ ...p, name: e.target.value }))}
                    />
                    <TextField
                      size="small"
                      fullWidth
                      label="Receiver Phone *"
                      value={drop.phone || ''}
                      onChange={(e) =>
                        setDrop((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                      }
                    />
                  </Stack>
                </Stack>
              </Box>

              {/* Goods Category & Description */}
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  select
                  label="Goods Type"
                  value={packageCategory}
                  onChange={(e) => setPackageCategory(e.target.value as any)}
                  sx={{ width: 150 }}
                >
                  <MenuItem value="parcel">Parcel / Box</MenuItem>
                  <MenuItem value="furniture">Furniture</MenuItem>
                  <MenuItem value="electronics">Electronics</MenuItem>
                  <MenuItem value="household">Household</MenuItem>
                  <MenuItem value="business_cargo">Business Cargo</MenuItem>
                  <MenuItem value="other">Other</MenuItem>
                </TextField>
                <TextField
                  size="small"
                  fullWidth
                  label="What are you sending? *"
                  placeholder="e.g. 2 cartons, wardrobe, sofa..."
                  value={packageDescription}
                  onChange={(e) => setPackageDescription(e.target.value)}
                />
              </Stack>

              {submitError && (
                <Alert
                  severity="error"
                  action={
                    pendingUnpaidId ? (
                      <Stack direction="row" spacing={0.5}>
                        <Button size="small" color="inherit" onClick={() => navigate(`/orders/${pendingUnpaidId}`)}>
                          Open
                        </Button>
                        <Button size="small" color="inherit" onClick={handleCancelStalePending}>
                          Replace
                        </Button>
                      </Stack>
                    ) : undefined
                  }
                >
                  {submitError}
                </Alert>
              )}
            </Stack>
          )}
        </Box>

        {/* Pinned Sticky Action Footer */}
        <Box
          sx={{
            p: { xs: 1.5, sm: 2 },
            borderTop: '1px solid #E2E8F0',
            bgcolor: '#FFFFFF',
          }}
        >
          {stage === 'locations' && (
            <Button
              fullWidth
              size="large"
              variant="contained"
              color="secondary"
              disabled={!pickup.line1 || !drop.line1 || quoteLoading}
              endIcon={quoteLoading ? <CircularProgress size={16} color="inherit" /> : <ChevronRightIcon />}
              onClick={() => void fetchQuote()}
              sx={{ minHeight: 46, fontWeight: 900, fontSize: '0.94rem', borderRadius: 2 }}
            >
              {!pickup.line1
                ? 'Select Pickup on Map'
                : !drop.line1
                  ? 'Select Drop on Map to See Vehicles'
                  : quoteLoading
                    ? 'Calculating Vehicles...'
                    : 'Choose Vehicle & Fares'}
            </Button>
          )}

          {stage === 'vehicles' && (
            <Button
              fullWidth
              size="large"
              variant="contained"
              color="secondary"
              disabled={!selectedVehicle || quoteLoading}
              onClick={() => setStage('checkout')}
              sx={{ minHeight: 48, fontWeight: 900, fontSize: '0.96rem', borderRadius: 2.5 }}
            >
              {selectedVehicle
                ? `Continue with ${selectedVehicle.label} · ${rupees(selectedVehicle.totalFarePaise)}`
                : 'Select a Vehicle'}
            </Button>
          )}

          {stage === 'checkout' && selectedVehicle && (
            <Button
              fullWidth
              size="large"
              variant="contained"
              color="secondary"
              disabled={submitting}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <LockIcon sx={{ fontSize: 17 }} />}
              onClick={handlePayAndBookClick}
              sx={{ minHeight: 48, fontWeight: 900, fontSize: '0.96rem', borderRadius: 2.5 }}
            >
              {submitting
                ? 'Starting Razorpay Checkout...'
                : role === 'customer'
                  ? `Pay ${rupees(selectedVehicle.totalFarePaise)} & Book Now`
                  : `Sign In to Pay ${rupees(selectedVehicle.totalFarePaise)} & Book`}
            </Button>
          )}
        </Box>
      </Box>

      {/* Fullscreen Map Crosshair Pin Picker Overlay */}
      <MapPinPickerDrawer
        open={Boolean(pickerTarget)}
        title={pickerTarget === 'pickup' ? 'Pin Pickup on Map' : 'Pin Drop Destination on Map'}
        pinColor={pickerTarget === 'pickup' ? '#059669' : '#DC2626'}
        initialLat={pickerTarget === 'pickup' ? pickup.lat : drop.lat || pickup.lat}
        initialLng={pickerTarget === 'pickup' ? pickup.lng : drop.lng || pickup.lng}
        onClose={() => setPickerTarget(null)}
        onConfirm={handlePickedAddress}
      />

      {/* Nearby Alternatives Info Drawer when exact vehicle match is standby */}
      <Drawer
        anchor="bottom"
        open={mobileAltOpen}
        onClose={() => setMobileAltOpen(false)}
        PaperProps={{ sx: { borderTopLeftRadius: 20, borderTopRightRadius: 20, p: 2.5, maxHeight: '70vh' } }}
      >
        <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
          Nearby Active VayGo Fleet
        </Typography>
        <Stack spacing={1}>
          {(selectedVehicle?.nearbyAlternatives || []).map((a) => (
            <Box key={a.partnerId} sx={{ p: 1.25, borderRadius: 2, border: '1px solid #E2E8F0' }}>
              <Stack direction="row" justifyContent="space-between">
                <Typography fontWeight={800}>{a.name} ({a.truckSubType || a.vehicleType})</Typography>
                <Typography fontWeight={700} color="#059669" className="tnum">{a.distanceKm} km away</Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {a.mismatchReasons.join(' · ')}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Drawer>

      {/* Guest Slide-Up Authentication & Seamless Booking Resume */}
      <BookingAuthSheet
        open={authSheetOpen}
        onClose={() => {
          pendingResumeRef.current = false;
          setAuthSheetOpen(false);
        }}
        onAuthenticated={(loggedInUser) => {
          setAuthSheetOpen(false);
          setPickup((p) => ({
            ...p,
            name: p.name || loggedInUser.name || 'Customer',
            phone:
              p.phone ||
              (loggedInUser.phone || loggedInUser.mobileNumber || '').replace(/\D/g, '').slice(-10),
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
