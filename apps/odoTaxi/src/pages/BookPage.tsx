import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ArrowRight, Check, Shield, Sparkles, Tag, Timer } from 'lucide-react';
import { BookingConfirmation } from '@/components/booking/BookingConfirmation';
import { InteractiveMapMock } from '@/components/booking/InteractiveMapMock';
import { LiveTrackingCard } from '@/components/booking/LiveTrackingCard';
import { LocationSelector } from '@/components/booking/LocationSelector';
import { PaymentSelector } from '@/components/booking/PaymentSelector';
import { SchedulePicker } from '@/components/booking/SchedulePicker';
import { TripTypeTabs } from '@/components/booking/TripTypeTabs';
import { VehicleSelector } from '@/components/booking/VehicleSelector';
import { StateFeedback } from '@/components/common/StateFeedback';
import { VEHICLE_OPTIONS } from '@/data/vehicles';
import { bookingService } from '@/services/mockBookingService';
import { useBookingStore } from '@/store/useBookingStore';
import { MockLocation, RideStatus } from '@/types/booking';

export const BookPage: React.FC = () => {
  const {
    tripType,
    pickup,
    drop,
    scheduleMode,
    scheduledAt,
    rentalPackage,
    outstationRoundTrip,
    promoCode,
    selectedVehicleId,
    paymentMethod,
    estimates,
    activeBooking,
    setTripType,
    setPickup,
    setDrop,
    swapLocations,
    setScheduleMode,
    setScheduledAt,
    setRentalPackage,
    setOutstationRoundTrip,
    setPromoCode,
    setSelectedVehicleId,
    setPaymentMethod,
    setEstimates,
    setActiveBooking,
    addBookingToHistory,
    updateActiveBookingStatus,
    cancelBooking,
    resetFlow,
  } = useBookingStore();

  const [locationError, setLocationError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [loadingFares, setLoadingFares] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<'pickup' | 'drop'>('drop');

  const validateInputs = (): boolean => {
    setLocationError(null);
    setScheduleError(null);

    if (!pickup) {
      setLocationError('Please select a pickup location.');
      return false;
    }
    if (tripType !== 'rental' && !drop) {
      setLocationError('Please select a drop destination.');
      return false;
    }
    if (tripType === 'city' && drop && pickup.id === drop.id) {
      setLocationError('Pickup and drop locations cannot be the same.');
      return false;
    }
    if (scheduleMode === 'later') {
      if (!scheduledAt) {
        setScheduleError('Please choose a pickup date and time.');
        return false;
      }
      const chosen = new Date(scheduledAt).getTime();
      if (Number.isNaN(chosen) || chosen < Date.now() + 10 * 60 * 1000) {
        setScheduleError('Scheduled time must be at least 10 minutes in the future.');
        return false;
      }
    }
    return true;
  };

  const handleFetchFares = async () => {
    if (!validateInputs() || !pickup) return;
    setLoadingFares(true);
    setApiError(null);
    try {
      const effectiveDrop = tripType === 'rental' ? pickup : (drop ?? pickup);
      const data = await bookingService.estimateFares({
        tripType,
        pickup,
        drop: effectiveDrop,
        rentalPackage,
        outstationRoundTrip,
        promoCode,
      });
      setEstimates(data);
    } catch {
      setApiError('Unable to fetch simulated fare estimates. Please try again.');
    } finally {
      setLoadingFares(false);
    }
  };

  useEffect(() => {
    if (pickup && (tripType === 'rental' || (drop && pickup.id !== drop.id)) && estimates.length === 0 && !activeBooking) {
      void handleFetchFares();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripType]);

  const handleConfirmBooking = async () => {
    if (!validateInputs() || !pickup) return;
    const effectiveDrop = tripType === 'rental' ? pickup : drop;
    if (!effectiveDrop) return;

    const vehicle = VEHICLE_OPTIONS.find((v) => v.id === selectedVehicleId) ?? VEHICLE_OPTIONS[2];
    const fare = estimates.find((e) => e.vehicleId === selectedVehicleId);
    if (!fare) {
      await handleFetchFares();
      return;
    }

    setBookingLoading(true);
    setApiError(null);
    try {
      const record = await bookingService.createBooking({
        tripType,
        pickup,
        drop: effectiveDrop,
        vehicle,
        fare,
        scheduleMode,
        scheduledAt: scheduleMode === 'later' ? scheduledAt : undefined,
        rentalPackage: tripType === 'rental' ? rentalPackage : undefined,
        outstationRoundTrip: tripType === 'outstation' ? outstationRoundTrip : undefined,
        paymentMethod,
      });
      setActiveBooking(record);
      addBookingToHistory(record);
    } catch {
      setApiError('Simulated booking failed. Please retry.');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleAdvanceStatus = (next: RideStatus) => {
    if (activeBooking) {
      void bookingService.updateRideStatus(activeBooking.id, next);
    }
    updateActiveBookingStatus(next);
  };

  const handleCancelActive = () => {
    if (activeBooking) {
      void bookingService.updateRideStatus(activeBooking.id, 'cancelled');
      cancelBooking(activeBooking.id);
    }
  };

  const handleMapSelectHub = (loc: MockLocation) => {
    if (activeBooking) return;
    if (mapTarget === 'pickup') {
      setPickup(loc);
      setMapTarget('drop');
    } else {
      setDrop(loc);
      setMapTarget('pickup');
    }
  };

  const selectedEstimate = estimates.find((e) => e.vehicleId === selectedVehicleId);

  return (
    <Box className="odo-page-shell">
      <Box maxWidth={1320} mx="auto" mb={3}>
        <Stack direction="row" spacing={1} alignItems="center" mb={1}>
          <Chip
            size="small"
            icon={<Sparkles size={13} />}
            label="Instant City, Rental & Outstation"
            sx={{ bgcolor: '#FFF4E6', color: '#9A3412', '& .MuiChip-icon': { color: '#C2410C' } }}
          />
        </Stack>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', md: '2.1rem' }, letterSpacing: '-0.02em' }}>
          Book your <span className="odo-lime-highlight">ODOO TAXI</span> ride
        </Typography>
        <Typography variant="body2" color="text.secondary" mt={0.5}>
          Compare Bike, Auto, Mini, Sedan &amp; SUV fares instantly. Connected to ODOO TAXI backend with mock fallback.
        </Typography>
      </Box>

      <Box className="odo-split-layout">
        <Box className="odo-booking-panel">
          {activeBooking ? (
            <>
              <BookingConfirmation
                booking={activeBooking}
                onCancel={handleCancelActive}
                onNewRide={resetFlow}
              />
              <LiveTrackingCard
                status={activeBooking.status}
                etaMins={activeBooking.fare.etaMins}
                onAdvanceStatus={handleAdvanceStatus}
              />
            </>
          ) : (
            <Stack spacing={2}>
              <TripTypeTabs value={tripType} onChange={setTripType} />

              <LocationSelector
                tripType={tripType}
                pickup={pickup}
                drop={drop}
                rentalPackage={rentalPackage}
                outstationRoundTrip={outstationRoundTrip}
                validationError={locationError}
                onPickupChange={setPickup}
                onDropChange={setDrop}
                onSwap={swapLocations}
                onRentalPackageChange={setRentalPackage}
                onOutstationRoundTripChange={setOutstationRoundTrip}
              />

              <SchedulePicker
                mode={scheduleMode}
                scheduledAt={scheduledAt}
                error={scheduleError}
                onModeChange={setScheduleMode}
                onScheduledAtChange={setScheduledAt}
              />

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  label="Promo Code (try ODOLIME)"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <Box sx={{ mr: 0.75, display: 'flex', color: '#6B7280' }}>
                        <Tag size={15} />
                      </Box>
                    ),
                  }}
                  sx={{ flex: 1 }}
                />
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleFetchFares}
                  disabled={loadingFares}
                >
                  {loadingFares ? 'Checking...' : 'Check Fares'}
                </Button>
              </Stack>

              {apiError && (
                <StateFeedback
                  type="error"
                  title="Could not load fares"
                  description={apiError}
                  actionLabel="Retry"
                  onAction={handleFetchFares}
                />
              )}

              <Divider />

              {loadingFares ? (
                <StateFeedback
                  type="loading"
                  title="Calculating routes & fares..."
                  description="Estimating distance, ETA, and vehicle availability (simulated)."
                />
              ) : estimates.length === 0 ? (
                <StateFeedback
                  type="empty"
                  title="Ready to estimate"
                  description="Choose pickup and drop locations above, then click Check Fares."
                />
              ) : (
                <Stack spacing={2} className="odo-animate-fade-up">
                  <Typography variant="subtitle2" fontWeight={800}>
                    Choose a Ride ({estimates[0]?.distanceKm} km · ~{estimates[0]?.durationMins} mins)
                  </Typography>

                  <VehicleSelector
                    estimates={estimates}
                    selectedId={selectedVehicleId}
                    onSelect={setSelectedVehicleId}
                  />

                  <PaymentSelector value={paymentMethod} onChange={setPaymentMethod} />

                  <Button
                    fullWidth
                    size="large"
                    variant="contained"
                    color="secondary"
                    endIcon={<ArrowRight size={18} />}
                    onClick={handleConfirmBooking}
                    disabled={bookingLoading}
                    sx={{ py: 1.4, fontSize: '1rem' }}
                  >
                    {bookingLoading
                      ? 'Confirming Simulated Ride...'
                      : `${scheduleMode === 'later' ? 'Schedule' : 'Book'} ${
                          VEHICLE_OPTIONS.find((v) => v.id === selectedVehicleId)?.name ?? 'Ride'
                        } · ₹${selectedEstimate?.totalFare ?? 0}`}
                  </Button>
                </Stack>
              )}
            </Stack>
          )}
        </Box>

        <Box className="odo-map-panel">
          <InteractiveMapMock
            pickup={pickup}
            drop={tripType === 'rental' ? pickup : drop}
            activeStatus={activeBooking?.status}
            onSelectHub={handleMapSelectHub}
          />
        </Box>
      </Box>

      <Box maxWidth={1320} mx="auto" mt={5}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
            gap: 2,
          }}
        >
          {[
            {
              icon: <Timer size={20} />,
              title: 'Upfront Simulated Fares',
              desc: 'Transparent base, distance, and platform fees across Bike, Auto, Mini, Sedan & SUV.',
            },
            {
              icon: <Shield size={20} />,
              title: 'PIN-Verified Dispatch',
              desc: 'Every simulated ride generates a 4-digit verification PIN and driver profile card.',
            },
            {
              icon: <Check size={20} />,
              title: 'Connected Backend API',
              desc: 'Backed by api-gateway and core services with automatic local mock fallback if offline.',
            },
          ].map((item) => (
            <Box
              key={item.title}
              sx={{
                p: 2.5,
                bgcolor: '#FFFFFF',
                borderRadius: 3,
                border: '1px solid #E5E7EB',
              }}
            >
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 2,
                  bgcolor: '#0B0D0E',
                  color: '#FF8509',
                  display: 'grid',
                  placeItems: 'center',
                  mb: 1.5,
                }}
              >
                {item.icon}
              </Box>
              <Typography variant="subtitle1" fontWeight={700}>
                {item.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5}>
                {item.desc}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
};
