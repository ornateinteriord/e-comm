import React, { useState } from 'react';
import {
  AppBar,
  Avatar,
  Box,
  Button,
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
import { Car, HelpCircle, History, Home, Info, LogIn, LogOut, Mail, Menu, UserPlus, X } from 'lucide-react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { useAuthStore } from '@/store/useAuthStore';

const NAV_ITEMS = [
  { label: 'Home', path: '/', icon: <Home size={17} /> },
  { label: 'Book Ride', path: '/book', icon: <Car size={17} /> },
  { label: 'About Us', path: '/about', icon: <Info size={17} /> },
  { label: 'Contact', path: '/contact', icon: <Mail size={17} /> },
  { label: 'My Rides', path: '/rides', icon: <History size={17} /> },
  { label: 'Support', path: '/support', icon: <HelpCircle size={17} /> },
];

export const Navbar: React.FC = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();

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
          bgcolor: '#FFFFFF',
          color: '#0B0D0E',
          borderBottom: '1px solid #E5E7EB',
        }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 64 }}>
            <Box
              component={RouterLink}
              to="/"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                flexShrink: 0,
              }}
            >
              <Box
                component="img"
                src="/odootaxi-logo.png"
                alt="ODOO TAXI"
                sx={{
                  height: { xs: 34, sm: 40, md: 46 },
                  width: 'auto',
                  maxWidth: { xs: 160, sm: 200, md: 230 },
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </Box>

            <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'none', lg: 'flex' } }} alignItems="center">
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
                      color: active ? '#0B0D0E' : '#4B5563',
                      bgcolor: active ? '#FFF4E6' : 'transparent',
                      fontWeight: active ? 700 : 500,
                      '&:hover': { bgcolor: active ? '#FFE8CC' : '#F3F4F6' },
                    }}
                  >
                    {item.label}
                  </Button>
                );
              })}

              {user ? (
                <Stack direction="row" alignItems="center" spacing={1} ml={1}>
                  <Button
                    component={RouterLink}
                    to="/profile"
                    sx={{
                      bgcolor: '#F3F4F6',
                      color: '#0B0D0E',
                      px: 1.5,
                      borderRadius: 99,
                    }}
                    startIcon={
                      <Avatar sx={{ width: 24, height: 24, bgcolor: '#0B0D0E', color: '#FF8509', fontSize: 12 }}>
                        {user.name.charAt(0).toUpperCase()}
                      </Avatar>
                    }
                  >
                    {user.name.split(' ')[0]}
                  </Button>
                  <IconButton aria-label="Sign out" onClick={handleLogout} size="small">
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
                  >
                    Login
                  </Button>
                  <Button
                    component={RouterLink}
                    to="/register"
                    variant="contained"
                    color="secondary"
                    size="small"
                    startIcon={<UserPlus size={15} />}
                  >
                    Register
                  </Button>
                </Stack>
              )}
            </Stack>

            <IconButton
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              sx={{ display: { xs: 'inline-flex', lg: 'none' }, color: '#0B0D0E' }}
            >
              <Menu size={22} />
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 280, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Box
              component="img"
              src="/odootaxi-logo.png"
              alt="ODOO TAXI"
              sx={{ height: 34, width: 'auto', maxWidth: 170, objectFit: 'contain', display: 'block' }}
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
                <ListItemIcon sx={{ minWidth: 36, color: '#DC2626' }}>
                  <LogOut size={18} />
                </ListItemIcon>
                <ListItemText primary="Sign Out" />
              </ListItemButton>
            ) : (
              <>
                <ListItemButton
                  component={RouterLink}
                  to="/login"
                  onClick={() => setDrawerOpen(false)}
                  sx={{ borderRadius: 2, mt: 1 }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <LogIn size={18} />
                  </ListItemIcon>
                  <ListItemText primary="Login" />
                </ListItemButton>
                <ListItemButton
                  component={RouterLink}
                  to="/register"
                  onClick={() => setDrawerOpen(false)}
                  sx={{ borderRadius: 2 }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <UserPlus size={18} />
                  </ListItemIcon>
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
