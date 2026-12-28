import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { KeyRound, Phone, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router';
import { payzoService } from '@/services/payzoService';
import { usePayzoStore } from '@/store/usePayzoStore';

export const AuthPage: React.FC<{ defaultTab?: 'login' | 'register' }> = ({
  defaultTab = 'login',
}) => {
  const navigate = useNavigate();
  const { setUser } = usePayzoStore();

  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('9876543210');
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

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (tab === 'register' && (!name.trim() || !email.trim())) {
      setError('Name and email are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await payzoService.requestOtp(digits);
      setDemoHint(res.demoHint);
      setStep('otp');
      setCountdown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send simulated OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await payzoService.verifyOtp({
        phone: phone.replace(/\D/g, '').slice(-10),
        otp,
        name: tab === 'register' ? name : undefined,
        email: tab === 'register' ? email : undefined,
      });
      setUser(user);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid simulated OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth="sm">
        <Card sx={{ mt: 2 }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h5" fontWeight={800}>
                {tab === 'login' ? 'Sign In to Payzo' : 'Create Payzo Account'}
              </Typography>
              <Chip size="small" icon={<ShieldAlert size={13} />} label="Simulated OTP" sx={{ bgcolor: '#FFF7ED', color: '#C2410C' }} />
            </Stack>

            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTab(v as 'login' | 'register');
                setStep('details');
                setError(null);
              }}
              variant="fullWidth"
              sx={{ mb: 3, borderBottom: '1px solid #E2E8F0' }}
            >
              <Tab value="login" label="Login" />
              <Tab value="register" label="Register" />
            </Tabs>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {step === 'details' ? (
              <Box component="form" onSubmit={handleRequestOtp}>
                <Stack spacing={2}>
                  {tab === 'register' && (
                    <>
                      <TextField fullWidth label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
                      <TextField fullWidth label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    </>
                  )}
                  <TextField
                    fullWidth
                    label="10-Digit Mobile Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    InputProps={{ startAdornment: <Box sx={{ mr: 1, display: 'flex' }}><Phone size={16} /></Box> }}
                  />
                  <Button type="submit" variant="contained" color="secondary" size="large" disabled={loading}>
                    {loading ? 'Sending Simulated OTP...' : 'Send Simulated OTP'}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={handleVerifyOtp}>
                <Stack spacing={2}>
                  <Alert severity="info">
                    Demo Mode: Enter <strong>{demoHint}</strong> (or any 4 digits).
                  </Alert>
                  <TextField
                    fullWidth
                    label="4-Digit Simulated OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    InputProps={{ startAdornment: <Box sx={{ mr: 1, display: 'flex' }}><KeyRound size={16} /></Box> }}
                  />
                  <Stack direction="row" spacing={1}>
                    <Button variant="outlined" size="small" onClick={() => setOtp(demoHint)}>Autofill ({demoHint})</Button>
                    <Button variant="text" size="small" disabled={countdown > 0} onClick={() => setCountdown(30)}>
                      {countdown > 0 ? `Resend in ${countdown}s` : 'Resend'}
                    </Button>
                  </Stack>
                  <Stack direction="row" spacing={1.5}>
                    <Button fullWidth variant="outlined" onClick={() => setStep('details')}>Back</Button>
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
