import React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import {
  Home as HomeIcon,
  LocalShipping as BookIcon,
  Person as ProfileIcon,
  ReceiptLong as OrdersIcon,
} from '@mui/icons-material';
import { isNativeApp } from '@/utils/platform';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const native = isNativeApp();

  if (location.pathname === '/login' || location.pathname === '/register') return null;

  const current = location.pathname.startsWith('/orders')
    ? '/orders'
    : location.pathname.startsWith('/profile')
      ? '/profile'
      : native && location.pathname === '/'
        ? '/'
        : location.pathname.startsWith('/book')
          ? '/book'
          : '/';

  return (
    <Paper
      elevation={0}
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1100,
        display: { xs: 'block', md: 'none' },
        borderTop: '1px solid #EAECEF',
        bgcolor: 'rgba(255,255,255,0.96)',
        backdropFilter: 'blur(12px)',
        pb: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <BottomNavigation
        showLabels
        value={current}
        onChange={(_e, val) => navigate(val)}
        sx={{
          height: 60,
          bgcolor: 'transparent',
          '& .MuiBottomNavigationAction-root': { minWidth: 64, color: '#64748B' },
          '& .Mui-selected': { color: '#DC2626' },
          '& .MuiBottomNavigationAction-label': { fontWeight: 700, fontSize: '0.68rem', mt: 0.25 },
        }}
      >
        {!native && <BottomNavigationAction label="Home" value="/" icon={<HomeIcon />} />}
        <BottomNavigationAction label="Book" value={native ? '/' : '/book'} icon={<BookIcon />} />
        <BottomNavigationAction label="Bookings" value="/orders" icon={<OrdersIcon />} />
        <BottomNavigationAction label="Account" value="/profile" icon={<ProfileIcon />} />
      </BottomNavigation>
    </Paper>
  );
};
