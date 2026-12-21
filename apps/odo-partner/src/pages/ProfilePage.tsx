import React from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Avatar, Box, Button, Card, Chip, Container, Divider, Stack, Typography } from '@mui/material';
import { Logout as LogoutIcon } from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';
import { ReferralCard } from '@/components/referral/ReferralCard';

export const ProfilePage: React.FC = () => {
  const { role, user, partner, clearAuth } = useAuthStore();
  const navigate = useNavigate();

  if (!role) return <Navigate to="/login" replace />;

  const name = role === 'partner' ? partner?.name : user?.name;
  const email = role === 'partner' ? partner?.email : user?.email;
  const phone = role === 'partner' ? partner?.mobileNumber : user?.phone || user?.mobileNumber;
  const sponsorSelfCode =
    role === 'partner'
      ? partner?.partnerId || ''
      : user?.referralSelfCode || user?.linkedEshopyCustomerId || user?.customerId || phone || '';

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: 4, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="sm">
        <Stack spacing={2.5}>
          <Card sx={{ p: 3 }}>
            <Stack spacing={2} alignItems="center" textAlign="center">
              <Avatar sx={{ width: 64, height: 64, bgcolor: '#0B0D0E', color: '#FF8509', fontSize: '1.5rem', fontWeight: 800 }}>
                {(name || 'U').charAt(0).toUpperCase()}
              </Avatar>
              <Box>
                <Typography variant="h6" fontWeight={800}>{name}</Typography>
                <Stack direction="row" spacing={0.75} justifyContent="center" flexWrap="wrap" sx={{ mt: 0.75 }}>
                  <Chip
                    size="small"
                    label={role === 'partner' ? `ODOO DRIVER · ${partner?.partnerId}` : `ODOO USER · ${sponsorSelfCode}`}
                    sx={{ bgcolor: '#FFF7ED', color: '#EA580C', fontWeight: 800 }}
                  />
                  {role === 'customer' && user?.authSource === 'eshopy' && (
                    <Chip size="small" label="E-Shopy Linked" sx={{ bgcolor: '#ECFDF5', color: '#047857', fontWeight: 800 }} />
                  )}
                </Stack>
              </Box>
            </Stack>

            <Divider sx={{ my: 2.5 }} />

            <Stack spacing={1.25}>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">Mobile</Typography>
                <Typography variant="body2" fontWeight={700}>{phone || '—'}</Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">Email</Typography>
                <Typography variant="body2" fontWeight={700}>{email || '—'}</Typography>
              </Stack>
              {role === 'customer' && user?.referralName && (
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">Sponsor</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {user.referralName} ({user.referralCode})
                  </Typography>
                </Stack>
              )}
              {role === 'partner' && (
                <>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">Vehicle</Typography>
                    <Typography variant="body2" fontWeight={700}>{partner?.vehicleType} · {partner?.vehicleNumber}</Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" color="text.secondary">KYC Status</Typography>
                    <Typography variant="body2" fontWeight={700} sx={{ textTransform: 'capitalize' }}>{partner?.kycStatus}</Typography>
                  </Stack>
                </>
              )}
            </Stack>

            <Button
              fullWidth
              variant="outlined"
              color="error"
              startIcon={<LogoutIcon />}
              onClick={() => {
                clearAuth();
                navigate('/login');
              }}
              sx={{ mt: 3, fontWeight: 800 }}
            >
              Sign Out
            </Button>
          </Card>

          <ReferralCard
            sponsorCode={sponsorSelfCode}
            displayName={name || 'ODOO Taxi Member'}
            isPartner={role === 'partner'}
          />
        </Stack>
      </Container>
    </Box>
  );
};
