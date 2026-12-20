import React from 'react';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import { Home, Package, Truck, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { useAuthStore } from '@/store/useAuthStore';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const profilePath = user ? '/profile' : '/login';
  const current =
    location.pathname === '/login' || location.pathname === '/register'
      ? profilePath
      : location.pathname;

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
        borderTop: '1px solid #FEE2E2',
      }}
    >
      <BottomNavigation
        showLabels
        value={current}
        onChange={(_, val) => navigate(val as string)}
        sx={{
          height: 60,
          '& .MuiBottomNavigationAction-root': {
            minWidth: 0,
            color: '#6B7280',
            '&.Mui-selected': { color: '#DC2626', fontWeight: 700 },
          },
        }}
      >
        <BottomNavigationAction label="Home" value="/" icon={<Home size={20} />} />
        <BottomNavigationAction label="Book" value="/book" icon={<Truck size={20} />} />
        <BottomNavigationAction label="Packers" value="/packers-movers" icon={<Package size={20} />} />
        <BottomNavigationAction label="Orders" value="/orders" icon={<Package size={20} />} />
        <BottomNavigationAction
          label={user ? 'Profile' : 'Login'}
          value={profilePath}
          icon={<User size={20} />}
        />
      </BottomNavigation>
    </Paper>
  );
};
