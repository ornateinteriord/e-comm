import React from 'react';
import { Avatar, Box, Button, Chip, Stack, Typography } from '@mui/material';
import {
  ArrowRight,
  CarFront,
  Droplets,
  Flame,
  Gamepad2,
  History,
  Receipt,
  Shield,
  Smartphone,
  Tv,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { useOrdersQuery } from '@/hooks/usePayzoQueries';
import { useAuthStore } from '@/store/useAuthStore';

const CATEGORIES = [
  { label: 'Mobile', sub: 'Prepaid / Postpaid', icon: <Smartphone size={22} />, to: '/recharge', badge: '5G Plans', bg: '#EFF6FF', fg: '#0D6EFD' },
  { label: 'DTH', sub: 'TV Recharge', icon: <Tv size={22} />, to: '/recharge?mode=dth', bg: '#FFF7ED', fg: '#FF8C00' },
  { label: 'Electricity', sub: 'State Boards', icon: <Zap size={22} />, to: '/bills?cat=electricity', badge: 'BBPS', bg: '#EFF6FF', fg: '#0D6EFD' },
  { label: 'Water', sub: 'Municipal', icon: <Droplets size={22} />, to: '/bills?cat=water', bg: '#F0F9FF', fg: '#0284C7' },
  { label: 'Piped Gas', sub: 'IGL / MGL / Adani', icon: <Flame size={22} />, to: '/bills?cat=gas', bg: '#FFF7ED', fg: '#FF8C00' },
  { label: 'Broadband', sub: 'Fiber & Wi-Fi', icon: <Wifi size={22} />, to: '/bills?cat=broadband', bg: '#EEF2FF', fg: '#0B1B53' },
  { label: 'FASTag', sub: 'Toll Recharge', icon: <CarFront size={22} />, to: '/bills?cat=fastag', bg: '#EFF6FF', fg: '#0D6EFD' },
  { label: 'Insurance', sub: 'Life & Health', icon: <Shield size={22} />, to: '/bills?cat=insurance', bg: '#EEF2FF', fg: '#0B1B53' },
  { label: 'Google Play', sub: 'Gift Codes', icon: <Gamepad2 size={22} />, to: '/bills?cat=google_play', bg: '#ECFDF5', fg: '#059669' },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const ordersQuery = useOrdersQuery();
  const recentOrders = ordersQuery.data?.slice(0, 3) ?? [];

  return (
    <Box sx={{ pb: { xs: 10, md: 4 } }}>
      <Box
        sx={{
          width: '100%',
          background: 'linear-gradient(125deg, #0B1B53 0%, #102A7A 55%, #0D6EFD 100%)',
          color: '#FFFFFF',
          px: { xs: 2, sm: 3, md: 5 },
          py: { xs: 3, md: 4.5 },
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '1.25fr 1fr' },
            gap: { xs: 2.5, md: 3 },
            alignItems: 'center',
          }}
        >
          <Box>
            <Typography variant="h4" fontWeight={800} sx={{ fontSize: { xs: '1.45rem', sm: '1.8rem', md: '2.2rem' } }}>
              Payzo Wallet &amp; Instant Bills
            </Typography>
            <Typography variant="body2" sx={{ color: '#DBEAFE', mt: 0.75, fontSize: { xs: '0.9rem', md: '1rem' } }}>
              {user
                ? `Welcome, ${user.name} · Available Wallet Balance: ₹${user.walletBalance.toLocaleString('en-IN')}`
                : 'Sign in with your Payzo or E-Shopy account to recharge, fetch bills, and track receipts.'}
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} mt={2}>
              <Button
                component={RouterLink}
                to="/recharge"
                variant="contained"
                sx={{ bgcolor: '#FF8C00', '&:hover': { bgcolor: '#E67E00' } }}
                endIcon={<ArrowRight size={16} />}
              >
                Mobile &amp; DTH Recharge
              </Button>
              <Button
                component={RouterLink}
                to="/bills"
                variant="outlined"
                sx={{ color: '#FFFFFF', borderColor: 'rgba(255,255,255,0.45)', '&:hover': { borderColor: '#FFFFFF' } }}
              >
                Pay Utility Bills
              </Button>
            </Stack>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
              gap: 1.25,
              bgcolor: 'rgba(255,255,255,0.1)',
              p: 1.5,
              borderRadius: 2,
              border: '1px solid rgba(255,255,255,0.18)',
            }}
          >
            {[
              { label: 'Recharge', icon: <Smartphone size={19} />, to: '/recharge' },
              { label: 'Pay Bills', icon: <Receipt size={19} />, to: '/bills' },
              { label: 'Passbook', icon: <History size={19} />, to: '/transactions' },
              { label: 'Wallet', icon: <Wallet size={19} />, to: user ? '/profile' : '/login' },
            ].map((act) => (
              <Box
                key={act.label}
                role="button"
                tabIndex={0}
                onClick={() => navigate(act.to)}
                sx={{
                  textAlign: 'center',
                  p: 1,
                  borderRadius: 1.5,
                  cursor: 'pointer',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.14)' },
                }}
              >
                <Box
                  sx={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    bgcolor: '#FFFFFF',
                    color: '#0B1B53',
                    display: 'grid',
                    placeItems: 'center',
                    mx: 'auto',
                    mb: 0.6,
                  }}
                >
                  {act.icon}
                </Box>
                <Typography variant="caption" fontWeight={700} sx={{ color: '#FFFFFF', display: 'block' }}>
                  {act.label}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>

      <Box
        sx={{
          width: '100%',
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          px: { xs: 2, sm: 3, md: 5 },
          py: { xs: 3, md: 4 },
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2.5} flexWrap="wrap" gap={1}>
          <Box>
            <Typography variant="h6" fontWeight={800}>
              Recharge &amp; Pay Bills
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Select a category to fetch bills, browse live plans, and pay with Razorpay or Payzo Wallet
            </Typography>
          </Box>
          <Button component={RouterLink} to="/bills" size="small" endIcon={<ArrowRight size={15} />}>
            All Billers
          </Button>
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)', lg: 'repeat(9, 1fr)' },
            gap: { xs: 1.25, sm: 1.5 },
          }}
        >
          {CATEGORIES.map((cat) => (
            <Box
              key={cat.label}
              role="button"
              tabIndex={0}
              onClick={() => navigate(cat.to)}
              sx={{
                p: { xs: 1.5, sm: 1.75 },
                borderRadius: 2,
                border: '1px solid #E2E8F0',
                bgcolor: '#FFFFFF',
                textAlign: 'center',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.16s ease',
                '&:hover': {
                  borderColor: '#0D6EFD',
                  bgcolor: '#F8FAFF',
                  transform: 'translateY(-2px)',
                },
              }}
            >
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  bgcolor: cat.bg,
                  color: cat.fg,
                  display: 'grid',
                  placeItems: 'center',
                  mb: 1,
                }}
              >
                {cat.icon}
              </Box>
              <Typography variant="subtitle2" fontWeight={800}>
                {cat.label}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mb: cat.badge ? 0.75 : 0 }}>
                {cat.sub}
              </Typography>
              {cat.badge && (
                <Chip
                  size="small"
                  label={cat.badge}
                  sx={{
                    height: 18,
                    fontSize: '0.62rem',
                    bgcolor: '#FFF7ED',
                    color: '#C2410C',
                    fontWeight: 700,
                  }}
                />
              )}
            </Box>
          ))}
        </Box>
      </Box>

      <Box
        sx={{
          width: '100%',
          px: { xs: 2, sm: 3, md: 5 },
          pt: 3,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1.2fr' },
          gap: 3,
        }}
      >
        <Box sx={{ bgcolor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 2.5, p: { xs: 2, md: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" fontWeight={800}>
              Saved Quick-Pay
            </Typography>
            <Button component={RouterLink} to={user ? '/profile' : '/login'} size="small">
              {user ? 'Manage' : 'Sign In'}
            </Button>
          </Stack>

          {user?.savedBillers?.length ? (
            <Stack spacing={1.25}>
              {user.savedBillers.map((sb) => (
                <Box
                  key={sb.id}
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    bgcolor: '#F8FAFF',
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                  }}
                >
                  <Stack direction="row" spacing={1.25} alignItems="center">
                    <Avatar sx={{ width: 36, height: 36, bgcolor: '#EFF6FF', color: '#0D6EFD', fontSize: 14, fontWeight: 800 }}>
                      {sb.nickname.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>{sb.nickname}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {sb.billerOrOperator} · {sb.accountNumber}
                      </Typography>
                    </Box>
                  </Stack>
                  <Button
                    size="small"
                    variant="contained"
                    color="secondary"
                    onClick={() => navigate(sb.category.includes('mobile') || sb.category === 'dth' ? '/recharge' : '/bills')}
                  >
                    Pay
                  </Button>
                </Box>
              ))}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {user
                ? 'No saved billers yet. Save frequent numbers or electricity accounts in Profile for one-tap payments.'
                : 'Sign in to access your saved billers and one-tap payments.'}
            </Typography>
          )}
        </Box>

        <Box sx={{ bgcolor: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 2.5, p: { xs: 2, md: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" fontWeight={800}>
              Recent Passbook
            </Typography>
            <Button component={RouterLink} to="/transactions" size="small" endIcon={<ArrowRight size={15} />}>
              See All
            </Button>
          </Stack>

          {!user ? (
            <Typography variant="body2" color="text.secondary">
              Sign in to view your live transaction passbook and operator reference IDs.
            </Typography>
          ) : recentOrders.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No transactions yet. Your completed recharges and utility payments will appear here.
            </Typography>
          ) : (
            <Stack spacing={1.25}>
              {recentOrders.map((tx) => (
                <Box
                  key={tx.orderId}
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    border: '1px solid #E2E8F0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                  }}
                >
                  <Box>
                    <Typography variant="subtitle2" fontWeight={700}>
                      {tx.categoryLabel} · {tx.operatorName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {tx.accountNumber} · #{tx.orderId}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Chip
                      size="small"
                      label={tx.status}
                      color={tx.status === 'SUCCESS' ? 'success' : tx.status === 'PENDING' ? 'warning' : 'error'}
                    />
                    <Typography variant="subtitle1" fontWeight={800}>
                      ₹{tx.amountRupees}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}
        </Box>
      </Box>
    </Box>
  );
};
