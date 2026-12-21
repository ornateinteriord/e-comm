import React from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { AppBar, Avatar, Box, Button, Chip, Container, Stack, Toolbar } from '@mui/material';
import { Logout as LogoutIcon } from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';

export const Navbar: React.FC = () => {
  const { partner, clearAuth } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  const handleLogout = () => {
    clearAuth();
    navigate('/login');
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: '#FFFFFF',
        borderBottom: '1px solid #E5E7EB',
        color: '#0B0D0E',
        pt: 'env(safe-area-inset-top, 0px)',
      }}
    >
      <Container maxWidth="lg">
        <Toolbar disableGutters sx={{ minHeight: { xs: 56, md: 64 }, justifyContent: 'space-between' }}>
          <Box
            component={RouterLink}
            to="/"
            sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, textDecoration: 'none' }}
          >
            <Box
              component="img"
              src="/odootaxi-partner-logo.png"
              alt="ODOO Taxi Partner"
              sx={{ height: { xs: 34, sm: 40, md: 46 }, width: 'auto', maxWidth: { xs: 175, sm: 210, md: 240 }, objectFit: 'contain', display: 'block' }}
            />
          </Box>

          <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: 'none', md: 'flex' } }}>
            {partner && (
              <>
                <Button component={RouterLink} to="/" color="inherit" sx={{ fontWeight: 700 }}>Driver Deck</Button>
                <Button component={RouterLink} to="/profile" color="inherit" sx={{ fontWeight: 700 }}>Profile &amp; Refer</Button>
              </>
            )}
          </Stack>

          <Stack direction="row" spacing={1} alignItems="center">
            {partner ? (
              <>
                <Chip
                  avatar={<Avatar sx={{ bgcolor: '#FF8509', color: '#FFFFFF', fontSize: '0.72rem' }}>{(partner.name || 'D').charAt(0).toUpperCase()}</Avatar>}
                  label={partner.partnerId || 'Driver'}
                  component={RouterLink}
                  to="/profile"
                  clickable
                  sx={{ fontWeight: 700, bgcolor: '#F3F4F6', border: '1px solid #E5E7EB' }}
                />
                <Button size="small" color="inherit" onClick={handleLogout} sx={{ minWidth: 36, display: { xs: 'none', sm: 'inline-flex' } }} startIcon={<LogoutIcon fontSize="small" />}>
                  Exit
                </Button>
              </>
            ) : (
              !isAuthPage && (
                <Stack direction="row" spacing={1}>
                  <Button component={RouterLink} to="/login" variant="text" color="inherit" sx={{ fontWeight: 700, px: { xs: 1.25, sm: 2 } }}>
                    Login
                  </Button>
                  <Button component={RouterLink} to="/register" variant="contained" color="secondary" size="small" sx={{ fontWeight: 700, borderRadius: '10px' }}>
                    Join
                  </Button>
                </Stack>
              )
            )}
          </Stack>
        </Toolbar>
      </Container>
    </AppBar>
  );
};
