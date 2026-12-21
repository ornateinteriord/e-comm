import React from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import {
  History as RidesIcon,
  Home as HomeIcon,
  LocalTaxi as BookIcon,
  Person as ProfileIcon,
} from '@mui/icons-material';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === '/login' || location.pathname === '/register') return null;

  const current = location.pathname.startsWith('/book')
    ? '/book'
    : location.pathname.startsWith('/rides')
      ? '/rides'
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
          '& .Mui-selected': { color: '#FF8509' },
          '& .MuiBottomNavigationAction-label': { fontWeight: 700, fontSize: '0.68rem' },
        }}
      >
        <BottomNavigationAction label="Home" value="/" icon={<HomeIcon />} />
        <BottomNavigationAction label="Ride" value="/book" icon={<BookIcon />} />
        <BottomNavigationAction label="History" value="/rides" icon={<RidesIcon />} />
        <BottomNavigationAction label="Account" value="/profile" icon={<ProfileIcon />} />
      </BottomNavigation>
    </Paper>
  );
};
