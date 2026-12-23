import React from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Avatar, Box, Button, Card, Chip, Container, Stack, Typography } from '@mui/material';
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
    <Box sx={{ bgcolor: '#F8FAFC', minHeight: 'calc(100vh - 64px)', py: { xs: 2.5, md: 4 }, pb: { xs: 10, md: 6 } }}>
      <Container maxWidth="sm">
        <Stack spacing={2.5}>
          <Card sx={{ overflow: 'hidden' }}>
            {/* Studio Identity Header */}
            <Box
              sx={{
                bgcolor: '#0F172A',
                color: '#FFFFFF',
                p: 3,
                display: 'flex',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Avatar
                sx={{
                  width: 58,
                  height: 58,
                  bgcolor: '#DC2626',
                  color: '#FFFFFF',
                  fontSize: '1.35rem',
                  fontWeight: 900,
                }}
              >
                {(name || 'U').charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="h6" fontWeight={900} color="#FFFFFF" noWrap>
                  {name}
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  <Chip
                    size="small"
                    className="tnum"
                    label={role === 'partner' ? `VAYGO PARTNER · ${partner?.partnerId}` : `VAYGO ID · ${sponsorSelfCode}`}
                    sx={{ bgcolor: 'rgba(220,38,38,0.2)', color: '#FCA5A5', fontWeight: 800, height: 22 }}
                  />
                  {role === 'customer' && user?.authSource === 'eshopy' && (
                    <Chip
                      size="small"
                      label="E-Shopy Linked"
                      sx={{ bgcolor: 'rgba(16,185,129,0.2)', color: '#6EE7B7', fontWeight: 800, height: 22 }}
                    />
                  )}
                </Stack>
              </Box>
            </Box>

            {/* Structured Account Telemetry Grid */}
            <Box sx={{ p: 2.5 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 1.25,
                }}
              >
                <Box sx={{ p: 1.4, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                    MOBILE NUMBER
                  </Typography>
                  <Typography variant="body2" fontWeight={800} className="tnum">
                    {phone || '—'}
                  </Typography>
                </Box>
                <Box sx={{ p: 1.4, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                    EMAIL
                  </Typography>
                  <Typography variant="body2" fontWeight={800} noWrap>
                    {email || '—'}
                  </Typography>
                </Box>
                {role === 'customer' && user?.referralName && (
                  <Box
                    sx={{
                      p: 1.4,
                      borderRadius: 2,
                      bgcolor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      gridColumn: { sm: 'span 2' },
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                      LINKED SPONSOR
                    </Typography>
                    <Typography variant="body2" fontWeight={800}>
                      {user.referralName} · {user.referralCode}
                    </Typography>
                  </Box>
                )}
              </Box>

              <Button
                fullWidth
                variant="outlined"
                color="error"
                startIcon={<LogoutIcon />}
                onClick={() => {
                  clearAuth();
                  navigate('/login');
                }}
                sx={{ mt: 2.25, fontWeight: 800 }}
              >
                Sign Out
              </Button>
            </Box>
          </Card>

          <ReferralCard
            sponsorCode={sponsorSelfCode}
            displayName={name || 'VayGo Member'}
            isPartner={role === 'partner'}
          />
        </Stack>
      </Container>
    </Box>
  );
};
