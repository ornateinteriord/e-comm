import React from 'react';
import { Box, Chip, Container, Divider, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';

export const Footer: React.FC = () => {
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: '#0B0D0E',
        color: '#E5E7EB',
        pt: 5,
        pb: { xs: 10, md: 3 },
        mt: 6,
        borderTop: '3px solid #FF8509',
      }}
    >
      <Container maxWidth="xl">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr 1fr' },
            gap: 4,
          }}
        >
          <Box>
            <Box
              sx={{
                display: 'inline-flex',
                bgcolor: '#FFFFFF',
                px: 1.5,
                py: 0.65,
                borderRadius: 2,
                mb: 1.5,
              }}
            >
              <Box
                component="img"
                src="/odootaxi-logo.png"
                alt="ODOO TAXI"
                sx={{ height: { xs: 28, sm: 34 }, width: 'auto', maxWidth: 185, objectFit: 'contain', display: 'block' }}
              />
            </Box>
            <Typography variant="body2" sx={{ color: '#9CA3AF', maxWidth: 360 }}>
              Urban mobility &amp; on-demand cab booking showcase. City rides, hourly rentals, and outstation trips.
            </Typography>
            <Chip
              size="small"
              label="24/7 Simulated Dispatch"
              sx={{ mt: 1.5, bgcolor: 'rgba(255, 133, 9, 0.16)', color: '#FF8509', fontWeight: 700 }}
            />
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} sx={{ color: '#FFFFFF', mb: 1.5 }}>
              Ride Services
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#D1D5DB' }}>
              <RouterLink to="/">Home</RouterLink>
              <RouterLink to="/book">Book a Ride</RouterLink>
              <RouterLink to="/rides">My Rides</RouterLink>
              <RouterLink to="/support">Help &amp; Support</RouterLink>
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} sx={{ color: '#FFFFFF', mb: 1.5 }}>
              Company &amp; Account
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#D1D5DB' }}>
              <RouterLink to="/about">About Us</RouterLink>
              <RouterLink to="/contact">Contact Us</RouterLink>
              <RouterLink to="/login">Login (Rider / Partner)</RouterLink>
              <RouterLink to="/register">Register</RouterLink>
            </Stack>
          </Box>
        </Box>

        <Divider sx={{ borderColor: '#24292F', my: 3 }} />
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
          <Typography variant="caption" sx={{ color: '#6B7280' }}>
            © {new Date().getFullYear()} ODOO TAXI Demo. Built with React, TypeScript, Material UI &amp; SCSS.
          </Typography>
          <Typography variant="caption" sx={{ color: '#9CA3AF' }}>
            All rides, OTPs, payments &amp; GPS tracking are simulated.
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
};
