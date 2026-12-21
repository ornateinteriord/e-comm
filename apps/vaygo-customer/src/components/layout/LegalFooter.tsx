import React from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Container, Divider, Link, Stack, Typography } from '@mui/material';

const LINKS = [
  { label: 'Privacy Policy', to: '/privacy-policy' },
  { label: 'Terms & Conditions', to: '/terms' },
  { label: 'Refund & Cancellation Policy', to: '/refund-policy' },
  { label: 'Cookies Policy', to: '/cookies-policy' },
  { label: 'Safety & Shipping Guidelines', to: '/safety-policy' },
];

export const LegalFooter: React.FC = () => (
  <Box component="footer" sx={{ bgcolor: '#111827', color: '#D1D5DB', mt: 6, pt: 4, pb: { xs: 11, md: 4 } }}>
    <Container maxWidth="lg">
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
      >
        <Box>
          <Typography fontWeight={800} sx={{ color: '#FFFFFF', fontSize: '1rem' }}>
            VayGo Logistics
          </Typography>
          <Typography variant="caption" sx={{ color: '#9CA3AF' }}>
            Operated by E-Shopy Store Private Limited · Support: eshopy650@gmail.com
          </Typography>
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={2}>
          {LINKS.map((item) => (
            <Link
              key={item.to}
              component={RouterLink}
              to={item.to}
              sx={{
                color: '#E5E7EB',
                fontSize: '0.8rem',
                fontWeight: 600,
                textDecoration: 'none',
                '&:hover': { color: '#FCA5A5', textDecoration: 'underline' },
              }}
            >
              {item.label}
            </Link>
          ))}
        </Stack>
      </Stack>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)', my: 2.5 }} />
      <Typography variant="caption" sx={{ color: '#6B7280' }}>
        © {new Date().getFullYear()} VayGo Logistics (www.vaygo.biz). All rights reserved.
      </Typography>
    </Container>
  </Box>
);
