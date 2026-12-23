import React from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { AppBar, Avatar, Box, Button, Chip, Container, Stack, Toolbar } from '@mui/material';
import { Logout as LogoutIcon } from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';
import { isNativeApp } from '@/utils/platform';

export const Navbar: React.FC = () => {
  const { user, clearAuth } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();
  const native = isNativeApp();

  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
  const hideOnNativeBook = native && (location.pathname === '/' || location.pathname === '/book');

  if (hideOnNativeBook) {
    return null;
  }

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
        borderBottom: '1px solid #EAECEF',
        color: '#0F172A',
        pt: 'env(safe-area-inset-top, 0px)',
      }}
    >
      <Container maxWidth="lg">
        <Toolbar disableGutters sx={{ minHeight: { xs: 54, md: 62 }, justifyContent: 'space-between' }}>
          <Box
            component={RouterLink}
            to={native ? '/book' : '/'}
            sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, textDecoration: 'none' }}
          >
            <Box
              component="img"
              src="/vaygo-logo.png"
              alt="VayGo"
              sx={{ height: { xs: 32, sm: 38, md: 42 }, width: 'auto', maxWidth: { xs: 145, sm: 180, md: 205 }, objectFit: 'contain', display: 'block' }}
            />
          </Box>

          {!native && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: 'none', md: 'flex' } }}>
              <Button component={RouterLink} to="/book" color="inherit" sx={{ fontWeight: 700 }}>Book Truck</Button>
              <Button component={RouterLink} to="/book?service=packers" color="inherit" sx={{ fontWeight: 700 }}>Packers &amp; Movers</Button>
              {user && <Button component={RouterLink} to="/orders" color="inherit" sx={{ fontWeight: 700 }}>My Orders</Button>}
            </Stack>
          )}

          <Stack direction="row" spacing={1} alignItems="center">
            {user ? (
              <>
                <Chip
                  avatar={<Avatar sx={{ bgcolor: '#0F172A', color: '#FFFFFF', fontSize: '0.72rem' }}>{(user.name || 'U').charAt(0).toUpperCase()}</Avatar>}
                  label={(user.name || 'Account').split(' ')[0]}
                  component={RouterLink}
                  to="/profile"
                  clickable
                  sx={{ fontWeight: 700, bgcolor: '#F4F6F9', border: '1px solid #E2E8F0' }}
                />
                <Button size="small" color="inherit" onClick={handleLogout} sx={{ minWidth: 36, display: { xs: 'none', sm: 'inline-flex' } }} startIcon={<LogoutIcon fontSize="small" />}>
                  Exit
                </Button>
              </>
            ) : (
              !isAuthPage && (
                <Stack direction="row" spacing={0.75}>
                  <Button component={RouterLink} to="/login" variant="text" color="inherit" sx={{ fontWeight: 700, px: { xs: 1.25, sm: 2 } }}>
                    Login
                  </Button>
                  {!native && (
                    <Button component={RouterLink} to="/register" variant="contained" color="secondary" size="small" sx={{ fontWeight: 700, borderRadius: '10px' }}>
                      Sign Up
                    </Button>
                  )}
                </Stack>
              )
            )}
          </Stack>
        </Toolbar>
      </Container>
    </AppBar>
  );
};
