import React from 'react';
import { Avatar, Box, Button, Chip, Divider, Stack, Typography } from '@mui/material';
import { Calendar, CheckCircle2, Phone, ShieldCheck, Star, XCircle } from 'lucide-react';
import { StatusChip } from '@/components/common/StatusChip';
import { ShipmentBooking } from '@/types/booking';

interface BookingConfirmationProps {
  booking: ShipmentBooking;
  onCancel: () => void;
  onNewShipment: () => void;
}

export const BookingConfirmation: React.FC<BookingConfirmationProps> = ({
  booking,
  onCancel,
  onNewShipment,
}) => {
  const canCancel = booking.status !== 'delivered' && booking.status !== 'cancelled';

  return (
    <Box className="vaygo-animate-fade-up">
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Stack direction="row" spacing={1} alignItems="center">
          <CheckCircle2 size={20} color="#B91C1C" />
          <Typography variant="subtitle1" fontWeight={800}>
            Shipment #{booking.id}
          </Typography>
        </Stack>
        <StatusChip status={booking.status} />
      </Stack>

      <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#111827', color: '#FFFFFF', mb: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Box>
            <Typography variant="caption" sx={{ color: '#9CA3AF' }}>
              Share Pickup PIN with Partner (Simulated)
            </Typography>
            <Typography variant="h5" sx={{ color: '#DC2626', letterSpacing: 4, fontWeight: 800 }}>
              {booking.pickupPin}
            </Typography>
          </Box>
          <Chip
            icon={<ShieldCheck size={14} />}
            label="PIN Verified"
            size="small"
            sx={{ bgcolor: '#24292F', color: '#DC2626', '& .MuiChip-icon': { color: '#DC2626' } }}
          />
        </Stack>
      </Box>

      <Box sx={{ p: 1.5, border: '1px solid #E5E7EB', borderRadius: 2.5, mb: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Avatar sx={{ bgcolor: '#111827', color: '#DC2626', fontWeight: 700 }}>
              {booking.partner.name.charAt(0)}
            </Avatar>
            <Box>
              <Typography variant="subtitle2" fontWeight={700}>
                {booking.partner.name}
              </Typography>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Star size={13} fill="#F59E0B" color="#F59E0B" />
                <Typography variant="caption" fontWeight={600}>
                  {booking.partner.rating} ({booking.partner.deliveriesCount} deliveries)
                </Typography>
              </Stack>
            </Box>
          </Stack>
          <Box textAlign="right">
            <Typography variant="caption" fontWeight={800} sx={{ bgcolor: '#F3F4F6', px: 1, py: 0.4, borderRadius: 1 }}>
              {booking.partner.plateNumber}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
              {booking.partner.vehicleModel}
            </Typography>
          </Box>
        </Stack>
        <Stack direction="row" alignItems="center" spacing={0.75} mt={1.25} sx={{ color: '#4B5563' }}>
          <Phone size={14} />
          <Typography variant="caption">Demo Contact: {booking.partner.phoneMasked}</Typography>
        </Stack>
      </Box>

      <Stack spacing={0.75} mb={2}>
        <Typography variant="body2">
          <strong>Pickup:</strong> {booking.pickup.name}
        </Typography>
        {booking.intermediateStop && (
          <Typography variant="body2">
            <strong>Stop:</strong> {booking.intermediateStop.name}
          </Typography>
        )}
        <Typography variant="body2">
          <strong>Drop:</strong> {booking.drop.name}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Cargo: {booking.goodsType} ({booking.goodsWeightKg} kg)
          {booking.helperRequired ? ' · +Helper' : ''}
          {booking.protectionCover ? ' · +Protection Cover' : ''}
        </Typography>
        {booking.scheduleMode === 'later' && booking.scheduledAt && (
          <Stack direction="row" spacing={0.75} alignItems="center" color="text.secondary">
            <Calendar size={14} />
            <Typography variant="caption">
              Scheduled for {new Date(booking.scheduledAt).toLocaleString()}
            </Typography>
          </Stack>
        )}
        <Divider sx={{ my: 1 }} />
        <Stack direction="row" justifyContent="space-between">
          <Typography variant="body2" color="text.secondary">
            {booking.vehicle.name} · {booking.paymentMethod.toUpperCase()} (Simulated)
          </Typography>
          <Typography variant="subtitle1" fontWeight={800}>
            ₹{booking.fare.totalFare}
          </Typography>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.25}>
        {canCancel && (
          <Button fullWidth variant="outlined" color="error" startIcon={<XCircle size={16} />} onClick={onCancel}>
            Cancel Shipment
          </Button>
        )}
        <Button fullWidth variant="contained" color="secondary" onClick={onNewShipment}>
          Book Another Vehicle
        </Button>
      </Stack>
    </Box>
  );
};
