import React, { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation, Link as RouterLink } from 'react-router';
import ErrorBoundary from '../components/ErrorBoundary.tsx';
import { useQuery } from '@tanstack/react-query';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Badge,
  Box, Drawer, AppBar, Toolbar, List, Typography, Divider,
  ListItem, ListItemButton, ListItemIcon, ListItemText, Chip,
  Avatar, Button, IconButton, Stack, useMediaQuery, useTheme,
} from '@mui/material';
import {
  Dashboard as DashboardIcon,
  Inventory2 as ProductsIcon,
  Category as CategoriesIcon,
  ShoppingCart as OrdersIcon,
  Warehouse as InventoryIcon,
  ReceiptLong as InvoicesIcon,
  People as CustomersIcon,
  LocalOffer as CouponsIcon,
  ContactMail as ContactMailIcon,
  History as AuditIcon,
  Logout as LogoutIcon,
  Storefront as StorefrontIcon,
  ShoppingBag as EShopyIcon,
  SupportAgent as SupportIcon,
  TwoWheeler as DeliveryIcon,
  LocalShipping as CarrierIcon,
  LocalTaxi as TaxiIcon,
  Handshake as PartnerAccountsIcon,
  AccountBalanceWallet as PayoutIcon,
  CurrencyRupee as PricingIcon,
  Shield as PrivacyIcon,
  Menu as MenuIcon,
  Close as CloseIcon,
  ExpandMore as ExpandMoreIcon,
  Public as GlobalIcon,
} from '@mui/icons-material';
import { useAdminAuthStore } from '../store/auth.store';
import api from '../api/client';

const DRAWER_WIDTH = 260;

type BadgeKey =
  | 'riderSupportUnread'
  | 'pendingRiderPayouts'
  | 'searchingCarrierCount'
  | 'pendingPartnersCount';

type NavGroupId = 'eshopy' | 'vaygo' | 'odoo' | 'global';

interface NavItem {
  text: string;
  path: string;
  icon: React.ReactNode;
  badgeKey?: BadgeKey;
  badgeColor?: 'error' | 'warning';
}

interface NavGroup {
  id: NavGroupId;
  label: string;
  icon: React.ReactNode;
  items: NavItem[];
}

const DASHBOARD_ITEM: NavItem = {
  text: 'Dashboard',
  path: '/',
  icon: <DashboardIcon />,
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'eshopy',
    label: 'E-Shopy',
    icon: <EShopyIcon />,
    items: [
      { text: 'Orders & Fulfillment', path: '/orders', icon: <OrdersIcon /> },
      { text: 'Products & Pricing', path: '/products', icon: <ProductsIcon /> },
      { text: 'Categories', path: '/categories', icon: <CategoriesIcon /> },
      { text: 'Live Inventory', path: '/inventory', icon: <InventoryIcon /> },
      { text: 'Tax Invoices', path: '/invoices', icon: <InvoicesIcon /> },
      { text: 'Coupons & Promos', path: '/coupons', icon: <CouponsIcon /> },
      { text: 'Partner Sellers', path: '/sellers', icon: <StorefrontIcon /> },
      { text: 'Delivery Partners', path: '/delivery-partners', icon: <DeliveryIcon /> },
      {
        text: 'Rider Payouts',
        path: '/rider-withdrawals',
        icon: <PayoutIcon />,
        badgeKey: 'pendingRiderPayouts',
        badgeColor: 'warning',
      },
      {
        text: 'Rider Support',
        path: '/rider-support',
        icon: <SupportIcon />,
        badgeKey: 'riderSupportUnread',
        badgeColor: 'error',
      },
      // { text: 'Rider APK Link', path: '/rider-apk', icon: <AndroidIcon /> },
      // { text: 'Rider Test', path: '/rider-test', icon: <DeliveryIcon /> },
    ],
  },
  {
    id: 'vaygo',
    label: 'VayGo',
    icon: <CarrierIcon />,
    items: [
      {
        text: 'Carrier Orders',
        path: '/carrier-orders',
        icon: <CarrierIcon />,
        badgeKey: 'searchingCarrierCount',
        badgeColor: 'warning',
      },
    ],
  },
  {
    id: 'odoo',
    label: 'ODOO',
    icon: <TaxiIcon />,
    items: [
      { text: 'Taxi Rides', path: '/taxi-rides', icon: <TaxiIcon /> },
    ],
  },
  {
    id: 'global',
    label: 'Global',
    icon: <GlobalIcon />,
    items: [
      { text: 'Pricing & Fares', path: '/pricing-fares', icon: <PricingIcon /> },
      {
        text: 'Partner Accounts',
        path: '/partner-accounts',
        icon: <PartnerAccountsIcon />,
        badgeKey: 'pendingPartnersCount',
        badgeColor: 'warning',
      },
      { text: 'Customers', path: '/customers', icon: <CustomersIcon /> },
      // { text: 'Members Overview', path: '/members-overview', icon: <AccountTreeIcon /> },
      { text: 'Inquiries & Messages', path: '/contact-messages', icon: <ContactMailIcon /> },
      { text: 'DPDP Privacy Requests', path: '/data-deletion-requests', icon: <PrivacyIcon /> },
      { text: 'Audit Logs', path: '/audit-logs', icon: <AuditIcon /> },
      // { text: 'WhatsApp Test', path: '/whatsapp-test', icon: <WhatsAppIcon /> },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = [
  DASHBOARD_ITEM,
  ...NAV_GROUPS.flatMap((group) => group.items),
];

function isPathActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') return pathname === '/';
  return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
}

function getGroupIdForPath(pathname: string): NavGroupId | null {
  const match = NAV_GROUPS.find((group) =>
    group.items.some((item) => isPathActive(pathname, item.path)),
  );
  return match?.id ?? null;
}

export default function AdminLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const location = useLocation();
  const { user, clearAuth } = useAdminAuthStore();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<NavGroupId | null>(
    () => getGroupIdForPath(location.pathname) ?? 'eshopy',
  );

  useEffect(() => {
    const activeGroupId = getGroupIdForPath(location.pathname);
    if (activeGroupId) {
      setExpandedGroup(activeGroupId);
    }
  }, [location.pathname]);

  const canViewRiderSupport = ['support', 'order_manager', 'admin', 'super_admin'].includes(user?.role || '');
  const canViewRiderPayouts = ['finance_manager', 'order_manager', 'admin', 'super_admin'].includes(user?.role || '');
  const { data: riderSupportUnread = 0 } = useQuery<number>({
    queryKey: ['admin-rider-support-unread'],
    queryFn: async () => {
      const resp = await api.get('/admin/delivery-support?unreadOnly=true');
      return Number(resp.data?.data?.counts?.unread || 0);
    },
    enabled: canViewRiderSupport,
    refetchInterval: 45_000,
    retry: false,
  });

  const { data: pendingRiderPayouts = 0 } = useQuery<number>({
    queryKey: ['admin-rider-withdrawals-pending'],
    queryFn: async () => {
      const resp = await api.get('/admin/delivery/withdrawals?status=pending');
      return Number(resp.data?.data?.summary?.pendingCount || 0);
    },
    enabled: canViewRiderPayouts,
    refetchInterval: 45_000,
    retry: false,
  });

  const { data: searchingCarrierCount = 0 } = useQuery<number>({
    queryKey: ['admin-carrier-searching-count'],
    queryFn: async () => {
      const resp = await api.get('/admin/carrier/orders?status=searching_rider&limit=10');
      return Number(resp.data?.data?.summary?.searchingRider || 0);
    },
    enabled: canViewRiderSupport,
    refetchInterval: 30_000,
    retry: false,
  });

  const { data: pendingPartnersCount = 0 } = useQuery<number>({
    queryKey: ['admin-partner-accounts-pending'],
    queryFn: async () => {
      const [dlvRes, sellerRes, taxiRes] = await Promise.all([
        api.get('/admin/delivery-partners?status=pending_approval').catch(() => ({ data: { data: [] } })),
        api.get('/admin/sellers?status=pending_approval').catch(() => ({ data: { data: [] } })),
        api.get('/admin/taxi-partners?status=pending_approval').catch(() => ({ data: { data: [] } })),
      ]);
      const d = Array.isArray(dlvRes.data?.data) ? dlvRes.data.data.length : 0;
      const s = Array.isArray(sellerRes.data?.data) ? sellerRes.data.data.length : 0;
      const t = Array.isArray(taxiRes.data?.data) ? taxiRes.data.data.length : 0;
      return d + s + t;
    },
    enabled: canViewRiderSupport,
    refetchInterval: 45_000,
    retry: false,
  });

  const badgeCounts: Record<BadgeKey, number> = {
    riderSupportUnread,
    pendingRiderPayouts,
    searchingCarrierCount,
    pendingPartnersCount,
  };

  const renderBadgeIcon = (item: NavItem) => {
    if (!item.badgeKey) return item.icon;
    const count = badgeCounts[item.badgeKey];
    return (
      <Badge color={item.badgeColor || 'warning'} badgeContent={count} invisible={!count}>
        {item.icon}
      </Badge>
    );
  };

  const renderNavItem = (item: NavItem, nested = false) => {
    const isSelected = isPathActive(location.pathname, item.path);
    return (
      <ListItem key={item.path} disablePadding sx={{ mb: nested ? 0.35 : 0.75 }}>
        <ListItemButton
          component={RouterLink}
          to={item.path}
          onClick={() => isMobile && setMobileDrawerOpen(false)}
          sx={{
            borderRadius: '6px',
            py: nested ? 0.9 : 1.15,
            px: nested ? 1.5 : 2,
            bgcolor: isSelected ? '#FF7900' : 'transparent',
            color: isSelected ? '#ffffff' : '#94a3b8',
            boxShadow: isSelected ? '0 4px 12px rgba(255, 121, 0, 0.35)' : 'none',
            '&:hover': {
              bgcolor: isSelected ? '#E85D04' : '#1e293b',
              color: '#ffffff',
            },
            transition: 'all 0.15s ease',
          }}
        >
          <ListItemIcon
            sx={{
              color: isSelected ? '#ffffff' : '#94a3b8',
              minWidth: nested ? 32 : 38,
              '& .MuiSvgIcon-root': { fontSize: nested ? 19 : 21 },
            }}
          >
            {renderBadgeIcon(item)}
          </ListItemIcon>
          <ListItemText
            primary={item.text}
            primaryTypographyProps={{
              fontSize: nested ? '0.825rem' : '0.875rem',
              fontWeight: isSelected ? 800 : 600,
              noWrap: true,
            }}
          />
        </ListItemButton>
      </ListItem>
    );
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    clearAuth();
    navigate('/login');
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: '100vh', bgcolor: '#0f172a', color: '#f8fafc' }}>
      {/* Brand Header */}
      <Toolbar sx={{ px: 3, py: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Box
            component="img"
            src="/logo-dark.svg"
            alt="E-Shopy"
            sx={{ height: 35, width: 'auto', maxWidth: 180, objectFit: 'contain' }}
          />
        </Box>
        {isMobile && (
          <IconButton onClick={() => setMobileDrawerOpen(false)} sx={{ color: '#94a3b8' }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Toolbar>

      <Divider sx={{ borderColor: '#1e293b' }} />

      {/* Nav List - Scrollable if window is short, leaving footer pinned */}
      <List sx={{ px: 1.5, py: 1.5, flex: 1, overflowY: 'auto' }}>
        {renderNavItem(DASHBOARD_ITEM)}

        <Divider sx={{ borderColor: '#1e293b', my: 1 }} />

        {NAV_GROUPS.map((group) => {
          const isExpanded = expandedGroup === group.id;
          const hasActiveItem = group.items.some((item) => isPathActive(location.pathname, item.path));
          const groupBadgeTotal = group.items.reduce(
            (sum, item) => sum + (item.badgeKey ? badgeCounts[item.badgeKey] : 0),
            0,
          );
          const hasErrorBadge = group.items.some(
            (item) =>
              item.badgeColor === 'error' &&
              item.badgeKey &&
              badgeCounts[item.badgeKey] > 0,
          );

          return (
            <React.Fragment key={group.id}>
              {group.id === 'global' && (
                <Divider sx={{ borderColor: '#1e293b', my: 1 }} />
              )}
              <Accordion
                expanded={isExpanded}
                onChange={() => setExpandedGroup((prev) => (prev === group.id ? null : group.id))}
                disableGutters
                elevation={0}
                square
                sx={{
                  bgcolor: 'transparent',
                  color: 'inherit',
                  boxShadow: 'none',
                  mb: 0.5,
                  '&::before': { display: 'none' },
                }}
              >
                <AccordionSummary
                  expandIcon={
                    <ExpandMoreIcon
                      sx={{
                        color: hasActiveItem || isExpanded ? '#f8fafc' : '#94a3b8',
                        fontSize: 18,
                      }}
                    />
                  }
                  aria-controls={`${group.id}-submenu`}
                  id={`${group.id}-header`}
                  sx={{
                    minHeight: 42,
                    px: 1.75,
                    py: 0.25,
                    borderRadius: '6px',
                    bgcolor: hasActiveItem && !isExpanded
                      ? 'rgba(255, 121, 0, 0.14)'
                      : isExpanded
                        ? 'rgba(30, 41, 59, 0.7)'
                        : 'transparent',
                    color: hasActiveItem || isExpanded ? '#ffffff' : '#cbd5e1',
                    borderLeft: hasActiveItem ? '3px solid #FF7900' : '3px solid transparent',
                    '&:hover': {
                      bgcolor: '#1e293b',
                      color: '#ffffff',
                    },
                    '& .MuiAccordionSummary-content': {
                      my: 0.75,
                      alignItems: 'center',
                      gap: 1.5,
                      minWidth: 0,
                    },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      color: hasActiveItem ? '#FF7900' : isExpanded ? '#f8fafc' : '#94a3b8',
                      '& .MuiSvgIcon-root': { fontSize: 20 },
                    }}
                  >
                    {group.icon}
                  </Box>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{
                      flex: 1,
                      fontSize: '0.875rem',
                      fontWeight: hasActiveItem || isExpanded ? 700 : 600,
                      letterSpacing: '0.01em',
                    }}
                  >
                    {group.label}
                  </Typography>
                  {!isExpanded && groupBadgeTotal > 0 && (
                    <Chip
                      label={groupBadgeTotal}
                      size="small"
                      color={hasErrorBadge ? 'error' : 'warning'}
                      sx={{
                        height: 18,
                        minWidth: 20,
                        fontSize: '0.6875rem',
                        fontWeight: 800,
                        '& .MuiChip-label': { px: 0.75 },
                      }}
                    />
                  )}
                </AccordionSummary>
                <AccordionDetails sx={{ p: 0, pt: 0.5, pb: 0.25 }}>
                  <List
                    disablePadding
                    sx={{
                      pl: 1,
                      ml: 2,
                      borderLeft: '1px solid #1e293b',
                    }}
                  >
                    {group.items.map((item) => renderNavItem(item, true))}
                  </List>
                </AccordionDetails>
              </Accordion>
            </React.Fragment>
          );
        })}
      </List>

      <Divider sx={{ borderColor: '#1e293b' }} />

      {/* Storefront Link & User footer */}
      <Box sx={{ p: 2 }}>
        <Button
          component="a"
          href="https://eshopy.biz"
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<StorefrontIcon />}
          fullWidth
          variant="outlined"
          size="small"
          sx={{
            borderColor: '#334155',
            color: '#cbd5e1',
            borderRadius: '6px',
            mb: 2,
            fontWeight: 700,
            textTransform: 'none',
            '&:hover': { borderColor: '#94a3b8', color: 'white', bgcolor: 'rgba(255, 255, 255, 0.05)' },
          }}
        >
          View Live Storefront
        </Button>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1, py: 1, bgcolor: '#1e293b', borderRadius: '6px' }}>
          <Avatar sx={{ width: 34, height: 34, bgcolor: '#FF7900', fontSize: '0.85rem', fontWeight: 800 }}>
            {user?.name?.[0]?.toUpperCase() || 'A'}
          </Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="caption" fontWeight={800} color="white" noWrap display="block">
              {user?.name || 'Admin'}
            </Typography>
            <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 10 }} noWrap display="block">
              {user?.email || 'admin@ornate.dev'}
            </Typography>
          </Box>
          <IconButton size="small" onClick={handleLogout} sx={{ color: '#ef4444' }} title="Sign Out">
            <LogoutIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#f8fafc' }}>
      {/* Desktop Permanent Drawer */}
      {!isMobile && (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
              borderRight: '1px solid #1e293b',
              bgcolor: '#0f172a',
              color: '#f8fafc',
              height: '100%',
              minHeight: '100vh',
              overflowX: 'hidden',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {/* Mobile Slide-Out Drawer */}
      {isMobile && (
        <Drawer
          variant="temporary"
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
              borderRight: '1px solid #1e293b',
              bgcolor: '#0f172a',
              color: '#f8fafc',
              overflowX: 'hidden',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {/* Main Content Area */}
      <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0, width: '100%', maxWidth: '100%', overflowX: 'clip' }}>
        {/* Top Header Bar */}
        <AppBar
          position="sticky"
          elevation={0}
          sx={{
            bgcolor: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(12px)',
            borderBottom: '1px solid #e2e8f0',
            color: '#0f172a',
          }}
        >
          <Toolbar sx={{ px: { xs: 1.5, md: 4 }, display: 'flex', justifyContent: 'space-between', minHeight: { xs: 56, md: 64 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              {isMobile && (
                <IconButton onClick={() => setMobileDrawerOpen(true)} aria-label="Open menu" sx={{ color: '#0f172a', flexShrink: 0 }}>
                  <MenuIcon />
                </IconButton>
              )}
              <Typography variant="subtitle1" fontWeight={800} noWrap sx={{ letterSpacing: '-0.02em', color: '#0f172a', fontSize: { xs: '0.98rem', md: '1.05rem' } }}>
                {ALL_NAV_ITEMS.find((n) => isPathActive(location.pathname, n.path))?.text || 'Console'}
              </Typography>
            </Box>

            <Stack direction="row" spacing={1.5} alignItems="center">
              <Chip
                label="SUPER ADMIN"
                size="small"
                sx={{
                  bgcolor: '#f1f5f9',
                  color: '#334155',
                  fontWeight: 800,
                  fontSize: 11,
                  display: { xs: 'none', sm: 'inline-flex' },
                }}
              />
            </Stack>
          </Toolbar>
        </AppBar>

        {/* Content Body */}
        <Box component="main" sx={{ flexGrow: 1, p: { xs: 1.25, sm: 2.5, md: 4 }, minWidth: 0, width: '100%' }}>
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </Box>
      </Box>
    </Box>
  );
}
