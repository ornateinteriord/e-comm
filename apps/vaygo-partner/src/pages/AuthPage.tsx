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
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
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
import { VAYGO_VEHICLES } from '@/data/vehicles';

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

  // Partner register fields
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [selectedVehicleKey, setSelectedVehicleKey] = useState('tata_ace');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [serviceScope, setServiceScope] = useState<'within_city' | 'outstation' | 'both'>('both');
  const [withHelper, setWithHelper] = useState(false);
  const [maxHelpers, setMaxHelpers] = useState(2);
  const [helperServiceType, setHelperServiceType] = useState<'loading' | 'unloading' | 'both'>('both');
  const [packersMoversEnabled, setPackersMoversEnabled] = useState(false);
  const [packersMoversScope, setPackersMoversScope] = useState<'within_city' | 'between_city' | 'both'>('both');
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
      const resp = await api.get('/vaygo/auth/verify-referral', {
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
          setError('Enter your Partner ID / mobile / email and password.');
          return;
        }
        const resp = await api.post('/delivery/login', {
          identifier: identifier.trim(),
          password,
          partnerProgram: 'vaygo',
        });
        const data = resp.data?.data;
        if (!data?.accessToken) {
          setError('Unexpected response from server. Please check your connection and try again.');
          return;
        }
        const partner = data.partner || data.deliveryPartner;
        if (partner?.partnerProgram && partner.partnerProgram !== 'vaygo') {
          setError('This account belongs to E-Shopy Rider (2-Wheeler). Please use a VayGo Partner account.');
          return;
        }
        setPartnerSession({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          partner,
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
        const vMeta = VAYGO_VEHICLES.find((v) => v.key === selectedVehicleKey) || VAYGO_VEHICLES[2];
        const resp = await api.post('/delivery/register', {
          referralCode: verifiedSponsor.referralCode,
          name: name.trim(),
          mobileNumber: cleanPhone,
          email: email.trim() || undefined,
          password,
          partnerProgram: 'vaygo',
          vehicleType: vMeta.apiVehicleType,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          drivingLicenseNumber: drivingLicenseNumber.trim() || undefined,
          city: city.trim(),
          state: stateName.trim() || 'Karnataka',
          pincode: pincode.trim(),
          servicePincodes: [pincode.trim()],
          vaygoPreferences: {
            truckSubType: vMeta.truckSubType,
            serviceScope,
            packersMoversEnabled,
            packersMoversScope: packersMoversEnabled ? packersMoversScope : undefined,
            helperConfig:
              selectedVehicleKey === 'tata_ace'
                ? {
                    withHelper,
                    maxHelpers: withHelper ? maxHelpers : 0,
                    serviceType: withHelper ? helperServiceType : undefined,
                  }
                : { withHelper: false, maxHelpers: 0 },
          },
        });
        const created = resp.data?.data;
        const pid = created?.partnerId || created?.partner?.partnerId || cleanPhone;
        setInfo(`VayGo Partner registered (${pid})! Sign in below to upload KYC and wait for admin activation.`);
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
          loginUrl: `https://partner.vaygo.biz/login?id=${encodeURIComponent(String(pid))}`,
          loginUrlDisplay: 'partner.vaygo.biz/login',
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
      <Container maxWidth={tab === 'register' ? 'md' : 'xs'}>
        <Card sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Stack spacing={2.25}>
            <Box textAlign="center">
              <Chip
                label="VAYGO FLEET PARTNER"
                size="small"
                sx={{ bgcolor: '#FEF2F2', color: '#DC2626', fontWeight: 800, mb: 1, letterSpacing: '0.05em' }}
              />
              <Typography variant="h5" fontWeight={800} color="#111827">
                {tab === 'login' ? 'Partner Sign In' : 'Register as VayGo Partner'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                Accept truck, cargo &amp; Packers &amp; Movers bookings near you.
              </Typography>
            </Box>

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
                      label="Partner ID / Mobile / Email"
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
                          placeholder="e.g. DLV00001 or 9876543210"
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
                        Eligible: E-Shopy Vendor, E-Shopy User, or VayGo Partner.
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
                          placeholder="10-digit number"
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
                        Select Your Commercial Vehicle
                      </Typography>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(5, 1fr)' }, gap: 1 }}>
                        {VAYGO_VEHICLES.map((v) => {
                          const active = selectedVehicleKey === v.key;
                          return (
                            <Box
                              key={v.key}
                              onClick={() => setSelectedVehicleKey(v.key)}
                              sx={{
                                p: 1,
                                borderRadius: 2.5,
                                cursor: 'pointer',
                                textAlign: 'center',
                                border: active ? '2px solid #DC2626' : '1px solid #E5E7EB',
                                bgcolor: active ? '#FEF2F2' : '#FFFFFF',
                              }}
                            >
                              <Box component="img" src={v.image} alt={v.label} sx={{ width: '100%', height: 52, objectFit: 'contain', mb: 0.5 }} />
                              <Typography variant="caption" fontWeight={800} display="block" noWrap>{v.shortLabel}</Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.66rem' }}>{v.capacityLabel}</Typography>
                            </Box>
                          );
                        })}
                      </Box>
                    </Box>

                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6}>
                        <TextField fullWidth required label="Vehicle Registration Number" placeholder="KA01AB1234" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField fullWidth label="Driving License Number" value={drivingLicenseNumber} onChange={(e) => setDrivingLicenseNumber(e.target.value.toUpperCase())} />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField fullWidth required label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <TextField fullWidth label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} />
                      </Grid>
                      <Grid item xs={6} sm={4}>
                        <TextField fullWidth required label="Pincode" value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField select fullWidth label="Service Area Preference" value={serviceScope} onChange={(e) => setServiceScope(e.target.value as any)}>
                          <MenuItem value="within_city">Within City</MenuItem>
                          <MenuItem value="outstation">Outstation Only</MenuItem>
                          <MenuItem value="both">Both</MenuItem>
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <FormControlLabel
                          control={<Switch checked={packersMoversEnabled} onChange={(e) => setPackersMoversEnabled(e.target.checked)} />}
                          label={<Typography variant="body2" fontWeight={700}>Enable Packers &amp; Movers</Typography>}
                        />
                        {packersMoversEnabled && (
                          <TextField select fullWidth size="small" label="P&M Preference" value={packersMoversScope} onChange={(e) => setPackersMoversScope(e.target.value as any)} sx={{ mt: 1 }}>
                            <MenuItem value="within_city">Within City</MenuItem>
                            <MenuItem value="between_city">Between Cities</MenuItem>
                            <MenuItem value="both">Both</MenuItem>
                          </TextField>
                        )}
                      </Grid>
                    </Grid>

                    {selectedVehicleKey === 'tata_ace' && (
                      <Box sx={{ p: 2, borderRadius: 2.5, bgcolor: '#FEF2F2', border: '1px solid #FECACA' }}>
                        <FormControlLabel
                          control={<Switch checked={withHelper} onChange={(e) => setWithHelper(e.target.checked)} />}
                          label={<Typography variant="body2" fontWeight={800}>Tata Ace: Offer Helper Service (Max 5)</Typography>}
                        />
                        {withHelper && (
                          <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
                            <Grid item xs={6}>
                              <TextField select fullWidth size="small" label="Max Helpers" value={maxHelpers} onChange={(e) => setMaxHelpers(Number(e.target.value))}>
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <MenuItem key={n} value={n}>{n} Helper{n > 1 ? 's' : ''}</MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid item xs={6}>
                              <TextField select fullWidth size="small" label="Service Type" value={helperServiceType} onChange={(e) => setHelperServiceType(e.target.value as any)}>
                                <MenuItem value="loading">Loading Only</MenuItem>
                                <MenuItem value="unloading">Unloading Only</MenuItem>
                                <MenuItem value="both">Loading &amp; Unloading</MenuItem>
                              </TextField>
                            </Grid>
                          </Grid>
                        )}
                      </Box>
                    )}

                    <Button type="submit" fullWidth size="large" variant="contained" color="secondary" disabled={loading || !verifiedSponsor} sx={{ py: 1.4, fontWeight: 800 }}>
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Register as Partner'}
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
        secondaryActionLabel="Open partner.vaygo.biz"
        onSecondaryAction={() => {
          if (regCardData?.accountId) setIdentifier(regCardData.accountId);
        }}
        brandName="VayGo Partner"
        accentColor="#DC2626"
        statusLabel="Pending Admin Activation"
        data={regCardData}
      />
    </Box>
  );
};
