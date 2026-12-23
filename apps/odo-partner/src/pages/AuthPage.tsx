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
  Typography,
} from '@mui/material';
import {
  CheckCircle as VerifiedIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import {
  RegistrationSuccessCard,
  type RegistrationCardData,
} from '@/components/common/RegistrationSuccessCard';
import { api, getApiErrorMessage } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';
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
  const { setPartnerSession } = useAuthStore();

  const prefillId = params.get('id') || '';
  const prefillRef = params.get('ref') || '';

  const [tab, setTab] = useState<'login' | 'register'>(prefillRef ? 'register' : defaultTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [identifier, setIdentifier] = useState(prefillId);
  const [password, setPassword] = useState('');

  // Mandatory Sponsor / Referral verification
  const [referralCode, setReferralCode] = useState(prefillRef);
  const [verifyingRef, setVerifyingRef] = useState(false);
  const [verifiedSponsor, setVerifiedSponsor] = useState<VerifiedSponsor | null>(null);
  const [refError, setRefError] = useState('');

  // Driver register fields
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [vehicleType, setVehicleType] = useState<'auto' | 'hatchback' | 'sedan' | 'suv' | 'luxury'>('sedan');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [regCardData, setRegCardData] = useState<RegistrationCardData | null>(null);

  useEffect(() => {
    setTab(prefillRef ? 'register' : defaultTab);
  }, [defaultTab, prefillRef]);

  useEffect(() => {
    if (prefillId) {
      setIdentifier(prefillId);
      setTab('login');
    }
  }, [prefillId]);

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
      const resp = await api.get('/odotaxi/auth/verify-referral', {
        params: { code: codeToCheck, targetRole: 'partner' },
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (tab === 'login') {
        if (!identifier.trim() || !password) {
          setError('Enter your Driver ID / mobile / email and password.');
          return;
        }
        const resp = await api.post('/taxi-partners/login', {
          identifier: identifier.trim(),
          password,
        });
        const data = resp.data?.data;
        if (!data?.accessToken) {
          setError('Unexpected response from server. Please check your connection and try again.');
          return;
        }
        setPartnerSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          partner: data.partner,
        });
        navigate('/', { replace: true });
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
        const created = resp.data?.data;
        const pid = created?.partnerId || created?.partner?.partnerId || cleanPhone;
        setInfo(`ODOO Taxi Driver registered (${pid})! Sign in below to upload KYC and wait for activation.`);
        setIdentifier(pid);
        setRegCardData({
          accountIdLabel: 'Partner ID',
          accountId: String(pid),
          username: cleanPhone,
          fullName: created?.partner?.name || name.trim(),
          mobileNumber: cleanPhone,
          email: email.trim() || undefined,
          password,
          sponsorName: created?.partner?.referralName || verifiedSponsor.referralName,
          sponsorCode: created?.partner?.referralCode || verifiedSponsor.referralCode,
          sponsorLabel: verifiedSponsor.label,
          loginUrl: `https://partner.odootaxi.com/login?id=${encodeURIComponent(String(pid))}`,
          loginUrlDisplay: 'partner.odootaxi.com/login',
        });
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', py: { xs: 3, md: 6 } }}>
      <Container maxWidth={tab === 'register' ? 'md' : 'xs'}>
        <Card sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Stack spacing={2.25}>
            <Box textAlign="center">
              <Chip
                label="ODOO TAXI DRIVER PARTNER"
                size="small"
                sx={{ bgcolor: '#FFF7ED', color: '#EA580C', fontWeight: 800, mb: 1, letterSpacing: '0.05em' }}
              />
              <Typography variant="h5" fontWeight={800} color="#0B0D0E">
                {tab === 'login' ? 'Driver Sign In' : 'Register as Driver Partner'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                Drive Auto, Mini, Prime Sedan, SUV or Executive Luxury.
              </Typography>
            </Box>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                p: 0.5,
                borderRadius: 2.5,
                bgcolor: '#F1F5F9',
                border: '1px solid #E2E8F0',
              }}
            >
              <Button
                size="small"
                onClick={() => {
                  setTab('login');
                  setError('');
                  setInfo('');
                }}
                sx={{
                  minHeight: 38,
                  borderRadius: 2,
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  bgcolor: tab === 'login' ? '#FFFFFF' : 'transparent',
                  color: tab === 'login' ? '#0B0D0E' : '#475569',
                  boxShadow: tab === 'login' ? '0 2px 8px rgba(11,13,14,0.08)' : 'none',
                }}
              >
                Driver Sign In
              </Button>
              <Button
                size="small"
                onClick={() => {
                  setTab('register');
                  setError('');
                  setInfo('');
                }}
                sx={{
                  minHeight: 38,
                  borderRadius: 2,
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  bgcolor: tab === 'register' ? '#FFFFFF' : 'transparent',
                  color: tab === 'register' ? '#EA580C' : '#475569',
                  boxShadow: tab === 'register' ? '0 2px 8px rgba(11,13,14,0.08)' : 'none',
                }}
              >
                Register Driver
              </Button>
            </Box>

            {error && <Alert severity="error" sx={{ borderRadius: 2 }}>{error}</Alert>}
            {info && <Alert severity="success" sx={{ borderRadius: 2 }}>{info}</Alert>}

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2}>
                {tab === 'login' ? (
                  <>
                    <TextField
                      fullWidth
                      required
                      label="Driver ID / Mobile / Email"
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
                          placeholder="e.g. TAX00001 or 9876543210"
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
                        Eligible: E-Shopy Vendor, E-Shopy User, or ODOO Taxi Partner.
                      </Typography>
                    </Box>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6}>
                        <TextField fullWidth required label="Full Name" value={name} onChange={(e) => setName(e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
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
                      <Grid item xs={12} sm={6}>
                        <TextField fullWidth label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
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

                    <Button type="submit" fullWidth size="large" variant="contained" color="secondary" disabled={loading || !verifiedSponsor} sx={{ py: 1.4, fontWeight: 800 }}>
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Register as Driver'}
                    </Button>
                  </>
                )}
              </Stack>
            </Box>
          </Stack>
        </Card>
      </Container>

      <RegistrationSuccessCard
        open={Boolean(regCardData)}
        onClose={() => {
          if (regCardData?.accountId) setIdentifier(regCardData.accountId);
          setRegCardData(null);
          setTab('login');
        }}
        onPrimaryAction={() => {
          if (regCardData?.accountId) setIdentifier(regCardData.accountId);
          setRegCardData(null);
          setTab('login');
        }}
        primaryActionLabel="Sign In Now"
        secondaryActionLabel="Open partner.odootaxi.com"
        onSecondaryAction={() => {
          if (regCardData?.accountId) setIdentifier(regCardData.accountId);
        }}
        brandName="ODOO Taxi Partner"
        accentColor="#FF8509"
        statusLabel="Pending Admin Activation"
        data={regCardData}
      />
    </Box>
  );
};
