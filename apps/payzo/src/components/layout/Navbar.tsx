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
import { usePayzoStore } from '@/store/usePayzoStore';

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
  const { user, logout } = usePayzoStore();

  const handleLogout = () => {
    logout();
    setDrawerOpen(false);
    navigate('/login');
  };

  return (
    <>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: '#0B1B53',
          color: '#FFFFFF',
          borderBottom: '2px solid #0D6EFD',
        }}
      >
        <Container maxWidth={false} sx={{ px: { xs: 1.5, sm: 3, md: 4 } }}>
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 66 }}>
            <Stack direction="row" alignItems="center" spacing={1.2} component={RouterLink} to="/">
              <Box
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #0D6EFD 0%, #38BDF8 100%)',
                  color: '#FFFFFF',
                  display: 'grid',
                  placeItems: 'center',
                  boxShadow: '0 4px 12px rgba(13, 110, 253, 0.4)',
                }}
              >
                <Wallet size={20} />
              </Box>
              <Box>
                <Typography variant="h6" sx={{ lineHeight: 1.05, fontWeight: 800, color: '#FFFFFF' }}>
                  Pay<span style={{ color: '#FF8C00' }}>z</span>o
                </Typography>
                <Typography variant="caption" sx={{ color: '#93C5FD', display: 'block', lineHeight: 1 }}>
                  Recharge • Bills • Wallet
                </Typography>
              </Box>
            </Stack>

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
                      color: active ? '#FFFFFF' : '#CBD5E1',
                      bgcolor: active ? 'rgba(13, 110, 253, 0.35)' : 'transparent',
                      borderRadius: 1.5,
                      fontWeight: active ? 700 : 500,
                      '&:hover': { bgcolor: 'rgba(255,255,255,0.1)', color: '#FFFFFF' },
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
                    label={`₹${user.walletBalance}`}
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
                    sx={{ bgcolor: 'rgba(255,255,255,0.12)', color: '#FFFFFF', px: 1.5, borderRadius: 1.5 }}
                    startIcon={
                      <Avatar sx={{ width: 24, height: 24, bgcolor: '#0D6EFD', color: '#FFFFFF', fontSize: 12 }}>
                        {user.name.charAt(0).toUpperCase()}
                      </Avatar>
                    }
                  >
                    {user.name.split(' ')[0]}
                  </Button>
                  <IconButton aria-label="Sign out" onClick={handleLogout} size="small" sx={{ color: '#CBD5E1' }}>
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
                    sx={{ color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.4)' }}
                  >
                    Login
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/register"
                    variant="contained"
                    size="small"
                    startIcon={<UserPlus size={15} />}
                    sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' } }}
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
                  label={`₹${user.walletBalance}`}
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
                sx={{ color: '#FFFFFF' }}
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
            <Typography variant="h6" fontWeight={800}>
              Pay<span style={{ color: '#FF8C00' }}>z</span>o
            </Typography>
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
