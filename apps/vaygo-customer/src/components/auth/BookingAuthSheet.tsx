import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  CheckCircle as VerifiedIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { ResponsiveSheet } from '@/components/common/ResponsiveSheet';
import { api, getApiErrorMessage } from '@/services/api';
import { type CustomerProfile, useAuthStore } from '@/store/useAuthStore';

interface VerifiedSponsor {
  referralCode: string;
  referralName: string;
  referralType: string;
  label: string;
}

export const BookingAuthSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: CustomerProfile) => void;
}> = ({ open, onClose, onAuthenticated }) => {
  const { setCustomerSession } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register' | 'eshopy'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [referralCode, setReferralCode] = useState('');
  const [verifyingRef, setVerifyingRef] = useState(false);
  const [verifiedSponsor, setVerifiedSponsor] = useState<VerifiedSponsor | null>(null);
  const [refError, setRefError] = useState('');

  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');

  const handleVerifyReferral = async () => {
    const code = referralCode.trim();
    setRefError('');
    setVerifiedSponsor(null);
    if (!code) {
      setRefError('Enter Sponsor / Referral code or mobile number.');
      return;
    }
    setVerifyingRef(true);
    try {
      const resp = await api.get('/vaygo/auth/verify-referral', {
        params: { code, targetRole: 'customer' },
      });
      setVerifiedSponsor(resp.data?.data || null);
    } catch (err) {
      setRefError(getApiErrorMessage(err, 'Invalid or ineligible sponsor code.'));
    } finally {
      setVerifyingRef(false);
    }
  };

  const finishAuth = (data: any) => {
    if (!data?.accessToken || !data?.user) {
      setError('Unexpected response from server.');
      return;
    }
    setCustomerSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
    });
    onClose();
    onAuthenticated(data.user);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'eshopy') {
        if (!identifier.trim() || !password) {
          setError('Enter your E-Shopy mobile/email and password.');
          return;
        }
        const resp = await api.post('/vaygo/auth/login-eshopy', {
          identifier: identifier.trim(),
          password,
        });
        finishAuth(resp.data?.data);
      } else if (mode === 'login') {
        if (!identifier.trim() || !password) {
          setError('Enter mobile/email/ID and password.');
          return;
        }
        const resp = await api.post('/vaygo/auth/login', {
          identifier: identifier.trim(),
          password,
        });
        finishAuth(resp.data?.data);
      } else {
        if (!verifiedSponsor) {
          setError('Verify your mandatory Sponsor / Referral code first.');
          return;
        }
        const cleanPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        if (name.trim().length < 2 || cleanPhone.length !== 10 || password.length < 6) {
          setError('Enter full name, 10-digit mobile number, and password (min 6 chars).');
          return;
        }
        const resp = await api.post('/vaygo/auth/register', {
          referralCode: verifiedSponsor.referralCode,
          fullName: name.trim(),
          name: name.trim(),
          mobileNumber: cleanPhone,
          phone: cleanPhone,
          email: email.trim() || `${cleanPhone}@customer.vaygo.biz`,
          password,
        });
        finishAuth(resp.data?.data);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={() => !loading && onClose()}
      title={mode === 'eshopy' ? 'Continue with E-Shopy' : 'Sign in to Confirm & Pay'}
      subtitle="Your selected route, vehicle & details are saved"
      desktopWidth={440}
    >
      <Stack spacing={2}>
        {/* Mode Pill Switcher */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', p: 0.5, borderRadius: 2.5, bgcolor: '#F4F6F9' }}>
          <Button
            size="small"
            onClick={() => (setMode('login'), setError(''))}
            sx={{
              borderRadius: 2,
              minHeight: 36,
              bgcolor: mode === 'login' ? '#FFFFFF' : 'transparent',
              color: mode === 'login' ? '#0F172A' : '#64748B',
              boxShadow: mode === 'login' ? '0 1px 4px rgba(15,23,42,0.1)' : 'none',
            }}
          >
            Sign In
          </Button>
          <Button
            size="small"
            onClick={() => (setMode('register'), setError(''))}
            sx={{
              borderRadius: 2,
              minHeight: 36,
              bgcolor: mode === 'register' ? '#FFFFFF' : 'transparent',
              color: mode === 'register' ? '#0F172A' : '#64748B',
              boxShadow: mode === 'register' ? '0 1px 4px rgba(15,23,42,0.1)' : 'none',
            }}
          >
            New Account
          </Button>
        </Box>

        {mode !== 'eshopy' && (
          <>
            <Button
              fullWidth
              variant="outlined"
              startIcon={
                <Box
                  component="img"
                  src="/eshopy-favicon.png"
                  alt="E-Shopy"
                  sx={{ width: 20, height: 20, borderRadius: '50%', objectFit: 'contain' }}
                />
              }
              onClick={() => (setMode('eshopy'), setError(''))}
              sx={{
                borderColor: '#E2E8F0',
                color: '#172B30',
                bgcolor: '#FFFBF7',
                '&:hover': { borderColor: '#FF7900', bgcolor: '#FFF7ED' },
              }}
            >
              Continue with E-Shopy Account
            </Button>
            <Divider><Typography variant="caption" color="text.secondary" fontWeight={700}>OR</Typography></Divider>
          </>
        )}

        {error && <Alert severity="error" sx={{ borderRadius: 2 }}>{error}</Alert>}

        <Box component="form" onSubmit={handleSubmit}>
          <Stack spacing={1.75}>
            {mode === 'eshopy' && (
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Stack direction="row" spacing={1} alignItems="center">
                  <Box component="img" src="/eshopy-favicon.png" alt="E-Shopy" sx={{ width: 20, height: 20 }} />
                  <Typography variant="subtitle2" fontWeight={800}>E-Shopy Account Credentials</Typography>
                </Stack>
                <Button size="small" onClick={() => (setMode('login'), setError(''))}>Back</Button>
              </Stack>
            )}

            {mode === 'register' && (
              <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: '#F8FAFC', border: `1px solid ${verifiedSponsor ? '#10B981' : '#E2E8F0'}` }}>
                <Typography variant="caption" fontWeight={800} display="block" sx={{ mb: 0.75 }}>
                  Sponsor / Referral Code *
                </Typography>
                <Stack direction="row" spacing={1}>
                  <TextField
                    fullWidth
                    placeholder="Sponsor ID or mobile"
                    value={referralCode}
                    onChange={(e) => {
                      setReferralCode(e.target.value);
                      setVerifiedSponsor(null);
                      setRefError('');
                    }}
                  />
                  <Button
                    variant="contained"
                    disabled={verifyingRef || !referralCode.trim()}
                    onClick={() => void handleVerifyReferral()}
                    sx={{ minWidth: 84 }}
                  >
                    {verifyingRef ? <CircularProgress size={16} color="inherit" /> : 'Verify'}
                  </Button>
                </Stack>
                {verifiedSponsor && (
                  <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.75, color: '#047857' }}>
                    <VerifiedIcon sx={{ fontSize: 16 }} />
                    <Typography variant="caption" fontWeight={800}>
                      {verifiedSponsor.referralName} ({verifiedSponsor.label})
                    </Typography>
                  </Stack>
                )}
                {refError && (
                  <Typography variant="caption" color="error" fontWeight={700} display="block" sx={{ mt: 0.5 }}>
                    {refError}
                  </Typography>
                )}
              </Box>
            )}

            {mode === 'register' ? (
              <>
                <TextField fullWidth required label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
                <TextField
                  fullWidth
                  required
                  label="Mobile Number"
                  inputProps={{ inputMode: 'numeric' }}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  InputProps={{ startAdornment: <InputAdornment position="start">+91</InputAdornment> }}
                />
                <TextField fullWidth label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </>
            ) : (
              <TextField
                fullWidth
                required
                label={mode === 'eshopy' ? 'E-Shopy Mobile / Email / ID' : 'Mobile Number / Email / ID'}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
              />
            )}

            <TextField
              fullWidth
              required
              type={showPwd ? 'text' : 'password'}
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setShowPwd((p) => !p)}>
                      {showPwd ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Button
              type="submit"
              fullWidth
              size="large"
              variant="contained"
              color={mode === 'eshopy' ? 'primary' : 'secondary'}
              disabled={loading || (mode === 'register' && !verifiedSponsor)}
              sx={{
                fontWeight: 800,
                ...(mode === 'eshopy' ? { bgcolor: '#FF7900', '&:hover': { bgcolor: '#E85D04' } } : {}),
              }}
            >
              {loading ? (
                <CircularProgress size={20} color="inherit" />
              ) : mode === 'register' ? (
                'Create Account & Pay'
              ) : (
                'Sign In & Proceed to Pay'
              )}
            </Button>
          </Stack>
        </Box>
      </Stack>
    </ResponsiveSheet>
  );
};
