import React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import {
  Dashboard as DutyIcon,
  Home as HomeIcon,
  LocalShipping as BookIcon,
  Person as ProfileIcon,
  ReceiptLong as OrdersIcon,
} from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';

export const MobileBottomNav: React.FC = () => {
  const { role } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === '/login' || location.pathname === '/register') return null;

  const isPartner = role === 'partner';
  const current = location.pathname.startsWith('/book')
    ? '/book'
    : location.pathname.startsWith('/orders')
      ? '/orders'
      : location.pathname.startsWith('/partner')
        ? '/partner'
        : location.pathname.startsWith('/profile')
          ? '/profile'
          : '/';

  return (
    <Paper
      elevation={8}
      sx={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 1100,
        display: { xs: 'block', md: 'none' },
        borderTop: '1px solid #E5E7EB',
        pb: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <BottomNavigation
        showLabels
        value={current}
        onChange={(_e, val) => navigate(val)}
        sx={{
          height: 62,
          '& .Mui-selected': { color: '#DC2626' },
          '& .MuiBottomNavigationAction-label': { fontWeight: 700, fontSize: '0.68rem' },
        }}
      >
        {isPartner ? (
          [
            <BottomNavigationAction key="partner" label="Duty Deck" value="/partner" icon={<DutyIcon />} />,
            <BottomNavigationAction key="profile" label="Profile" value="/profile" icon={<ProfileIcon />} />,
          ]
        ) : (
          [
            <BottomNavigationAction key="home" label="Home" value="/" icon={<HomeIcon />} />,
            <BottomNavigationAction key="book" label="Book" value="/book" icon={<BookIcon />} />,
            <BottomNavigationAction key="orders" label="Orders" value="/orders" icon={<OrdersIcon />} />,
            <BottomNavigationAction key="profile" label="Account" value="/profile" icon={<ProfileIcon />} />,
          ]
        )}
      </BottomNavigation>
    </Paper>
  );
};
