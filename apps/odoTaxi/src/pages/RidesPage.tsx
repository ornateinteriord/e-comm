import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { Calendar, Receipt, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { StateFeedback } from '@/components/common/StateFeedback';
import { StatusChip } from '@/components/common/StatusChip';
import { useBookingStore } from '@/store/useBookingStore';
import { BookingRecord } from '@/types/booking';

type FilterTab = 'all' | 'upcoming' | 'completed' | 'cancelled';

export const RidesPage: React.FC = () => {
  const navigate = useNavigate();
  const { rideHistory, rebookFromHistory, cancelBooking } = useBookingStore();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedReceipt, setSelectedReceipt] = useState<BookingRecord | null>(null);

  const filtered = rideHistory.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'upcoming') {
      return r.status !== 'completed' && r.status !== 'cancelled';
    }
    return r.status === filter;
  });

  const handleRebook = (record: BookingRecord) => {
    rebookFromHistory(record);
    navigate('/book');
  };

  return (
    <Box className="odo-page-shell">
      <Container maxWidth="md">
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2.5} flexWrap="wrap" gap={1}>
          <Typography variant="h4" fontWeight={800}>
            My Rides
          </Typography>
          <Button variant="contained" color="secondary" onClick={() => navigate('/book')}>
            Book New Ride
          </Button>
        </Stack>

        <Tabs
          value={filter}
          onChange={(_, v) => setFilter(v as FilterTab)}
          sx={{ mb: 3, borderBottom: '1px solid #E5E7EB' }}
        >
          <Tab value="all" label={`All (${rideHistory.length})`} />
          <Tab value="upcoming" label="Active / Upcoming" />
          <Tab value="completed" label="Completed" />
          <Tab value="cancelled" label="Cancelled" />
        </Tabs>

        {filtered.length === 0 ? (
          <StateFeedback
            type="empty"
            title="No rides in this category"
            description="Your simulated bookings and scheduled rides will appear here."
            actionLabel="Book a Ride"
            onAction={() => navigate('/book')}
          />
        ) : (
          <Stack spacing={2}>
            {filtered.map((ride) => (
              <Card key={ride.id}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', sm: 'center' }}
                    spacing={1.5}
                    mb={1.5}
                  >
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <Typography variant="subtitle1" fontWeight={800}>
                        #{ride.id}
                      </Typography>
                      <Chip size="small" label={ride.tripType.toUpperCase()} />
                      <StatusChip status={ride.status} />
                    </Stack>
                    <Typography variant="h6" fontWeight={800}>
                      ₹{ride.fare.totalFare}
                    </Typography>
                  </Stack>

                  <Typography variant="body2" mb={0.5}>
                    <strong>From:</strong> {ride.pickup.name}
                  </Typography>
                  <Typography variant="body2" mb={1}>
                    <strong>To:</strong> {ride.drop.name}
                  </Typography>

                  <Stack direction="row" spacing={2} alignItems="center" color="text.secondary" flexWrap="wrap">
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <Calendar size={14} />
                      <Typography variant="caption">
                        {new Date(ride.createdAt).toLocaleString()}
                      </Typography>
                    </Stack>
                    <Typography variant="caption">
                      {ride.vehicle.name} · {ride.fare.distanceKm} km · {ride.paymentMethod.toUpperCase()}
                    </Typography>
                  </Stack>

                  <Divider sx={{ my: 1.5 }} />

                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Receipt size={15} />}
                      onClick={() => setSelectedReceipt(ride)}
                    >
                      Fare Receipt
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      color="secondary"
                      startIcon={<RotateCcw size={15} />}
                      onClick={() => handleRebook(ride)}
                    >
                      Rebook
                    </Button>
                    {ride.status !== 'completed' && ride.status !== 'cancelled' && (
                      <Button
                        size="small"
                        color="error"
                        onClick={() => cancelBooking(ride.id)}
                      >
                        Cancel
                      </Button>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}

        <Dialog open={Boolean(selectedReceipt)} onClose={() => setSelectedReceipt(null)} fullWidth maxWidth="xs">
          {selectedReceipt && (
            <>
              <DialogTitle fontWeight={800}>
                Simulated Receipt #{selectedReceipt.id}
              </DialogTitle>
              <DialogContent dividers>
                <Stack spacing={1}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">Base Fare</Typography>
                    <Typography variant="body2">₹{selectedReceipt.fare.baseFare}</Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">Distance &amp; Time</Typography>
                    <Typography variant="body2">₹{selectedReceipt.fare.distanceFare}</Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">Platform Fee</Typography>
                    <Typography variant="body2">₹{selectedReceipt.fare.platformFee}</Typography>
                  </Stack>
                  {selectedReceipt.fare.discount > 0 && (
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" color="success.main">Promo Discount</Typography>
                      <Typography variant="body2" color="success.main">-₹{selectedReceipt.fare.discount}</Typography>
                    </Stack>
                  )}
                  <Divider />
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="subtitle1" fontWeight={800}>Total (Simulated)</Typography>
                    <Typography variant="subtitle1" fontWeight={800}>₹{selectedReceipt.fare.totalFare}</Typography>
                  </Stack>
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setSelectedReceipt(null)}>Close</Button>
              </DialogActions>
            </>
          )}
        </Dialog>
      </Container>
    </Box>
  );
};
