import React, { useEffect, useState } from 'react';
import { Link as RouterLink, Navigate } from 'react-router';
import { Alert, Box, Button, Card, Chip, CircularProgress, Container, Stack, Typography } from '@mui/material';
import { LocalTaxi as TaxiIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';

export const RidesPage: React.FC = () => {
  const { role } = useAuthStore();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const resp = await api.get('/taxi/rides');
      setItems(resp.data?.data?.items || []);
      setError('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'customer') void load();
  }, [role]);

  if (role !== 'customer') return <Navigate to="/login" replace />;

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: 3, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="md">
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2.5 }}>
          <Typography variant="h5" fontWeight={800}>My Rides</Typography>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" onClick={() => void load()} startIcon={<RefreshIcon />}>Refresh</Button>
            <Button size="small" variant="contained" color="secondary" component={RouterLink} to="/book">Book Ride</Button>
          </Stack>
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {loading ? (
          <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress color="secondary" /></Box>
        ) : items.length === 0 ? (
          <Card sx={{ p: 4, textAlign: 'center' }}>
            <TaxiIcon sx={{ fontSize: 40, color: '#9CA3AF', mb: 1 }} />
            <Typography fontWeight={800}>No rides yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Book a Bike Taxi, Auto, Mini, Sedan, SUV or Luxury cab.
            </Typography>
            <Button component={RouterLink} to="/book" variant="contained" color="secondary">Book Now</Button>
          </Card>
        ) : (
          <Stack spacing={1.5}>
            {items.map((r) => {
              const rid = r.id || r._id || r.rideCode;
              return (
                <Card
                  key={rid}
                  component={RouterLink}
                  to={`/rides/${rid}`}
                  sx={{ p: 2, textDecoration: 'none', color: 'inherit', display: 'block', '&:hover': { borderColor: '#FF8509' } }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={800}>#{r.rideCode} · {r.vehicleLabel}</Typography>
                      <Typography variant="caption" color="text.secondary" display="block" noWrap>
                        From: {r.pickupLocation?.line1}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" noWrap>
                        To: {r.dropLocation?.line1}
                      </Typography>
                    </Box>
                    <Stack alignItems="flex-end" spacing={0.5} flexShrink={0}>
                      <Typography fontWeight={900}>₹{Math.round((r.pricing?.grandTotalPaise || 0) / 100)}</Typography>
                      <Chip
                        size="small"
                        color={r.status === 'completed' ? 'success' : r.status === 'cancelled' ? 'error' : 'secondary'}
                        label={String(r.status || '').replace(/_/g, ' ')}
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
