import React from 'react';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import { History, Home, Receipt, Smartphone, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { usePayzoStore } from '@/store/usePayzoStore';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = usePayzoStore();
  const profilePath = user ? '/profile' : '/login';
  const current =
    location.pathname === '/login' || location.pathname === '/register' ? profilePath : location.pathname;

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
        borderTop: '1px solid #E2E8F0',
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
            color: '#64748B',
            '&.Mui-selected': { color: '#0D6EFD', fontWeight: 700 },
          },
        }}
      >
        <BottomNavigationAction label="Home" value="/" icon={<Home size={20} />} />
        <BottomNavigationAction label="Recharge" value="/recharge" icon={<Smartphone size={20} />} />
        <BottomNavigationAction label="Bills" value="/bills" icon={<Receipt size={20} />} />
        <BottomNavigationAction label="History" value="/transactions" icon={<History size={20} />} />
        <BottomNavigationAction label={user ? 'Profile' : 'Login'} value={profilePath} icon={<User size={20} />} />
      </BottomNavigation>
    </Paper>
  );
};
