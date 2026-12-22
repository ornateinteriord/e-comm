import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Container,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  CheckCircle as VerifiedIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { ResponsiveSheet } from '@/components/common/ResponsiveSheet';
import {
  RegistrationSuccessCard,
  type RegistrationCardData,
} from '@/components/common/RegistrationSuccessCard';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';

interface VerifiedSponsor {
  referralCode: string;
  referralName: string;
  referralType: string;
  label: string;
}

export const AuthPage: React.FC<{ defaultTab?: 'login' | 'register' }> = ({ defaultTab = 'login' }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setCustomerSession } = useAuthStore();

  const prefillRef = params.get('ref') || '';

  const [tab, setTab] = useState<'login' | 'register'>(prefillRef ? 'register' : defaultTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Login with E-Shopy sheet
  const [eshopyOpen, setEshopyOpen] = useState(false);
  const [eshopyId, setEshopyId] = useState('');
  const [eshopyPwd, setEshopyPwd] = useState('');
  const [showEshopyPwd, setShowEshopyPwd] = useState(false);
  const [eshopyLoading, setEshopyLoading] = useState(false);
  const [eshopyError, setEshopyError] = useState('');

  // Mandatory Sponsor / Referral verification state
  const [referralCode, setReferralCode] = useState(prefillRef);
  const [verifyingRef, setVerifyingRef] = useState(false);
  const [verifiedSponsor, setVerifiedSponsor] = useState<VerifiedSponsor | null>(null);
  const [refError, setRefError] = useState('');

  // Register fields
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');

  // Post-registration credentials card state
  const [regCardData, setRegCardData] = useState<RegistrationCardData | null>(null);
  const [pendingSession, setPendingSession] = useState<{
    accessToken: string;
    refreshToken?: string;
    user: any;
  } | null>(null);

  useEffect(() => {
    setTab(prefillRef ? 'register' : defaultTab);
  }, [defaultTab, prefillRef]);

  const handleVerifyReferral = async (codeOverride?: string) => {
    const codeToCheck = String(codeOverride ?? referralCode).trim();
    setRefError('');
    setVerifiedSponsor(null);
    if (!codeToCheck) {
      setRefError('Enter Sponsor / Referral code or 10-digit mobile number.');
      return;
    }
    setVerifyingRef(true);
    try {
      const resp = await api.get('/vaygo/auth/verify-referral', {
        params: { code: codeToCheck, targetRole: 'customer' },
      });
      setVerifiedSponsor(resp.data?.data || null);
    } catch (err) {
      setRefError(getApiErrorMessage(err, 'Invalid or ineligible sponsor code.'));
    } finally {
      setVerifyingRef(false);
    }
  };

  useEffect(() => {
    if (prefillRef) {
      void handleVerifyReferral(prefillRef);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillRef]);

  const handleLoginWithEshopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setEshopyError('');
    if (!eshopyId.trim() || !eshopyPwd) {
      setEshopyError('Enter your E-Shopy mobile/email and password.');
      return;
    }
    setEshopyLoading(true);
    try {
      const resp = await api.post('/vaygo/auth/login-eshopy', {
        identifier: eshopyId.trim(),
        password: eshopyPwd,
      });
      const data = resp.data?.data;
      setCustomerSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      setEshopyOpen(false);
      navigate('/book', { replace: true });
    } catch (err) {
      setEshopyError(getApiErrorMessage(err));
    } finally {
      setEshopyLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (tab === 'login') {
        if (!identifier.trim() || !password) {
          setError('Enter your mobile/email/ID and password.');
          return;
        }
        const resp = await api.post('/vaygo/auth/login', {
          identifier: identifier.trim(),
          password,
        });
        const data = resp.data?.data;
        if (!data?.accessToken) {
          setError('Unexpected response from server. Please check your connection and try again.');
          return;
        }
        setCustomerSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          user: data.user,
        });
        navigate('/book', { replace: true });
      } else {
        if (!verifiedSponsor) {
          setError('Please enter and verify your mandatory Sponsor / Referral code first.');
          return;
        }
        const cleanPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        if (!name.trim() || cleanPhone.length !== 10 || password.length < 6) {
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
          city: city.trim() || undefined,
        });
        const data = resp.data?.data;
        const userObj = data?.user || {};
        const cid = userObj.customerId || userObj.customer_id || userObj.referralCode || userObj.id || cleanPhone;
        setPendingSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          user: userObj,
        });
        setRegCardData({
          accountIdLabel: 'Customer ID',
          accountId: String(cid),
          username: cleanPhone,
          fullName: userObj.fullName || userObj.name || name.trim(),
          mobileNumber: cleanPhone,
          email: email.trim() || userObj.email,
          password,
          sponsorName: userObj.referralName || verifiedSponsor.referralName,
          sponsorCode: userObj.referralCode || verifiedSponsor.referralCode,
          sponsorLabel: verifiedSponsor.label,
          loginUrl: 'https://www.vaygo.biz/login',
          loginUrlDisplay: 'www.vaygo.biz/login',
        });
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ bgcolor: '#F9FAFB', minHeight: 'calc(100vh - 64px)', py: { xs: 3, md: 6 } }}>
      <Container maxWidth="xs">
        <Card sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Stack spacing={2.25}>
            <Box textAlign="center">
              <Chip
                label="VAYGO CUSTOMER"
                size="small"
                sx={{ bgcolor: '#FEF2F2', color: '#DC2626', fontWeight: 800, mb: 1, letterSpacing: '0.05em' }}
              />
              <Typography variant="h5" fontWeight={800} color="#111827">
                {tab === 'login' ? 'Sign in to VayGo' : 'Create VayGo Account'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                Book mini trucks, cargo 3-wheelers &amp; movers instantly.
              </Typography>
            </Box>

            <Tabs
              value={tab}
              onChange={(_e, v) => (setTab(v), setError(''))}
              variant="fullWidth"
              sx={{ borderBottom: '1px solid #E5E7EB', '& .MuiTab-root': { fontWeight: 800 } }}
            >
              <Tab value="login" label="Login" />
              <Tab value="register" label="Register" />
            </Tabs>

            {error && <Alert severity="error" sx={{ borderRadius: 2 }}>{error}</Alert>}

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                {tab === 'login' ? (
                  <>
                    <TextField
                      fullWidth
                      required
                      label="Mobile Number / Email / ID"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      autoComplete="username"
                    />
                    <TextField
                      fullWidth
                      required
                      type={showPwd ? 'text' : 'password'}
                      label="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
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
                    <Button type="submit" fullWidth size="large" variant="contained" color="secondary" disabled={loading} sx={{ py: 1.4, fontWeight: 800 }}>
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
                    </Button>
                    <Divider><Typography variant="caption" color="text.secondary" fontWeight={700}>OR</Typography></Divider>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={
                        <Box
                          component="img"
                          src="/eshopy-favicon.png"
                          alt="E-Shopy"
                          sx={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain', display: 'block' }}
                        />
                      }
                      onClick={() => (setEshopyError(''), setEshopyOpen(true))}
                      sx={{
                        py: 1.25,
                        fontWeight: 800,
                        borderRadius: '8px',
                        borderColor: '#E5E7EB',
                        color: '#172B30',
                        bgcolor: '#FFFFFF',
                        '&:hover': {
                          borderColor: '#FF7900',
                          bgcolor: 'rgba(255, 121, 0, 0.06)',
                          color: '#172B30',
                        },
                      }}
                    >
                      Login with E-Shopy Account
                    </Button>
                  </>
                ) : (
                  <>
                    <Box sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#F9FAFB', border: `1px solid ${verifiedSponsor ? '#10B981' : '#E5E7EB'}` }}>
                      <Typography variant="caption" fontWeight={800} display="block" sx={{ mb: 1 }}>
                        Sponsor / Referral Code * (Code or Mobile Number)
                      </Typography>
                      <Stack direction="row" spacing={1}>
                        <TextField
                          fullWidth
                          size="small"
                          required
                          placeholder="e.g. VYG-U00001 or 9876543210"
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
                          sx={{ minWidth: 92, fontWeight: 800 }}
                        >
                          {verifyingRef ? <CircularProgress size={16} color="inherit" /> : 'Verify'}
                        </Button>
                      </Stack>
                      {verifiedSponsor && (
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1, color: '#047857' }}>
                          <VerifiedIcon sx={{ fontSize: 18 }} />
                          <Typography variant="caption" fontWeight={800}>
                            {verifiedSponsor.referralName} ({verifiedSponsor.label})
                          </Typography>
                        </Stack>
                      )}
                      {refError && (
                        <Typography variant="caption" color="error" fontWeight={700} display="block" sx={{ mt: 0.75 }}>
                          {refError}
                        </Typography>
                      )}
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75, fontSize: '0.68rem' }}>
                        Eligible: E-Shopy Vendor, E-Shopy User, VayGo User, or VayGo Partner.
                      </Typography>
                    </Box>

                    <TextField fullWidth required label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
                    <TextField
                      fullWidth
                      required
                      label="Mobile Number"
                      placeholder="10-digit number"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      InputProps={{ startAdornment: <InputAdornment position="start">+91</InputAdornment> }}
                    />
                    <TextField fullWidth label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <TextField fullWidth label="City (optional)" value={city} onChange={(e) => setCity(e.target.value)} />
                    <TextField
                      fullWidth
                      required
                      type={showPwd ? 'text' : 'password'}
                      label="Password (min 6 chars)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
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

                    <Button type="submit" fullWidth size="large" variant="contained" color="secondary" disabled={loading || !verifiedSponsor} sx={{ py: 1.4, fontWeight: 800 }}>
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Create Account'}
                    </Button>
                  </>
                )}
              </Stack>
            </Box>
          </Stack>
        </Card>
      </Container>

      <ResponsiveSheet
        open={eshopyOpen}
        onClose={() => setEshopyOpen(false)}
        title={
          <Stack direction="row" spacing={1} alignItems="center">
            <Box
              component="img"
              src="/eshopy-favicon.png"
              alt="E-Shopy"
              sx={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain', display: 'block' }}
            />
            <span style={{ color: '#172B30' }}>Login with E-Shopy</span>
          </Stack>
        }
        subtitle="Sync your profile & unified referral ID"
        headerBg="#FFFFFF"
        headerColor="#172B30"
        desktopWidth={420}
      >
        <Box
          sx={{
            p: { xs: 2.5, sm: 3 },
            borderRadius: '12px',
            border: '1px solid #E5E7EB',
            bgcolor: '#FFFFFF',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.06)',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2 }}>
            <Box
              component="img"
              src="/eshopy-logo.svg"
              alt="E-Shopy"
              sx={{ height: 42, width: 'auto', maxWidth: 180, objectFit: 'contain' }}
            />
          </Box>
          <Typography
            variant="h6"
            fontWeight={800}
            textAlign="center"
            letterSpacing="-0.02em"
            sx={{ color: '#172B30', mb: 0.5 }}
          >
            Welcome back
          </Typography>
          <Typography
            variant="body2"
            textAlign="center"
            sx={{ color: '#374151', mb: 2.5 }}
          >
            Sign in with your E-Shopy credentials. Your profile and unified referral ID will sync automatically.
          </Typography>

          {eshopyError && (
            <Alert
              severity="error"
              sx={{
                mb: 2,
                borderRadius: '8px',
                bgcolor: '#FEE4E2',
                color: '#B42318',
                '& .MuiAlert-icon': { color: '#D92D20' },
              }}
            >
              {eshopyError}
            </Alert>
          )}

          <Box component="form" onSubmit={handleLoginWithEshopy}>
            <Stack spacing={2}>
              <TextField
                fullWidth
                required
                label="E-Shopy Mobile / Email / ID"
                value={eshopyId}
                onChange={(e) => {
                  setEshopyId(e.target.value);
                  if (eshopyError) setEshopyError('');
                }}
                autoComplete="username"
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '8px',
                    '& fieldset': { borderColor: '#E5E7EB' },
                    '&:hover fieldset': { borderColor: '#172B30' },
                    '&.Mui-focused fieldset': { borderColor: '#FF7900' },
                  },
                  '& .MuiInputLabel-root.Mui-focused': { color: '#FF7900' },
                }}
              />
              <TextField
                fullWidth
                required
                type={showEshopyPwd ? 'text' : 'password'}
                label="E-Shopy Password"
                value={eshopyPwd}
                onChange={(e) => {
                  setEshopyPwd(e.target.value);
                  if (eshopyError) setEshopyError('');
                }}
                autoComplete="current-password"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="toggle E-Shopy password visibility"
                        size="small"
                        onClick={() => setShowEshopyPwd((p) => !p)}
                        edge="end"
                      >
                        {showEshopyPwd ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '8px',
                    '& fieldset': { borderColor: '#E5E7EB' },
                    '&:hover fieldset': { borderColor: '#172B30' },
                    '&.Mui-focused fieldset': { borderColor: '#FF7900' },
                  },
                  '& .MuiInputLabel-root.Mui-focused': { color: '#FF7900' },
                }}
              />
              <Button
                type="submit"
                fullWidth
                size="large"
                variant="contained"
                disabled={eshopyLoading}
                sx={{
                  py: 1.4,
                  borderRadius: '8px',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  textTransform: 'none',
                  bgcolor: '#FF7900',
                  color: '#FFFFFF',
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#E85D04', boxShadow: 'none' },
                  '&.Mui-disabled': { bgcolor: '#CBD5E1', color: '#64748B' },
                }}
              >
                {eshopyLoading ? (
                  <Stack direction="row" spacing={1.25} alignItems="center">
                    <CircularProgress size={18} color="inherit" />
                    <span>Signing in…</span>
                  </Stack>
                ) : (
                  'Continue with E-Shopy'
                )}
              </Button>
            </Stack>
          </Box>
        </Box>
      </ResponsiveSheet>

      <RegistrationSuccessCard
        open={Boolean(regCardData)}
        onClose={() => {
          if (pendingSession) {
            setCustomerSession(pendingSession);
            setPendingSession(null);
          }
          setRegCardData(null);
          navigate('/book', { replace: true });
        }}
        onPrimaryAction={() => {
          if (pendingSession) {
            setCustomerSession(pendingSession);
            setPendingSession(null);
          }
          setRegCardData(null);
          navigate('/book', { replace: true });
        }}
        primaryActionLabel="Continue to Booking"
        secondaryActionLabel="Go to Sign In"
        onSecondaryAction={() => {
          setIdentifier(regCardData?.username || '');
          setRegCardData(null);
          setPendingSession(null);
          setTab('login');
        }}
        brandName="VayGo"
        accentColor="#DC2626"
        statusLabel="Active Account"
        data={regCardData}
      />
    </Box>
  );
};
