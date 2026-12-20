import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Divider, Stack, TextField, Typography } from '@mui/material';
import { ArrowRight, Sparkles, Tag } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { BookingConfirmation } from '@/components/booking/BookingConfirmation';
import { InteractiveMapMock } from '@/components/booking/InteractiveMapMock';
import { LiveTrackingCard } from '@/components/booking/LiveTrackingCard';
import { LocationSelector } from '@/components/booking/LocationSelector';
import { PaymentSelector } from '@/components/booking/PaymentSelector';
import { SchedulePicker } from '@/components/booking/SchedulePicker';
import { ServiceTypeTabs } from '@/components/booking/ServiceTypeTabs';
import { VehicleSelector } from '@/components/booking/VehicleSelector';
import { StateFeedback } from '@/components/common/StateFeedback';
import { CARRIER_VEHICLES } from '@/data/vehicles';
import { vaygoBookingService } from '@/services/bookingService';
import { useBookingStore } from '@/store/useBookingStore';
import { CarrierLocation, ShipmentStatus } from '@/types/booking';

export const BookPage: React.FC = () => {
  const {
    serviceType,
    pickup,
    drop,
    intermediateStop,
    goodsType,
    goodsWeightKg,
    helperRequired,
    protectionCover,
    scheduleMode,
    scheduledAt,
    promoCode,
    selectedVehicleId,
    paymentMethod,
    estimates,
    offlineFallback,
    activeBooking,
    setServiceType,
    setPickup,
    setDrop,
    setIntermediateStop,
    swapLocations,
    setGoodsType,
    setGoodsWeightKg,
    setHelperRequired,
    setProtectionCover,
    setScheduleMode,
    setScheduledAt,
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

    if (!pickup || !drop) {
      setLocationError('Please select both pickup and drop locations.');
      return false;
    }
    if (pickup.id === drop.id) {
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
    if (!validateInputs() || !pickup || !drop) return;
    setLoadingFares(true);
    setApiError(null);
    try {
      const res = await vaygoBookingService.estimateFares({
        serviceType,
        pickup,
        drop,
        intermediateStop,
        helperRequired,
        protectionCover,
        promoCode,
      });
      setEstimates(res.data, res.offlineFallback);
    } catch {
      setApiError('Unable to calculate fare estimates. Please retry.');
    } finally {
      setLoadingFares(false);
    }
  };

  useEffect(() => {
    if (pickup && drop && pickup.id !== drop.id && estimates.length === 0 && !activeBooking) {
      void handleFetchFares();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceType, helperRequired, protectionCover]);

  const handleConfirmBooking = async () => {
    if (!validateInputs() || !pickup || !drop) return;
    const vehicle = CARRIER_VEHICLES.find((v) => v.id === selectedVehicleId) ?? CARRIER_VEHICLES[2];
    const fare = estimates.find((e) => e.vehicleId === selectedVehicleId);
    if (!fare) {
      await handleFetchFares();
      return;
    }

    setBookingLoading(true);
    setApiError(null);
    try {
      const res = await vaygoBookingService.createBooking({
        serviceType,
        pickup,
        drop,
        intermediateStop,
        goodsType,
        goodsWeightKg,
        helperRequired,
        protectionCover,
        vehicle,
        fare,
        scheduleMode,
        scheduledAt: scheduleMode === 'later' ? scheduledAt : undefined,
        paymentMethod,
      });
      setActiveBooking(res.data);
      addBookingToHistory(res.data);
    } catch {
      setApiError('Simulated shipment booking failed. Please retry.');
    } finally {
      setBookingLoading(false);
    }
  };

  const handleAdvanceStatus = (next: ShipmentStatus) => {
    if (activeBooking) {
      void vaygoBookingService.updateStatus(activeBooking.id, next);
    }
    updateActiveBookingStatus(next);
  };

  const handleCancelActive = () => {
    if (activeBooking) {
      void vaygoBookingService.updateStatus(activeBooking.id, 'cancelled');
      cancelBooking(activeBooking.id);
    }
  };

  const handleMapSelectHub = (loc: CarrierLocation) => {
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
    <Box className="vaygo-page-shell">
      <Box maxWidth={1320} mx="auto">
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={2}>
          <Box>
            <Chip
              size="small"
              icon={<Sparkles size={13} />}
              label="Vaygo-carrier Dispatch Console"
              sx={{ bgcolor: '#FEF2F2', color: '#DC2626', mb: 1, '& .MuiChip-icon': { color: '#DC2626' } }}
            />
            <Typography variant="h4" sx={{ fontSize: { xs: '1.6rem', md: '2.1rem' }, letterSpacing: '-0.02em' }}>
              Dispatch a <span className="vaygo-red-highlight">Vaygo-carrier</span>
            </Typography>
          </Box>
          {serviceType === 'packers' && (
            <Button component={RouterLink} to="/packers-movers" variant="outlined" color="secondary">
              Full Packers &amp; Movers Estimator
            </Button>
          )}
        </Stack>

        {offlineFallback && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Offline/Demo Fallback Active: backend API gateway (`localhost:4000`) is unreachable, so local mock estimates are shown.
          </Alert>
        )}

        {/* Top Horizontal Route & Cargo Console */}
        {!activeBooking && (
          <Box className="vaygo-console-card">
            <ServiceTypeTabs value={serviceType} onChange={setServiceType} />

            <LocationSelector
              pickup={pickup}
              drop={drop}
              intermediateStop={intermediateStop}
              goodsType={goodsType}
              goodsWeightKg={goodsWeightKg}
              helperRequired={helperRequired}
              protectionCover={protectionCover}
              validationError={locationError}
              onPickupChange={setPickup}
              onDropChange={setDrop}
              onStopChange={setIntermediateStop}
              onSwap={swapLocations}
              onGoodsTypeChange={setGoodsType}
              onWeightChange={setGoodsWeightKg}
              onHelperChange={setHelperRequired}
              onProtectionChange={setProtectionCover}
            />

            <Divider sx={{ my: 2 }} />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1fr auto' },
                gap: 1.5,
                alignItems: 'start',
              }}
            >
              <SchedulePicker
                mode={scheduleMode}
                scheduledAt={scheduledAt}
                error={scheduleError}
                onModeChange={setScheduleMode}
                onScheduledAtChange={setScheduledAt}
              />

              <TextField
                label="Promo Code (try VAYGO15)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <Box sx={{ mr: 0.75, display: 'flex', color: '#DC2626' }}>
                      <Tag size={15} />
                    </Box>
                  ),
                }}
              />

              <Button
                variant="contained"
                color="secondary"
                size="large"
                onClick={handleFetchFares}
                disabled={loadingFares}
                sx={{ height: 52, px: 3.5 }}
              >
                {loadingFares ? 'Calculating...' : 'Calculate Carrier Fares'}
              </Button>
            </Box>

            {apiError && (
              <Box mt={2}>
                <StateFeedback
                  type="error"
                  title="Fare lookup failed"
                  description={apiError}
                  actionLabel="Retry"
                  onAction={handleFetchFares}
                />
              </Box>
            )}
          </Box>
        )}

        {/* Bottom 2-Column Split: Carriers first on mobile, Light Map on LEFT on desktop */}
        <Box className="vaygo-carrier-grid">
          <Box className="vaygo-map-panel" sx={{ order: { xs: 2, md: 1 } }}>
            <InteractiveMapMock
              pickup={pickup}
              drop={drop}
              intermediateStop={intermediateStop}
              activeStatus={activeBooking?.status}
              onSelectHub={handleMapSelectHub}
            />
          </Box>

          <Box className="vaygo-console-card" sx={{ borderTopColor: '#111827', order: { xs: 1, md: 2 } }}>
            {activeBooking ? (
              <>
                <BookingConfirmation
                  booking={activeBooking}
                  onCancel={handleCancelActive}
                  onNewShipment={resetFlow}
                />
                <LiveTrackingCard
                  status={activeBooking.status}
                  etaMins={activeBooking.fare.etaMins}
                  onAdvanceStatus={handleAdvanceStatus}
                />
              </>
            ) : loadingFares ? (
              <StateFeedback
                type="loading"
                title="Calculating carrier fares..."
                description="Checking distance, payload classes, and partner ETA (simulated)."
              />
            ) : estimates.length === 0 ? (
              <StateFeedback
                type="empty"
                title="Select route & click Calculate Carrier Fares"
                description="Your 4 carrier options (3-Wheeler / Ape to 17ft Container Truck) will appear here."
              />
            ) : (
              <Stack spacing={2.25} className="vaygo-animate-fade-up">
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Typography variant="h6" fontWeight={800}>
                    Available Carriers
                  </Typography>
                  <Chip
                    size="small"
                    label={`${estimates[0]?.distanceKm} km · ~${estimates[0]?.durationMins} mins`}
                    sx={{ bgcolor: '#FEF2F2', color: '#DC2626' }}
                  />
                </Stack>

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
                  sx={{ py: 1.5, fontSize: '1rem' }}
                >
                  {bookingLoading
                    ? 'Confirming Simulated Shipment...'
                    : `${scheduleMode === 'later' ? 'Schedule' : 'Confirm'} ${
                        CARRIER_VEHICLES.find((v) => v.id === selectedVehicleId)?.name ?? 'Vehicle'
                      } · ₹${selectedEstimate?.totalFare ?? 0}`}
                </Button>
              </Stack>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};
