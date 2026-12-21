import React from 'react';
import { Link as RouterLink, Navigate } from 'react-router';
import { Box, Button, Card, Chip, Container, Grid, Stack, Typography } from '@mui/material';
import {
  ArrowForward as ArrowIcon,
  HomeWork as MoversIcon,
  LocalShipping as TruckIcon,
  VerifiedUser as SafeIcon,
} from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';
import { VAYGO_VEHICLES } from '@/data/vehicles';
import { LegalFooter } from '@/components/layout/LegalFooter';

export const HomePage: React.FC = () => {
  const { role } = useAuthStore();
  if (role === 'partner') return <Navigate to="/partner" replace />;

  return (
    <Box sx={{ bgcolor: '#F9FAFB' }}>
      <Box sx={{ bgcolor: '#111827', color: '#FFFFFF', py: { xs: 5, md: 8 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={4} alignItems="center">
            <Grid item xs={12} md={6}>
              <Chip
                label="PREPAID · LIVE GPS · VERIFIED FLEET"
                size="small"
                sx={{ bgcolor: 'rgba(220,38,38,0.2)', color: '#FCA5A5', fontWeight: 800, mb: 2, letterSpacing: '0.06em' }}
              />
              <Typography
                variant="h3"
                sx={{ fontSize: { xs: '2rem', md: '2.9rem' }, lineHeight: 1.12, fontWeight: 800, mb: 2 }}
              >
                Move goods across your city or outstation — fast.
              </Typography>
              <Typography variant="body1" sx={{ color: '#D1D5DB', mb: 3, maxWidth: 500 }}>
                Mini 3W, 3-Wheeler cargo, Tata Ace with optional helpers (up to 5), heavy trucks up to 22ft, and full Packers &amp; Movers.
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
                  Book a Truck
                </Button>
                <Button
                  component={RouterLink}
                  to="/book?service=packers"
                  variant="outlined"
                  size="large"
                  startIcon={<MoversIcon />}
                  sx={{ py: 1.4, px: 3, fontWeight: 700, borderColor: 'rgba(255,255,255,0.25)', color: '#FFFFFF' }}
                >
                  Packers &amp; Movers
                </Button>
              </Stack>
            </Grid>
            <Grid item xs={12} md={6}>
              <Grid container spacing={1.5}>
                {[
                  { icon: <TruckIcon sx={{ color: '#DC2626' }} />, title: 'Trucks & Cargo', desc: '10 commercial vehicles from 90 kg to 7,000 kg', to: '/book' },
                  { icon: <MoversIcon sx={{ color: '#DC2626' }} />, title: 'Packers & Movers', desc: 'Within city & between cities home/office shifting', to: '/book?service=packers' },
                ].map((c) => (
                  <Grid item xs={12} sm={6} key={c.title}>
                    <Card
                      component={RouterLink}
                      to={c.to}
                      sx={{
                        p: 2.5,
                        textDecoration: 'none',
                        bgcolor: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: '#FFFFFF',
                        display: 'block',
                        '&:hover': { bgcolor: 'rgba(255,255,255,0.1)' },
                      }}
                    >
                      {c.icon}
                      <Typography fontWeight={800} sx={{ mt: 1.5 }}>{c.title}</Typography>
                      <Typography variant="caption" sx={{ color: '#D1D5DB', display: 'block', mt: 0.5 }}>{c.desc}</Typography>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Grid>
          </Grid>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ mt: 5 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2.5 }}>
          <Typography variant="h5" fontWeight={800}>Our Fleet</Typography>
          <Button component={RouterLink} to="/book" color="secondary" sx={{ fontWeight: 700 }}>
            Get Live Fare →
          </Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)' }, gap: 1.5 }}>
          {VAYGO_VEHICLES.map((v) => (
            <Card
              key={v.key}
              component={RouterLink}
              to={`/book?vehicle=${v.key}`}
              sx={{ p: 1.5, textAlign: 'center', textDecoration: 'none', color: 'inherit', transition: 'transform .15s', '&:hover': { transform: 'translateY(-2px)', borderColor: '#DC2626' } }}
            >
              <Box component="img" src={v.image} alt={v.label} sx={{ width: '100%', height: 76, objectFit: 'contain', mb: 1 }} />
              <Typography variant="subtitle2" fontWeight={800}>{v.label}</Typography>
              <Typography variant="caption" color="text.secondary">{v.capacityLabel} · {v.dimensionsLabel}</Typography>
            </Card>
          ))}
        </Box>

        <Card sx={{ mt: 4, p: 2.5, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2 }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <SafeIcon sx={{ color: '#DC2626', fontSize: 30 }} />
            <Box>
              <Typography fontWeight={800}>Own a Mini 3W, Auto, Tata Ace or Truck?</Typography>
              <Typography variant="body2" color="text.secondary">Register as a VayGo Partner and start receiving prepaid bookings.</Typography>
            </Box>
          </Stack>
          <Button component={RouterLink} to="/register?role=partner" variant="contained" sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>
            Become a Partner
          </Button>
        </Card>
      </Container>
      <LegalFooter />
    </Box>
  );
};
