import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { KeyRound, MapPin, Phone, ShieldAlert, Truck, User } from 'lucide-react';
import { useNavigate } from 'react-router';
import { vaygoAuthService } from '@/services/authService';
import { useAuthStore } from '@/store/useAuthStore';
import {
  HelperServiceType,
  PackersMoversScope,
  ServiceAreaScope,
  UserRole,
  VayGoPartnerVehicleType,
  VayGoTruckSubType,
} from '@/types/auth';

const VAYGO_VEHICLE_OPTIONS: Array<{ value: VayGoPartnerVehicleType; label: string }> = [
  { value: 'auto', label: 'Auto (3-Wheeler / Mini 3W)' },
  { value: 'tata_ace', label: 'Tata Ace (750 kg)' },
  { value: 'truck', label: 'Truck (Pickup 8ft – 22ft)' },
];

const TRUCK_SIZE_OPTIONS: Array<{ value: VayGoTruckSubType; label: string }> = [
  { value: 'pickup_8ft', label: 'Pickup 8ft (1200 kg)' },
  { value: 'pickup_9ft', label: 'Pickup 9ft (1700 kg)' },
  { value: 'tata_407', label: 'Tata 407 (2500 kg)' },
  { value: 'truck_14ft', label: '14ft Truck (3500 kg)' },
  { value: 'truck_17ft', label: '17ft Truck (4500 kg)' },
  { value: 'truck_19ft', label: '19ft Truck (6000 kg)' },
  { value: 'truck_22ft', label: '22ft Truck (7000 kg)' },
];

export const AuthPage: React.FC<{ defaultTab?: 'login' | 'register' }> = ({
  defaultTab = 'login',
}) => {
  const navigate = useNavigate();
  const { setUser } = useAuthStore();

  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [role, setRole] = useState<UserRole>('user');
  const [step, setStep] = useState<'details' | 'otp'>('details');

  // Common fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('9876543210');
  const [password, setPassword] = useState('');

  // VayGo Partner registration fields (matching /partners?type=vaygo)
  const [vehicleType, setVehicleType] = useState<VayGoPartnerVehicleType>('tata_ace');
  const [truckSubType, setTruckSubType] = useState<VayGoTruckSubType>('pickup_8ft');
  const [serviceScope, setServiceScope] = useState<ServiceAreaScope>('within_city');
  const [withHelper, setWithHelper] = useState(false);
  const [maxHelpers, setMaxHelpers] = useState(1);
  const [helperServiceType, setHelperServiceType] = useState<HelperServiceType>('both');
  const [packersMoversEnabled, setPackersMoversEnabled] = useState(false);
  const [packersMoversScope, setPackersMoversScope] = useState<PackersMoversScope>('both');
  const [vehicleModel, setVehicleModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [commercialPermitNumber, setCommercialPermitNumber] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [servicePincodes, setServicePincodes] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  // OTP state
  const [otp, setOtp] = useState('');
  const [demoHint, setDemoHint] = useState('1234');
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(defaultTab);
    setStep('details');
    setError(null);
  }, [defaultTab]);

  useEffect(() => {
    if (countdown <= 0) return;
    const id = window.setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [countdown]);

  const handleCaptureGps = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError('Geolocation is not supported on this device.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setIsLocating(false);
      },
      () => {
        setError('Could not retrieve GPS coordinates. You can still register without GPS.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const buildVaygoPreferences = () => ({
    ...(vehicleType === 'truck' ? { truckSubType } : {}),
    serviceScope,
    ...(vehicleType === 'tata_ace'
      ? {
          helperConfig: withHelper
            ? { withHelper: true, maxHelpers, serviceType: helperServiceType }
            : { withHelper: false, maxHelpers: 0 },
        }
      : {}),
    packersMoversEnabled,
    ...(packersMoversEnabled ? { packersMoversScope } : {}),
  });

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }

    if (tab === 'register') {
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Enter a valid email address.');
        return;
      }
      if (role === 'user' && !email.trim()) {
        setError('Email address is required.');
        return;
      }
      if (role === 'partner') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        if (vehicleModel.trim().length < 2) {
          setError('Enter vehicle make & model (e.g., Tata Ace Gold, Piaggio Ape).');
          return;
        }
        if (plateNumber.trim().length < 3) {
          setError('Vehicle registration number is required.');
          return;
        }
        if (drivingLicenseNumber.trim().length < 4) {
          setError('Driving license number is required.');
          return;
        }
        if (!city.trim() || !stateName.trim() || pincode.trim().length !== 6) {
          setError('City, state, and a valid 6-digit pincode are required.');
          return;
        }
      }
    }

    setLoading(true);
    try {
      // Skip OTP for VayGo partner registration — save directly to delivery_partners (same as Become a Partner)
      if (tab === 'register' && role === 'partner') {
        const res = await vaygoAuthService.registerPartner({
          phone: digits,
          name: name.trim(),
          email: email.trim() || undefined,
          password,
          vehicleType,
          vehicleModel: vehicleModel.trim(),
          plateNumber: plateNumber.trim().toUpperCase(),
          drivingLicenseNumber: drivingLicenseNumber.trim().toUpperCase(),
          commercialPermitNumber: commercialPermitNumber.trim()
            ? commercialPermitNumber.trim().toUpperCase()
            : undefined,
          city: city.trim(),
          state: stateName.trim(),
          pincode: pincode.trim(),
          servicePincodes: servicePincodes.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
          vaygoPreferences: buildVaygoPreferences(),
        });
        setUser(res.data);
        navigate('/profile');
        return;
      }

      const res = await vaygoAuthService.requestOtp({
        phone: digits,
        role,
        mode: tab,
        name: name.trim(),
        email: email.trim() || undefined,
      });
      setDemoHint(res.data.demoHint);
      setStep('otp');
      setCountdown(30);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tab === 'register' && role === 'partner'
            ? 'Partner registration failed. Please review your details.'
            : 'Could not request simulated OTP.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const digits = phone.replace(/\D/g, '').slice(-10);

    try {
      const res = await vaygoAuthService.verifyOtp({
        phone: digits,
        otp,
        role,
        mode: tab,
        name: name.trim(),
        email: email.trim() || undefined,
        password: role === 'partner' && tab === 'register' ? password : undefined,
        vehicleType: role === 'partner' ? vehicleType : undefined,
        lat: coords?.lat,
        lng: coords?.lng,
        vehicleModel: role === 'partner' ? vehicleModel.trim() : undefined,
        plateNumber: role === 'partner' ? plateNumber.trim().toUpperCase() : undefined,
        drivingLicenseNumber:
          role === 'partner' ? drivingLicenseNumber.trim().toUpperCase() : undefined,
        commercialPermitNumber:
          role === 'partner' && commercialPermitNumber.trim()
            ? commercialPermitNumber.trim().toUpperCase()
            : undefined,
        city: role === 'partner' ? city.trim() : undefined,
        state: role === 'partner' ? stateName.trim() : undefined,
        pincode: role === 'partner' ? pincode.trim() : undefined,
        servicePincodes: role === 'partner' ? servicePincodes.trim() : undefined,
        vaygoPreferences: role === 'partner' ? buildVaygoPreferences() : undefined,
      });
      setUser(res.data);
      navigate(role === 'partner' ? '/profile' : '/book');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid simulated OTP.');
    } finally {
      setLoading(false);
    }
  };

  const isPartnerRegister = tab === 'register' && role === 'partner';

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth={isPartnerRegister ? 'md' : 'sm'}>
        <Card sx={{ mt: 2, overflow: 'hidden', border: '1px solid #FECACA' }}>
          {/* Vaygo-carrier Red Logistics Portal Banner */}
          <Box
            sx={{
              background: 'linear-gradient(135deg, #991B1B 0%, #DC2626 100%)',
              color: '#FFFFFF',
              px: { xs: 2.5, sm: 4 },
              py: 2.5,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1.5,
            }}
          >
            <Box
              sx={{
                display: 'inline-flex',
                bgcolor: '#FFFFFF',
                px: 1.5,
                py: 0.6,
                borderRadius: 2,
              }}
            >
              <Box
                component="img"
                src="/vaygo-logo.png"
                alt="Vaygo-carrier"
                sx={{ height: 28, width: 'auto', maxWidth: 145, objectFit: 'contain', display: 'block' }}
              />
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Chip size="small" label="3W to 17ft Trucks" sx={{ bgcolor: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }} />
              <Chip size="small" label="E-Shopy B2B" sx={{ bgcolor: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }} />
            </Stack>
          </Box>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
              <Box>
                <Typography variant="h5" fontWeight={800}>
                  {isPartnerRegister
                    ? 'E-Shopy VayGo Partner Registration'
                    : tab === 'login'
                      ? 'Sign In to Vaygo-carrier'
                      : 'Join Vaygo-carrier'}
                </Typography>
                {isPartnerRegister && (
                  <Typography variant="caption" color="text.secondary">
                    Commercial goods transport — Auto (Mini 3W), Tata Ace (with helper options), and Trucks up to 22ft.
                  </Typography>
                )}
              </Box>
              <Chip
                size="small"
                icon={<ShieldAlert size={13} />}
                label="Simulated OTP"
                sx={{ bgcolor: '#FEF2F2', color: '#991B1B', '& .MuiChip-icon': { color: '#B91C1C' } }}
              />
            </Stack>

            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTab(v as 'login' | 'register');
                setStep('details');
                setError(null);
              }}
              variant="fullWidth"
              sx={{ mb: 2.5, borderBottom: '1px solid #E5E7EB' }}
            >
              <Tab value="login" label="Login" />
              <Tab value="register" label="Register" />
            </Tabs>

            {/* Single Unified Role Selector (Customer vs Be a Partner) */}
            <Box mb={2.5}>
              <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ mb: 0.75, display: 'block' }}>
                Account Role (Validated by Backend)
              </Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={role}
                onChange={(_, val) => {
                  if (val) {
                    setRole(val as UserRole);
                    setError(null);
                  }
                }}
              >
                <ToggleButton
                  value="user"
                  sx={{
                    fontWeight: 700,
                    '&.Mui-selected': { bgcolor: '#DC2626', color: '#FFFFFF', '&:hover': { bgcolor: '#B91C1C' } },
                  }}
                >
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <User size={15} />
                    <span>Customer</span>
                  </Stack>
                </ToggleButton>
                <ToggleButton
                  value="partner"
                  sx={{
                    fontWeight: 700,
                    '&.Mui-selected': { bgcolor: '#DC2626', color: '#FFFFFF', '&:hover': { bgcolor: '#B91C1C' } },
                  }}
                >
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Truck size={15} />
                    <span>Be a Partner / Driver</span>
                  </Stack>
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {step === 'details' ? (
              <Box component="form" onSubmit={handleRequestOtp}>
                <Stack spacing={2}>
                  {tab === 'register' && (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Full Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        fullWidth
                      />
                      <TextField
                        label={role === 'partner' ? 'Email (Optional)' : 'Email Address'}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required={role === 'user'}
                        fullWidth
                      />
                    </Stack>
                  )}

                  <Stack direction={{ xs: 'column', sm: isPartnerRegister ? 'row' : 'column' }} spacing={2}>
                    <TextField
                      label="10-Digit Mobile Number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      fullWidth
                      InputProps={{
                        startAdornment: (
                          <Box sx={{ mr: 1, display: 'flex', color: '#6B7280' }}>
                            <Phone size={16} />
                          </Box>
                        ),
                      }}
                    />

                    {isPartnerRegister && (
                      <TextField
                        label="Create Password (min 6 chars)"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        fullWidth
                      />
                    )}
                  </Stack>

                  {isPartnerRegister && (
                    <>
                      <Divider>
                        <Chip size="small" label="Vehicle & Service Scope (VayGo)" />
                      </Divider>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          select
                          fullWidth
                          label="Vehicle Type"
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value as VayGoPartnerVehicleType)}
                        >
                          {VAYGO_VEHICLE_OPTIONS.map((v) => (
                            <MenuItem key={v.value} value={v.value}>
                              {v.label}
                            </MenuItem>
                          ))}
                        </TextField>

                        {vehicleType === 'truck' && (
                          <TextField
                            select
                            fullWidth
                            label="Truck Size"
                            value={truckSubType}
                            onChange={(e) => setTruckSubType(e.target.value as VayGoTruckSubType)}
                          >
                            {TRUCK_SIZE_OPTIONS.map((t) => (
                              <MenuItem key={t.value} value={t.value}>
                                {t.label}
                              </MenuItem>
                            ))}
                          </TextField>
                        )}

                        <TextField
                          select
                          fullWidth
                          label="Service Scope"
                          value={serviceScope}
                          onChange={(e) => setServiceScope(e.target.value as ServiceAreaScope)}
                        >
                          <MenuItem value="within_city">Within City</MenuItem>
                          <MenuItem value="outstation">Outstation</MenuItem>
                          <MenuItem value="both">Both (City &amp; Outstation)</MenuItem>
                        </TextField>
                      </Stack>

                      {vehicleType === 'tata_ace' && (
                        <Box sx={{ p: 2, borderRadius: 2.5, bgcolor: '#FEF2F2', border: '1px solid #FECACA' }}>
                          <FormControlLabel
                            control={
                              <Switch
                                checked={withHelper}
                                onChange={(e) => setWithHelper(e.target.checked)}
                                color="secondary"
                              />
                            }
                            label="Provide Loading / Unloading Helpers"
                          />
                          {withHelper && (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} mt={1.5}>
                              <TextField
                                select
                                fullWidth
                                label="Max Helpers"
                                value={maxHelpers}
                                onChange={(e) => setMaxHelpers(Number(e.target.value))}
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <MenuItem key={n} value={n}>
                                    {n} {n === 1 ? 'Helper' : 'Helpers'}
                                  </MenuItem>
                                ))}
                              </TextField>
                              <TextField
                                select
                                fullWidth
                                label="Helper Service"
                                value={helperServiceType}
                                onChange={(e) => setHelperServiceType(e.target.value as HelperServiceType)}
                              >
                                <MenuItem value="loading">Loading Only</MenuItem>
                                <MenuItem value="unloading">Unloading Only</MenuItem>
                                <MenuItem value="both">Loading &amp; Unloading</MenuItem>
                              </TextField>
                            </Stack>
                          )}
                        </Box>
                      )}

                      <Box sx={{ p: 2, borderRadius: 2.5, bgcolor: '#F9FAFB', border: '1px solid #E5E7EB' }}>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={packersMoversEnabled}
                              onChange={(e) => setPackersMoversEnabled(e.target.checked)}
                              color="secondary"
                            />
                          }
                          label="Opt in for Packers & Movers Trips"
                        />
                        {packersMoversEnabled && (
                          <TextField
                            select
                            fullWidth
                            label="Packers & Movers Scope"
                            value={packersMoversScope}
                            onChange={(e) => setPackersMoversScope(e.target.value as PackersMoversScope)}
                            sx={{ mt: 1.5 }}
                          >
                            <MenuItem value="within_city">Within City</MenuItem>
                            <MenuItem value="between_city">Between Cities</MenuItem>
                            <MenuItem value="both">Both</MenuItem>
                          </TextField>
                        )}
                      </Box>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          fullWidth
                          label="Vehicle Make & Model"
                          placeholder="e.g., Tata Ace Gold, Piaggio Ape"
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          required
                        />
                        <TextField
                          fullWidth
                          label="Vehicle Registration Number"
                          placeholder="KA-02-C-8841"
                          value={plateNumber}
                          onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                          required
                        />
                      </Stack>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          fullWidth
                          label="Driving License Number"
                          value={drivingLicenseNumber}
                          onChange={(e) => setDrivingLicenseNumber(e.target.value.toUpperCase())}
                          required
                        />
                        <TextField
                          fullWidth
                          label="Commercial Permit Number (Optional)"
                          value={commercialPermitNumber}
                          onChange={(e) => setCommercialPermitNumber(e.target.value.toUpperCase())}
                        />
                      </Stack>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField fullWidth label="City" value={city} onChange={(e) => setCity(e.target.value)} required />
                        <TextField fullWidth label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} required />
                        <TextField
                          fullWidth
                          label="Pincode (6 digits)"
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          required
                        />
                      </Stack>

                      <TextField
                        fullWidth
                        label="Preferred Operating Pincodes (comma separated)"
                        placeholder="560001, 560034, 560100"
                        value={servicePincodes}
                        onChange={(e) => setServicePincodes(e.target.value)}
                      />

                      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<MapPin size={15} />}
                          onClick={handleCaptureGps}
                          disabled={isLocating}
                        >
                          {isLocating ? 'Capturing GPS...' : 'Capture GPS Location (Optional)'}
                        </Button>
                        {coords && (
                          <Typography variant="caption" color="success.main" fontWeight={700}>
                            Captured: {coords.lat}, {coords.lng}
                          </Typography>
                        )}
                      </Stack>
                    </>
                  )}

                  <Button type="submit" variant="contained" color="secondary" size="large" disabled={loading}>
                    {loading
                      ? isPartnerRegister
                        ? 'Registering Partner...'
                        : 'Sending Simulated OTP...'
                      : isPartnerRegister
                        ? 'Register as VayGo Partner'
                        : `Continue as ${role === 'partner' ? 'VayGo Partner' : 'Customer'}`}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleVerifyOtp} className="vaygo-animate-fade-up">
                <Stack spacing={2}>
                  <Alert severity="info">
                    Demo Mode ({role === 'partner' ? 'VayGo Partner' : 'Customer'}): No real SMS was sent to{' '}
                    <strong>{phone}</strong>. Enter <strong>{demoHint}</strong> (or any 4 digits).
                  </Alert>

                  <TextField
                    label="4-Digit Simulated OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="1234"
                    fullWidth
                    InputProps={{
                      startAdornment: (
                        <Box sx={{ mr: 1, display: 'flex', color: '#6B7280' }}>
                          <KeyRound size={16} />
                        </Box>
                      ),
                    }}
                  />

                  <Stack direction="row" spacing={1}>
                    <Button variant="outlined" size="small" onClick={() => setOtp(demoHint)}>
                      Autofill OTP ({demoHint})
                    </Button>
                    <Button variant="text" size="small" disabled={countdown > 0} onClick={() => setCountdown(30)}>
                      {countdown > 0 ? `Resend in ${countdown}s` : 'Resend Simulated OTP'}
                    </Button>
                  </Stack>

                  <Stack direction="row" spacing={1.5}>
                    <Button fullWidth variant="outlined" onClick={() => setStep('details')}>
                      Back
                    </Button>
                    <Button fullWidth type="submit" variant="contained" color="secondary" disabled={loading}>
                      {loading ? 'Verifying...' : 'Verify & Continue'}
                    </Button>
                  </Stack>
                </Stack>
              </Box>
            )}
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};
