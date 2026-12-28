import React from 'react';
import { Box, Chip, Container, Divider, Stack, Typography } from '@mui/material';
import { Lock, ShieldCheck, Wallet } from 'lucide-react';
import { Link as RouterLink } from 'react-router';

export const Footer: React.FC = () => {
  return (
    <Box
      component="footer"
      sx={{
        bgcolor: '#FFFFFF',
        color: '#0B1B53',
        borderTop: '1px solid #E2E8F0',
        mt: 6,
      }}
    >
      <Container maxWidth={false} sx={{ py: { xs: 4, md: 5 }, px: { xs: 1.5, sm: 3, md: 4 } }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: '1.5fr 1fr 1fr 1fr' },
            gap: { xs: 3, md: 4 },
          }}
        >
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" mb={1.25}>
              <Box
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: 2,
                  background: 'linear-gradient(135deg, #0D6EFD 0%, #0B1B53 100%)',
                  color: '#FFFFFF',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <Wallet size={17} />
              </Box>
              <Typography variant="h6" fontWeight={800}>
                Pay<span style={{ color: '#FF8C00' }}>z</span>o
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" maxWidth={300} mb={1.5}>
              Recharge • Bill Payments • More. Fast utility &amp; telecom payments showcase.
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip
                size="small"
                icon={<ShieldCheck size={13} />}
                label="BBPS Flow Demo"
                sx={{ bgcolor: '#EFF6FF', color: '#0D6EFD', '& .MuiChip-icon': { color: '#0D6EFD' } }}
              />
              <Chip
                size="small"
                icon={<Lock size={13} />}
                label="Simulated Pay"
                sx={{ bgcolor: '#FFF7ED', color: '#C2410C', '& .MuiChip-icon': { color: '#FF8C00' } }}
              />
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#0D6EFD" mb={1.5}>
              Recharges
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#475569' }}>
              <RouterLink to="/recharge">Mobile Prepaid</RouterLink>
              <RouterLink to="/recharge">Mobile Postpaid</RouterLink>
              <RouterLink to="/recharge?mode=dth">DTH Recharge</RouterLink>
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#0D6EFD" mb={1.5}>
              Utility Bills
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#475569' }}>
              <RouterLink to="/bills?cat=electricity">Electricity &amp; Water</RouterLink>
              <RouterLink to="/bills?cat=broadband">Broadband &amp; Gas</RouterLink>
              <RouterLink to="/bills?cat=fastag">FASTag &amp; Credit Card</RouterLink>
            </Stack>
          </Box>

          <Box>
            <Typography variant="subtitle2" fontWeight={800} color="#0D6EFD" mb={1.5}>
              Account &amp; Help
            </Typography>
            <Stack spacing={1} sx={{ fontSize: '0.875rem', color: '#475569' }}>
              <RouterLink to="/transactions">Passbook &amp; Receipts</RouterLink>
              <RouterLink to="/profile">Saved Billers</RouterLink>
              <RouterLink to="/support">Support &amp; FAQs</RouterLink>
              <RouterLink to="/login">Login / Register</RouterLink>
            </Stack>
          </Box>
        </Box>
      </Container>

      <Divider sx={{ borderColor: '#E2E8F0' }} />
      <Box sx={{ bgcolor: '#F8FAFF', pt: 2, pb: { xs: 10, md: 2 } }}>
        <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
            <Typography variant="caption" color="#0B1B53" fontWeight={600}>
              © {new Date().getFullYear()} Payzo · Recharge &amp; Bill Payments Demo.
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Simulated demo: no real telecom recharges, OTPs, or payments are executed.
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
};
