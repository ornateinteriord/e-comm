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
  Building2,
  HelpCircle,
  Home,
  Info,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Package,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { useAuthStore } from '@/store/useAuthStore';

const NAV_ITEMS = [
  { label: 'Home', path: '/', icon: <Home size={16} /> },
  { label: 'Book Vehicle', path: '/book', icon: <Truck size={16} /> },
  { label: 'Packers & Movers', path: '/packers-movers', icon: <Package size={16} /> },
  { label: 'Enterprise', path: '/enterprise', icon: <Building2 size={16} /> },
  { label: 'Orders', path: '/orders', icon: <Package size={16} /> },
  { label: 'About', path: '/about', icon: <Info size={16} /> },
  { label: 'Contact', path: '/contact', icon: <Mail size={16} /> },
  { label: 'Support', path: '/support', icon: <HelpCircle size={16} /> },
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
        sx={{ bgcolor: '#FFFFFF', color: '#111827', borderBottom: '1px solid #E5E7EB' }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', minHeight: 66 }}>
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
                src="/vaygo-logo.png"
                alt="Vaygo-carrier"
                sx={{
                  height: { xs: 34, sm: 40, md: 44 },
                  width: 'auto',
                  maxWidth: { xs: 150, sm: 185, md: 210 },
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
            </Box>

            <Stack direction="row" spacing={0.25} sx={{ display: { xs: 'none', xl: 'flex' } }} alignItems="center">
              {NAV_ITEMS.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Button
                    key={item.path}
                    component={RouterLink}
                    to={item.path}
                    size="small"
                    sx={{
                      px: 1.35,
                      color: active ? '#111827' : '#4B5563',
                      bgcolor: active ? '#FEF2F2' : 'transparent',
                      fontWeight: active ? 700 : 500,
                      '&:hover': { bgcolor: active ? '#FEE2E2' : '#F3F4F6' },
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
                    sx={{ bgcolor: '#F3F4F6', color: '#111827', px: 1.5, borderRadius: 99 }}
                    startIcon={
                      <Avatar sx={{ width: 24, height: 24, bgcolor: '#111827', color: '#DC2626', fontSize: 12 }}>
                        {user.name.charAt(0).toUpperCase()}
                      </Avatar>
                    }
                  >
                    {user.name.split(' ')[0]}
                  </Button>
                  <Chip
                    size="small"
                    label={user.role === 'partner' ? 'Partner' : 'User'}
                    sx={{
                      bgcolor: user.role === 'partner' ? '#111827' : '#FEF2F2',
                      color: user.role === 'partner' ? '#DC2626' : '#991B1B',
                      fontSize: '0.7rem',
                    }}
                  />
                  <IconButton aria-label="Sign out" onClick={handleLogout} size="small">
                    <LogOut size={18} />
                  </IconButton>
                </Stack>
              ) : (
                <Stack direction="row" spacing={1} ml={1}>
                  <Button component={RouterLink} to="/login" variant="outlined" size="small" startIcon={<LogIn size={15} />}>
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
              sx={{ display: { xs: 'inline-flex', xl: 'none' }, color: '#111827' }}
            >
              <Menu size={22} />
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 285, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Box
              component="img"
              src="/vaygo-logo.png"
              alt="Vaygo-carrier"
              sx={{ height: 34, width: 'auto', maxWidth: 165, objectFit: 'contain', display: 'block' }}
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
              <>
                <ListItemButton
                  component={RouterLink}
                  to="/profile"
                  onClick={() => setDrawerOpen(false)}
                  sx={{ borderRadius: 2, mt: 1 }}
                >
                  <ListItemText primary={`Profile (${user.role === 'partner' ? 'Partner' : 'Customer'})`} />
                </ListItemButton>
                <ListItemButton onClick={handleLogout} sx={{ borderRadius: 2, color: '#DC2626' }}>
                  <ListItemIcon sx={{ minWidth: 36, color: '#DC2626' }}>
                    <LogOut size={18} />
                  </ListItemIcon>
                  <ListItemText primary="Sign Out" />
                </ListItemButton>
              </>
            ) : (
              <>
                <ListItemButton component={RouterLink} to="/login" onClick={() => setDrawerOpen(false)} sx={{ borderRadius: 2, mt: 1 }}>
                  <ListItemIcon sx={{ minWidth: 36 }}><LogIn size={18} /></ListItemIcon>
                  <ListItemText primary="Login (User / Partner)" />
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
