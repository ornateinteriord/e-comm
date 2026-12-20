import React from 'react';
import { Box, Container, Divider, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';

export const Footer: React.FC = () => {
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: '#FFFFFF',
        color: '#111827',
        borderTop: '4px solid #DC2626',
        mt: 6,
      }}
    >
      <Container maxWidth="xl" sx={{ py: 5 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: '1.5fr 1fr 1fr 1fr' },
            gap: 4,
          }}
        >
          <Box>
            <Box
              component="img"
              src="/vaygo-logo.png"
              alt="Vaygo-carrier"
              sx={{
                height: { xs: 30, sm: 36 },
                width: 'auto',
                maxWidth: 185,
                objectFit: 'contain',
                display: 'block',
                mb: 1.5,
              }}
            />
            <Typography variant="body2" color="text.secondary" maxWidth={300}>
              E-Shopy Logistics Partner — Intra-city goods, intercity freight, Packers &amp; Movers, and enterprise fleet dispatch.
            </Typography>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#DC2626" mb={1.5}>
              Logistics
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#374151' }}>
              <RouterLink to="/">Home</RouterLink>
              <RouterLink to="/book">Book Vehicle</RouterLink>
              <RouterLink to="/packers-movers">Packers &amp; Movers</RouterLink>
              <RouterLink to="/enterprise">Enterprise B2B</RouterLink>
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#DC2626" mb={1.5}>
              Company
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#374151' }}>
              <RouterLink to="/about">About Us</RouterLink>
              <RouterLink to="/contact">Contact Us</RouterLink>
              <RouterLink to="/orders">My Shipments</RouterLink>
              <RouterLink to="/support">Support &amp; FAQs</RouterLink>
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#DC2626" mb={1.5}>
              Account &amp; Partners
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#374151' }}>
              <RouterLink to="/login">Customer / Partner Login</RouterLink>
              <RouterLink to="/register">Partner Onboarding</RouterLink>
              <RouterLink to="/profile">My Profile</RouterLink>
              <Typography variant="caption" color="text.secondary">
                logistics@vaygo.carrier.demo
              </Typography>
            </Stack>
          </Box>
        </Box>
      </Container>

      <Divider sx={{ borderColor: '#FEE2E2' }} />
      <Box sx={{ bgcolor: '#FEF2F2', pt: 2, pb: { xs: 9, md: 2 } }}>
        <Container maxWidth="xl">
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
            <Typography variant="caption" color="#991B1B" fontWeight={600}>
              © {new Date().getFullYear()} Vaygo-carrier · E-Shopy Logistics Partner Demo.
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Simulated demo: shipments, OTPs, payments, and GPS tracking are mocked.
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
};
