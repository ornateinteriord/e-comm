import React from 'react';
import { Link as RouterLink, Navigate } from 'react-router';
import { Box, Button, Card, Chip, Container, Grid, Stack, Typography } from '@mui/material';
import { ArrowForward as ArrowIcon, LocalTaxi as TaxiIcon, Shield as SafeIcon } from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';
import { TAXI_VEHICLES } from '@/data/vehicles';
import { LegalFooter } from '@/components/layout/LegalFooter';

export const HomePage: React.FC = () => {
  const { role } = useAuthStore();
  if (role === 'partner') return <Navigate to="/partner" replace />;

  return (
    <Box sx={{ bgcolor: '#F7F8FA' }}>
      <Box sx={{ bgcolor: '#0B0D0E', color: '#FFFFFF', py: { xs: 5, md: 8 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={4} alignItems="center">
            <Grid item xs={12} md={6}>
              <Chip
                label="PREPAID · OTP START · LIVE TRACKING"
                size="small"
                sx={{ bgcolor: 'rgba(255,133,9,0.2)', color: '#FDBA74', fontWeight: 800, mb: 2, letterSpacing: '0.06em' }}
              />
              <Typography variant="h3" sx={{ fontSize: { xs: '2rem', md: '2.9rem' }, lineHeight: 1.12, fontWeight: 800, mb: 2 }}>
                Reliable rides across your city in minutes.
              </Typography>
              <Typography variant="body1" sx={{ color: '#D1D5DB', mb: 3, maxWidth: 480 }}>
                Auto, Mini, Prime Sedan, SUV, or Executive Luxury — transparent upfront fares paid securely via Razorpay.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <Button
                  component={RouterLink}
                  to="/book"
                  variant="contained"
                  color="secondary"
                  size="large"
                  endIcon={<ArrowIcon />}
                  sx={{ py: 1.4, px: 3, fontWeight: 800 }}
                >
                  Book a Ride
                </Button>
                <Button
                  component={RouterLink}
                  to="/register?role=partner"
                  variant="outlined"
                  size="large"
                  startIcon={<TaxiIcon />}
                  sx={{ py: 1.4, px: 3, fontWeight: 700, borderColor: 'rgba(255,255,255,0.25)', color: '#FFFFFF' }}
                >
                  Drive with ODOO Taxi
                </Button>
              </Stack>
            </Grid>
            <Grid item xs={12} md={6}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }, gap: 1.5 }}>
                {TAXI_VEHICLES.map((v) => (
                  <Card
                    key={v.type}
                    component={RouterLink}
                    to={`/book?vehicle=${v.type}`}
                    sx={{
                      p: 1.5,
                      textAlign: 'center',
                      textDecoration: 'none',
                      bgcolor: '#FFFFFF',
                      border: '1px solid #E5E7EB',
                      color: '#0B0D0E',
                      '&:hover': { borderColor: '#FF8509' },
                    }}
                  >
                    <Box component="img" src={v.image} alt={v.label} sx={{ width: '100%', height: 56, objectFit: 'contain', mb: 0.5 }} />
                    <Typography variant="caption" fontWeight={800} display="block" noWrap>{v.label}</Typography>
                  </Card>
                ))}
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Card sx={{ p: 2.5, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2 }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <SafeIcon sx={{ color: '#FF8509', fontSize: 30 }} />
            <Box>
              <Typography fontWeight={800}>Safe &amp; Verified Trips</Typography>
              <Typography variant="body2" color="text.secondary">Every ride includes a 4-digit Start OTP, live GPS sharing, and verified drivers.</Typography>
            </Box>
          </Stack>
          <Button component={RouterLink} to="/book" variant="contained" color="secondary" sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
            Get Fare Estimate
          </Button>
        </Card>
      </Container>
      <LegalFooter />
    </Box>
  );
};
