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
import { ShipmentBooking } from '@/types/booking';

type FilterTab = 'all' | 'active' | 'delivered' | 'cancelled';

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { shipmentHistory, rebookFromHistory, cancelBooking } = useBookingStore();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [receipt, setReceipt] = useState<ShipmentBooking | null>(null);

  const filtered = shipmentHistory.filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'active') return s.status !== 'delivered' && s.status !== 'cancelled';
    return s.status === filter;
  });

  const handleRebook = (record: ShipmentBooking) => {
    rebookFromHistory(record);
    navigate('/book');
  };

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="md">
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2.5} flexWrap="wrap" gap={1}>
          <Typography variant="h4" fontWeight={800}>
            My Shipments &amp; Orders
          </Typography>
          <Button variant="contained" color="secondary" onClick={() => navigate('/book')}>
            Book New Vehicle
          </Button>
        </Stack>

        <Tabs value={filter} onChange={(_, v) => setFilter(v as FilterTab)} sx={{ mb: 3, borderBottom: '1px solid #E5E7EB' }}>
          <Tab value="all" label={`All (${shipmentHistory.length})`} />
          <Tab value="active" label="Active" />
          <Tab value="delivered" label="Delivered" />
          <Tab value="cancelled" label="Cancelled" />
        </Tabs>

        {filtered.length === 0 ? (
          <StateFeedback
            type="empty"
            title="No shipments in this category"
            description="Your simulated freight bookings and scheduled pickups will appear here."
            actionLabel="Book a Vehicle"
            onAction={() => navigate('/book')}
          />
        ) : (
          <Stack spacing={2}>
            {filtered.map((item) => (
              <Card key={item.id}>
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={1} mb={1.5}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <Typography variant="subtitle1" fontWeight={800}>#{item.id}</Typography>
                      <Chip size="small" label={item.serviceType.toUpperCase()} />
                      <StatusChip status={item.status} />
                    </Stack>
                    <Typography variant="h6" fontWeight={800}>₹{item.fare.totalFare}</Typography>
                  </Stack>

                  <Typography variant="body2" mb={0.5}><strong>From:</strong> {item.pickup.name}</Typography>
                  <Typography variant="body2" mb={0.5}><strong>To:</strong> {item.drop.name}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                    {item.vehicle.name} ({item.goodsType}, {item.goodsWeightKg} kg)
                  </Typography>

                  <Stack direction="row" spacing={1.5} alignItems="center" color="text.secondary">
                    <Calendar size={14} />
                    <Typography variant="caption">{new Date(item.createdAt).toLocaleString()}</Typography>
                  </Stack>

                  <Divider sx={{ my: 1.5 }} />
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button size="small" variant="outlined" startIcon={<Receipt size={15} />} onClick={() => setReceipt(item)}>
                      Receipt
                    </Button>
                    <Button size="small" variant="contained" color="secondary" startIcon={<RotateCcw size={15} />} onClick={() => handleRebook(item)}>
                      Rebook
                    </Button>
                    {item.status !== 'delivered' && item.status !== 'cancelled' && (
                      <Button size="small" color="error" onClick={() => cancelBooking(item.id)}>
                        Cancel
                      </Button>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}

        <Dialog open={Boolean(receipt)} onClose={() => setReceipt(null)} fullWidth maxWidth="xs">
          {receipt && (
            <>
              <DialogTitle fontWeight={800}>Simulated Receipt #{receipt.id}</DialogTitle>
              <DialogContent dividers>
                <Stack spacing={1}>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Base Fare</Typography><Typography variant="body2">₹{receipt.fare.baseFare}</Typography></Stack>
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Distance Fare</Typography><Typography variant="body2">₹{receipt.fare.distanceFare}</Typography></Stack>
                  {receipt.fare.helperCharge > 0 && <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Loading Helper</Typography><Typography variant="body2">₹{receipt.fare.helperCharge}</Typography></Stack>}
                  {receipt.fare.protectionFee > 0 && <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Goods Protection</Typography><Typography variant="body2">₹{receipt.fare.protectionFee}</Typography></Stack>}
                  <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="text.secondary">Platform Fee</Typography><Typography variant="body2">₹{receipt.fare.platformFee}</Typography></Stack>
                  {receipt.fare.discount > 0 && <Stack direction="row" justifyContent="space-between"><Typography variant="body2" color="success.main">Promo Discount</Typography><Typography variant="body2" color="success.main">-₹{receipt.fare.discount}</Typography></Stack>}
                  <Divider />
                  <Stack direction="row" justifyContent="space-between"><Typography variant="subtitle1" fontWeight={800}>Total (Simulated)</Typography><Typography variant="subtitle1" fontWeight={800}>₹{receipt.fare.totalFare}</Typography></Stack>
                </Stack>
              </DialogContent>
              <DialogActions><Button onClick={() => setReceipt(null)}>Close</Button></DialogActions>
            </>
          )}
        </Dialog>
      </Container>
    </Box>
  );
};
