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
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  CheckCircle as VerifiedIcon,
  LocalTaxi as PartnerIcon,
  Person as CustomerIcon,
  Storefront as EshopyIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { ResponsiveSheet } from '@/components/common/ResponsiveSheet';
import { api, getApiErrorMessage } from '@/services/api';
import { TaxiRole, useAuthStore } from '@/store/useAuthStore';
import { TAXI_VEHICLES } from '@/data/vehicles';

interface VerifiedSponsor {
  referralCode: string;
  referralName: string;
  referralType: string;
  label: string;
}

export const AuthPage: React.FC<{ defaultTab?: 'login' | 'register' }> = ({ defaultTab = 'login' }) => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setCustomerSession, setPartnerSession } = useAuthStore();

  const initialRole: TaxiRole = params.get('role') === 'partner' ? 'partner' : 'customer';
  const prefillId = params.get('id') || '';
  const prefillRef = params.get('ref') || '';

  const [role, setRole] = useState<TaxiRole>(initialRole);
  const [tab, setTab] = useState<'login' | 'register'>(prefillRef ? 'register' : defaultTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  // Login fields (OTP temporarily disabled — direct password auth active)
  const [identifier, setIdentifier] = useState(prefillId);
  const [password, setPassword] = useState('');

  // Login with E-Shopy modal
  const [eshopyOpen, setEshopyOpen] = useState(false);
  const [eshopyId, setEshopyId] = useState('');
  const [eshopyPwd, setEshopyPwd] = useState('');
  const [eshopyLoading, setEshopyLoading] = useState(false);
  const [eshopyError, setEshopyError] = useState('');

  // Mandatory Sponsor / Referral verification state
  const [referralCode, setReferralCode] = useState(prefillRef);
  const [verifyingRef, setVerifyingRef] = useState(false);
  const [verifiedSponsor, setVerifiedSponsor] = useState<VerifiedSponsor | null>(null);
  const [refError, setRefError] = useState('');

  // Shared register fields
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');

  // Driver register fields
  const [vehicleType, setVehicleType] = useState<'auto' | 'hatchback' | 'sedan' | 'suv' | 'luxury'>('sedan');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');

  useEffect(() => {
    setTab(prefillRef ? 'register' : defaultTab);
  }, [defaultTab, prefillRef]);

  useEffect(() => {
    if (prefillId) {
      setRole('partner');
      setIdentifier(prefillId);
      setTab('login');
    }
  }, [prefillId]);

  const handleVerifyReferral = async (codeOverride?: string, roleOverride?: TaxiRole) => {
    const codeToCheck = String(codeOverride ?? referralCode).trim();
    const targetRole = roleOverride ?? role;
    setRefError('');
    setVerifiedSponsor(null);
    if (!codeToCheck) {
      setRefError('Enter Sponsor / Referral code or 10-digit mobile number.');
      return;
    }
    setVerifyingRef(true);
    try {
      const resp = await api.get('/odotaxi/auth/verify-referral', {
        params: { code: codeToCheck, targetRole },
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
      void handleVerifyReferral(prefillRef, initialRole);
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
      const resp = await api.post('/odotaxi/auth/login-eshopy', {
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
    setInfo('');
    setLoading(true);
    try {
      if (tab === 'login') {
        if (!identifier.trim() || !password) {
          setError('Enter your mobile/email/driver ID and password.');
          return;
        }
        if (role === 'customer') {
          const resp = await api.post('/odotaxi/auth/login', {
            identifier: identifier.trim(),
            password,
          });
          const data = resp.data?.data;
          setCustomerSession({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            user: data.user,
          });
          navigate('/book', { replace: true });
        } else {
          const resp = await api.post('/taxi-partners/login', {
            identifier: identifier.trim(),
            password,
          });
          const data = resp.data?.data;
          setPartnerSession({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            partner: data.partner,
          });
          navigate('/partner', { replace: true });
        }
      } else {
        if (!verifiedSponsor) {
          setError('Please enter and verify your mandatory Sponsor / Referral code first.');
          return;
        }
        if (!name.trim() || mobileNumber.replace(/\D/g, '').length !== 10 || password.length < 6) {
          setError('Enter full name, 10-digit mobile number, and password (min 6 chars).');
          return;
        }
        const cleanPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        if (role === 'customer') {
          const resp = await api.post('/odotaxi/auth/register', {
            referralCode: verifiedSponsor.referralCode,
            fullName: name.trim(),
            name: name.trim(),
            mobileNumber: cleanPhone,
            phone: cleanPhone,
            email: email.trim() || `${cleanPhone}@customer.odootaxi.com`,
            password,
            city: city.trim() || undefined,
          });
          const data = resp.data?.data;
          setCustomerSession({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            user: data.user,
          });
          navigate('/book', { replace: true });
        } else {
          if (!vehicleNumber.trim() || !city.trim() || !pincode.trim()) {
            setError('Enter vehicle number, city, and pincode.');
            return;
          }
          const resp = await api.post('/taxi-partners/register', {
            referralCode: verifiedSponsor.referralCode,
            name: name.trim(),
            mobileNumber: cleanPhone,
            email: email.trim() || undefined,
            password,
            vehicleType,
            vehicleModel: vehicleModel.trim() || undefined,
            vehicleNumber: vehicleNumber.trim().toUpperCase(),
            drivingLicenseNumber: drivingLicenseNumber.trim() || undefined,
            city: city.trim(),
            state: stateName.trim() || 'Karnataka',
            pincode: pincode.trim(),
          });
          const pid = resp.data?.data?.partnerId || cleanPhone;
          setInfo(`ODOO Taxi Driver registered (${pid})! Sign in below to upload KYC and wait for activation.`);
          setIdentifier(pid);
          setTab('login');
        }
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: { xs: 3, md: 6 } }}>
      <Container maxWidth={tab === 'register' && role === 'partner' ? 'md' : 'xs'}>
        <Card sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Stack spacing={2.25}>
            <Box textAlign="center">
              <Chip
                label={role === 'partner' ? 'ODOO TAXI DRIVER' : 'ODOO TAXI RIDER'}
                size="small"
                sx={{ bgcolor: '#FFF7ED', color: '#EA580C', fontWeight: 800, mb: 1, letterSpacing: '0.05em' }}
              />
              <Typography variant="h5" fontWeight={800} color="#0B0D0E">
                {tab === 'login' ? 'Sign in to ODOO Taxi' : 'Join ODOO Taxi'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                {role === 'partner'
                  ? 'Drive Auto, Mini, Sedan, SUV or Luxury.'
                  : 'Book instant city rides with live GPS tracking.'}
              </Typography>
            </Box>

            <ToggleButtonGroup
              fullWidth
              exclusive
              size="small"
              value={role}
              onChange={(_e, next) => {
                if (!next) return;
                setRole(next);
                setError('');
                setVerifiedSponsor(null);
                setRefError('');
                if (referralCode.trim()) void handleVerifyReferral(referralCode, next);
              }}
              sx={{
                bgcolor: '#F3F4F6',
                p: 0.5,
                borderRadius: '12px',
                '& .MuiToggleButton-root': {
                  border: 0,
                  borderRadius: '9px !important',
                  fontWeight: 700,
                  py: 0.9,
                  '&.Mui-selected': { bgcolor: '#0B0D0E', color: '#FFFFFF', '&:hover': { bgcolor: '#0B0D0E' } },
                },
              }}
            >
              <ToggleButton value="customer">
                <CustomerIcon fontSize="small" sx={{ mr: 0.75 }} /> Passenger
              </ToggleButton>
              <ToggleButton value="partner">
                <PartnerIcon fontSize="small" sx={{ mr: 0.75 }} /> Driver Partner
              </ToggleButton>
            </ToggleButtonGroup>

            <Tabs
              value={tab}
              onChange={(_e, v) => (setTab(v), setError(''), setInfo(''))}
              variant="fullWidth"
              sx={{ borderBottom: '1px solid #E5E7EB', '& .MuiTab-root': { fontWeight: 800 } }}
            >
              <Tab value="login" label="Login" />
              <Tab value="register" label="Register" />
            </Tabs>

            {error && <Alert severity="error" sx={{ borderRadius: 2 }}>{error}</Alert>}
            {info && <Alert severity="success" sx={{ borderRadius: 2 }}>{info}</Alert>}

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                {tab === 'login' ? (
                  <>
                    <TextField
                      fullWidth
                      required
                      label={role === 'partner' ? 'Driver ID / Mobile / Email' : 'Mobile Number / Email / ID'}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                    <TextField
                      fullWidth
                      required
                      type={showPwd ? 'text' : 'password'}
                      label="Password"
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
                    <Button type="submit" fullWidth size="large" variant="contained" color="secondary" disabled={loading} sx={{ py: 1.4, fontWeight: 800 }}>
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
                    </Button>

                    {role === 'customer' && (
                      <>
                        <Divider><Typography variant="caption" color="text.secondary" fontWeight={700}>OR</Typography></Divider>
                        <Button
                          fullWidth
                          variant="outlined"
                          startIcon={<EshopyIcon />}
                          onClick={() => (setEshopyError(''), setEshopyOpen(true))}
                          sx={{ py: 1.25, fontWeight: 800, borderColor: '#0B0D0E', color: '#0B0D0E' }}
                        >
                          Login with E-Shopy Account
                        </Button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {/* Mandatory Sponsor / Referral Verification */}
                    <Box sx={{ p: 1.75, borderRadius: 2.5, bgcolor: '#F9FAFB', border: `1px solid ${verifiedSponsor ? '#10B981' : '#E5E7EB'}` }}>
                      <Typography variant="caption" fontWeight={800} display="block" sx={{ mb: 1 }}>
                        Sponsor / Referral Code * (Code or Mobile Number)
                      </Typography>
                      <Stack direction="row" spacing={1}>
                        <TextField
                          fullWidth
                          size="small"
                          required
                          placeholder="e.g. ODO-U00001 or 9876543210"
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
                        {role === 'partner'
                          ? 'Eligible: E-Shopy Vendor, E-Shopy User, or ODOO Taxi Partner.'
                          : 'Eligible: E-Shopy Vendor, E-Shopy User, ODOO User, or ODOO Partner.'}
                      </Typography>
                    </Box>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={role === 'partner' ? 6 : 12}>
                        <TextField fullWidth required label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={role === 'partner' ? 6 : 12}>
                        <TextField
                          fullWidth
                          required
                          label="Mobile Number"
                          placeholder="10-digit mobile"
                          value={mobileNumber}
                          onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          InputProps={{ startAdornment: <InputAdornment position="start">+91</InputAdornment> }}
                        />
                      </Grid>
                      <Grid item xs={12} sm={role === 'partner' ? 6 : 12}>
                        <TextField fullWidth label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={role === 'partner' ? 6 : 12}>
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
                      </Grid>
                    </Grid>

                    {role === 'partner' && (
                      <>
                        <Divider />
                        <Box>
                          <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.25 }}>
                            Select Your Vehicle Category
                          </Typography>
                          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }, gap: 1.25 }}>
                            {TAXI_VEHICLES.map((v) => {
                              const active = vehicleType === v.type;
                              return (
                                <Box
                                  key={v.type}
                                  onClick={() => setVehicleType(v.type)}
                                  sx={{
                                    p: 1.25,
                                    borderRadius: 2.5,
                                    cursor: 'pointer',
                                    textAlign: 'center',
                                    border: active ? '2px solid #FF8509' : '1px solid #E5E7EB',
                                    bgcolor: active ? '#FFF7ED' : '#FFFFFF',
                                  }}
                                >
                                  <Box component="img" src={v.image} alt={v.label} sx={{ width: '100%', height: 64, objectFit: 'contain', mb: 0.75 }} />
                                  <Typography variant="caption" fontWeight={800} display="block">{v.label}</Typography>
                                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>{v.subtitle}</Typography>
                                </Box>
                              );
                            })}
                          </Box>
                        </Box>

                        <Grid container spacing={1.5}>
                          <Grid item xs={12} sm={6}>
                            <TextField fullWidth label="Vehicle Make & Model" placeholder="e.g. Swift Dzire / Innova" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} />
                          </Grid>
                          <Grid item xs={12} sm={6}>
                            <TextField fullWidth required label="Vehicle Registration Number" placeholder="KA01AB1234" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} />
                          </Grid>
                          <Grid item xs={12} sm={4}>
                            <TextField fullWidth label="Driving License No." value={drivingLicenseNumber} onChange={(e) => setDrivingLicenseNumber(e.target.value.toUpperCase())} />
                          </Grid>
                          <Grid item xs={6} sm={4}>
                            <TextField fullWidth required label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                          </Grid>
                          <Grid item xs={6} sm={2}>
                            <TextField fullWidth label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} />
                          </Grid>
                          <Grid item xs={12} sm={2}>
                            <TextField fullWidth required label="Pincode" value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                          </Grid>
                        </Grid>
                      </>
                    )}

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

      {/* Login with E-Shopy Account Slide Sheet */}
      <ResponsiveSheet
        open={eshopyOpen}
        onClose={() => setEshopyOpen(false)}
        title={
          <Stack direction="row" spacing={1} alignItems="center">
            <EshopyIcon sx={{ color: '#FF8509' }} />
            <span>Login with E-Shopy</span>
          </Stack>
        }
        subtitle="Sync your profile & unified referral ID"
        desktopWidth={420}
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Sign in with your E-Shopy credentials. Your profile and unified referral ID will sync automatically.
        </Typography>
        {eshopyError && <Alert severity="error" sx={{ mb: 2 }}>{eshopyError}</Alert>}
        <Box component="form" onSubmit={handleLoginWithEshopy}>
          <Stack spacing={1.75}>
            <TextField fullWidth required label="E-Shopy Mobile / Email / ID" value={eshopyId} onChange={(e) => setEshopyId(e.target.value)} />
            <TextField fullWidth required type="password" label="E-Shopy Password" value={eshopyPwd} onChange={(e) => setEshopyPwd(e.target.value)} />
            <Button type="submit" fullWidth variant="contained" color="secondary" disabled={eshopyLoading} sx={{ py: 1.3, fontWeight: 800 }}>
              {eshopyLoading ? <CircularProgress size={20} color="inherit" /> : 'Continue with E-Shopy'}
            </Button>
          </Stack>
        </Box>
      </ResponsiveSheet>
    </Box>
  );
};
