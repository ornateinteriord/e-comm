import React, { useState } from 'react';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Container,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import {
  HelpCircle,
  History,
  Home,
  LogIn,
  LogOut,
  Menu,
  Receipt,
  Smartphone,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { useMeQuery } from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/', icon: <Home size={16} /> },
  { label: 'Recharge', path: '/recharge', icon: <Smartphone size={16} /> },
  { label: 'Pay Bills', path: '/bills', icon: <Receipt size={16} /> },
  { label: 'Passbook', path: '/transactions', icon: <History size={16} /> },
  { label: 'Support', path: '/support', icon: <HelpCircle size={16} /> },
];

export const Navbar: React.FC = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, clearAuth } = useAuthStore();
  useMeQuery();

  const handleLogout = () => {
    clearAuth();
    setDrawerOpen(false);
    navigate('/login');
  };

  return (
    <>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: '#FFFFFF',
          color: '#0B1B53',
          borderBottom: '2px solid #0D6EFD',
        }}
      >
        <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 66 }}>
            <Box
              component={RouterLink}
              to="/"
              sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, textDecoration: 'none' }}
            >
              <Box
                component="img"
                src="/payzo-logo.png"
                alt="Payzo — Recharge • Bill Payments • More"
                sx={{
                  height: { xs: 36, sm: 42, md: 46 },
                  width: 'auto',
                  maxWidth: { xs: 155, sm: 195, md: 220 },
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </Box>

            <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'none', md: 'flex' } }} alignItems="center">
              {NAV_ITEMS.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Button
                    key={item.path}
                    component={RouterLink}
                    to={item.path}
                    startIcon={item.icon}
                    sx={{
                      px: 1.5,
                      color: active ? '#0D6EFD' : '#334155',
                      bgcolor: active ? '#EFF6FF' : 'transparent',
                      borderRadius: 1.5,
                      fontWeight: active ? 700 : 600,
                      '&:hover': { bgcolor: '#F1F5F9', color: '#0B1B53' },
                    }}
                  >
                    {item.label}
                  </Button>
                );
              })}

              {user ? (
                <Stack direction="row" alignItems="center" spacing={1} ml={1.5}>
                  <Chip
                    size="small"
                    icon={<Wallet size={13} />}
                    label={`₹${user.walletBalance.toLocaleString('en-IN')}`}
                    component={RouterLink}
                    to="/profile"
                    clickable
                    sx={{
                      bgcolor: '#FF8C00',
                      color: '#FFFFFF',
                      fontWeight: 800,
                      '& .MuiChip-icon': { color: '#FFFFFF' },
                    }}
                  />
                  <Button
                    component={RouterLink}
                    to="/profile"
                    sx={{
                      bgcolor: '#F1F5F9',
                      color: '#0B1B53',
                      px: 1.5,
                      borderRadius: 1.5,
                      '&:hover': { bgcolor: '#E2E8F0' },
                    }}
                    startIcon={
                      <Avatar sx={{ width: 24, height: 24, bgcolor: '#0D6EFD', color: '#FFFFFF', fontSize: 12 }}>
                        {user.name.charAt(0).toUpperCase()}
                      </Avatar>
                    }
                  >
                    {user.name.split(' ')[0]}
                  </Button>
                  <IconButton
                    aria-label="Sign out"
                    onClick={handleLogout}
                    size="small"
                    sx={{ color: '#475569', '&:hover': { color: '#0B1B53', bgcolor: '#F1F5F9' } }}
                  >
                    <LogOut size={18} />
                  </IconButton>
                </Stack>
              ) : (
                <Stack direction="row" spacing={1} ml={1}>
                  <Button
                    component={RouterLink}
                    to="/login"
                    variant="outlined"
                    size="small"
                    startIcon={<LogIn size={15} />}
                    sx={{
                      color: '#0B1B53',
                      borderColor: '#CBD5E1',
                      '&:hover': { borderColor: '#0B1B53', bgcolor: '#F8FAFC' },
                    }}
                  >
                    Login
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/register"
                    variant="contained"
                    size="small"
                    startIcon={<UserPlus size={15} />}
                    sx={{ bgcolor: '#FF8C00', color: '#FFFFFF', '&:hover': { bgcolor: '#E67E00' } }}
                  >
                    Register
                  </Button>
                </Stack>
              )}
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center" sx={{ display: { xs: 'flex', md: 'none' } }}>
              {user && (
                <Chip
                  size="small"
                  icon={<Wallet size={13} />}
                  label={`₹${user.walletBalance.toLocaleString('en-IN')}`}
                  component={RouterLink}
                  to="/profile"
                  clickable
                  sx={{
                    bgcolor: '#FF8C00',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    '& .MuiChip-icon': { color: '#FFFFFF' },
                  }}
                />
              )}
              <IconButton
                aria-label="Open menu"
                onClick={() => setDrawerOpen(true)}
                sx={{ color: '#0B1B53' }}
              >
                <Menu size={22} />
              </IconButton>
            </Stack>
          </Toolbar>
        </Container>
      </AppBar>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 280, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Box
              component="img"
              src="/payzo-logo.png"
              alt="Payzo"
              sx={{ height: 36, width: 'auto', maxWidth: 165, objectFit: 'contain', display: 'block' }}
            />
            <IconButton onClick={() => setDrawerOpen(false)} aria-label="Close menu">
              <X size={20} />
            </IconButton>
          </Stack>
          <List>
            {NAV_ITEMS.map((item) => (
              <ListItemButton
                key={item.path}
                component={RouterLink}
                to={item.path}
                selected={location.pathname === item.path}
                onClick={() => setDrawerOpen(false)}
                sx={{ borderRadius: 2, mb: 0.5 }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            ))}
            {user ? (
              <ListItemButton onClick={handleLogout} sx={{ borderRadius: 2, mt: 1, color: '#DC2626' }}>
                <ListItemIcon sx={{ minWidth: 36, color: '#DC2626' }}><LogOut size={18} /></ListItemIcon>
                <ListItemText primary="Sign Out" />
              </ListItemButton>
            ) : (
              <>
                <ListItemButton component={RouterLink} to="/login" onClick={() => setDrawerOpen(false)} sx={{ borderRadius: 2, mt: 1 }}>
                  <ListItemIcon sx={{ minWidth: 36 }}><LogIn size={18} /></ListItemIcon>
                  <ListItemText primary="Login" />
                </ListItemButton>
                <ListItemButton component={RouterLink} to="/register" onClick={() => setDrawerOpen(false)} sx={{ borderRadius: 2 }}>
                  <ListItemIcon sx={{ minWidth: 36 }}><UserPlus size={18} /></ListItemIcon>
                  <ListItemText primary="Register" />
                </ListItemButton>
              </>
            )}
          </List>
        </Box>
      </Drawer>
    </>
  );
};
