import React from 'react';
import { Link as RouterLink, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Card, Chip, CircularProgress, Container, Stack, Typography } from '@mui/material';
import { LocalShipping as TruckIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';

export const OrdersPage: React.FC = () => {
  const { role, user } = useAuthStore();

  const { data: items = [], isLoading, isError, error, refetch } = useQuery<any[]>({
    queryKey: ['vaygo-orders', user?.id],
    queryFn: async () => {
      const resp = await api.get('/carrier/orders');
      return resp.data?.data?.items || [];
    },
    enabled: role === 'customer',
    refetchInterval: 12_000,
    placeholderData: (prev) => prev,
  });

  if (role !== 'customer') return <Navigate to="/login" replace />;

  return (
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: 'calc(100vh - 64px)', py: 3, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="md">
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2.5 }}>
          <Typography variant="h5" fontWeight={800}>My Bookings</Typography>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" onClick={() => void refetch()} startIcon={<RefreshIcon />}>
              Refresh
            </Button>
            <Button size="small" variant="contained" color="secondary" component={RouterLink} to="/book">
              New Booking
            </Button>
          </Stack>
        </Stack>

        {isError && <Alert severity="error" sx={{ mb: 2 }}>{getApiErrorMessage(error)}</Alert>}

        {isLoading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>
        ) : items.length === 0 ? (
          <Card sx={{ p: 4, textAlign: 'center' }}>
            <TruckIcon sx={{ fontSize: 40, color: '#94A3B8', mb: 1 }} />
            <Typography fontWeight={800}>No bookings yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Book a Mini 3W, Tata Ace, Truck, or Packers &amp; Movers service.
            </Typography>
            <Button component={RouterLink} to="/book" variant="contained" color="secondary">
              Book Now
            </Button>
          </Card>
        ) : (
          <Stack spacing={1.5}>
            {items.map((o) => {
              const oid = o.id || o._id || o.bookingCode;
              return (
                <Card
                  key={oid}
                  component={RouterLink}
                  to={`/orders/${oid}`}
                  sx={{ p: 2, textDecoration: 'none', color: 'inherit', display: 'block', '&:hover': { borderColor: '#DC2626' } }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={800} className="tnum">#{o.bookingCode} · {o.vehicleLabel}</Typography>
                      <Typography variant="caption" color="text.secondary" display="block" noWrap>
                        From: {o.pickupLocation?.line1}, {o.pickupLocation?.city}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" noWrap>
                        To: {o.dropLocation?.line1}, {o.dropLocation?.city}
                      </Typography>
                    </Box>
                    <Stack alignItems="flex-end" spacing={0.5} flexShrink={0}>
                      <Typography fontWeight={900} className="tnum">₹{Math.round((o.pricing?.grandTotalPaise || 0) / 100)}</Typography>
                      <Chip
                        size="small"
                        color={o.status === 'delivered' ? 'success' : o.status === 'cancelled' || o.status === 'failed' ? 'error' : 'secondary'}
                        label={String(o.status || '').replace(/_/g, ' ')}
                        sx={{ fontWeight: 700, textTransform: 'capitalize', height: 22 }}
                      />
                    </Stack>
                  </Stack>
                </Card>
              );
            })}
          </Stack>
        )}
      </Container>
    </Box>
  );
};
