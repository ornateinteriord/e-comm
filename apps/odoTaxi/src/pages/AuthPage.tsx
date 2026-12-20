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
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { Car, KeyRound, MapPin, Phone, ShieldAlert, User } from 'lucide-react';
import { useNavigate } from 'react-router';
import { authService } from '@/services/mockAuthService';
import { useAuthStore } from '@/store/useAuthStore';
import { TaxiPartnerVehicleType, UserRole } from '@/types/auth';

const TAXI_VEHICLE_OPTIONS: Array<{ value: TaxiPartnerVehicleType; label: string }> = [
  { value: 'auto', label: 'Auto Rickshaw' },
  { value: 'bike_taxi', label: 'Bike Taxi' },
  { value: 'hatchback', label: 'Cab — Hatchback (Mini)' },
  { value: 'sedan', label: 'Cab — Sedan (Prime)' },
  { value: 'suv', label: 'Cab — SUV (6–7 Seater)' },
  { value: 'luxury', label: 'Cab — Executive / Luxury' },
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

  // ODOO Taxi Partner fields (matching /partners?type=taxi)
  const [vehicleType, setVehicleType] = useState<TaxiPartnerVehicleType>('sedan');
  const [vehicleModel, setVehicleModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [commercialPermitNumber, setCommercialPermitNumber] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [serviceAreas, setServiceAreas] = useState('');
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
        setError('Could not retrieve GPS coordinates. You can still submit without GPS.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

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
        setError('Please enter a valid email address.');
        return;
      }
      if (role === 'partner') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          return;
        }
        if (vehicleModel.trim().length < 2) {
          setError('Enter vehicle make & model (e.g., Swift Dzire, Bajaj RE).');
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
      // Skip OTP for ODOO Taxi partner registration — save directly to taxi_partners (same as Become a Partner)
      if (tab === 'register' && role === 'partner') {
        const profile = await authService.registerPartner({
          name: name.trim(),
          phone: digits,
          email: email.trim() || undefined,
          password,
          role,
          mode: tab,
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
          serviceAreas: serviceAreas.trim(),
          lat: coords?.lat,
          lng: coords?.lng,
        });
        setUser(profile);
        navigate('/profile');
        return;
      }

      const res = await authService.requestOtp(
        tab === 'register'
          ? {
              name: name.trim(),
              phone: digits,
              email: email.trim() || undefined,
              role,
              mode: tab,
            }
          : { phone: digits, role, mode: tab },
      );
      setDemoHint(res.demoHint);
      setStep('otp');
      setCountdown(30);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tab === 'register' && role === 'partner'
            ? 'Partner registration failed. Please review your details.'
            : 'Could not initiate simulated OTP.',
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
      const profile = await authService.verifyOtp(
        {
          phone: digits,
          otp,
          role,
          mode: tab,
          name: name.trim(),
          email: email.trim() || undefined,
          vehicleType: role === 'partner' ? vehicleType : undefined,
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
          serviceAreas: role === 'partner' ? serviceAreas.trim() : undefined,
        },
        tab === 'register' ? { name, email } : undefined,
      );
      setUser(profile);
      navigate(role === 'partner' ? '/profile' : '/book');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid simulated OTP.');
    } finally {
      setLoading(false);
    }
  };

  const isPartnerRegister = tab === 'register' && role === 'partner';

  return (
    <Box className="odo-page-shell">
      <Container maxWidth={isPartnerRegister ? 'md' : 'sm'}>
        <Card sx={{ mt: 2 }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
              <Box>
                <Typography variant="h5" fontWeight={800}>
                  {isPartnerRegister
                    ? 'ODOO Taxi Partner Registration'
                    : tab === 'login'
                      ? 'Welcome Back'
                      : 'Create ODOO TAXI Account'}
                </Typography>
                {isPartnerRegister && (
                  <Typography variant="caption" color="text.secondary">
                    Join the ODOO Taxi passenger fleet for city cab rides, airport drops, and auto trips.
                  </Typography>
                )}
              </Box>
              <Chip
                size="small"
                icon={<ShieldAlert size={13} />}
                label="Simulated OTP"
                sx={{ bgcolor: '#FFF4E6', color: '#9A3412' }}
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
                    '&.Mui-selected': { bgcolor: '#0B0D0E', color: '#FF8509', '&:hover': { bgcolor: '#24292F' } },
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
                    '&.Mui-selected': { bgcolor: '#0B0D0E', color: '#FF8509', '&:hover': { bgcolor: '#24292F' } },
                  }}
                >
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Car size={15} />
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
                        <Chip size="small" label="Vehicle & Permit Details (ODOO Taxi)" />
                      </Divider>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          select
                          fullWidth
                          label="Vehicle Type"
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value as TaxiPartnerVehicleType)}
                        >
                          {TAXI_VEHICLE_OPTIONS.map((v) => (
                            <MenuItem key={v.value} value={v.value}>
                              {v.label}
                            </MenuItem>
                          ))}
                        </TextField>

                        <TextField
                          fullWidth
                          label="Vehicle Make & Model"
                          placeholder="e.g., Swift Dzire, Bajaj RE"
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          required
                        />
                      </Stack>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          fullWidth
                          label="Vehicle Registration Number"
                          placeholder="KA-03-MZ-4821"
                          value={plateNumber}
                          onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                          required
                        />
                        <TextField
                          fullWidth
                          label="Driving License Number"
                          value={drivingLicenseNumber}
                          onChange={(e) => setDrivingLicenseNumber(e.target.value.toUpperCase())}
                          required
                        />
                      </Stack>

                      <TextField
                        fullWidth
                        label="Commercial Permit Number (Optional)"
                        value={commercialPermitNumber}
                        onChange={(e) => setCommercialPermitNumber(e.target.value.toUpperCase())}
                      />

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
                        label="Operating City Zones / Hubs (comma separated)"
                        placeholder="Airport, MG Road, Indiranagar, Electronic City"
                        value={serviceAreas}
                        onChange={(e) => setServiceAreas(e.target.value)}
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

                  <Button
                    type="submit"
                    variant="contained"
                    color="secondary"
                    size="large"
                    disabled={loading}
                  >
                    {loading
                      ? isPartnerRegister
                        ? 'Registering Partner...'
                        : 'Sending Simulated OTP...'
                      : isPartnerRegister
                        ? 'Register as ODOO Taxi Partner'
                        : `Continue as ${role === 'partner' ? 'ODOO Taxi Partner' : 'Customer'}`}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleVerifyOtp} className="odo-animate-fade-up">
                <Stack spacing={2}>
                  <Alert severity="info">
                    Demo Mode ({role === 'partner' ? 'ODOO Taxi Partner' : 'Customer'}): No real SMS was sent to{' '}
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
                    <Button variant="outlined" onClick={() => setOtp(demoHint)} size="small">
                      Fill Demo OTP ({demoHint})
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
