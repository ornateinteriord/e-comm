import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { Eye, EyeOff, KeyRound, Mail, Phone, User, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { getApiErrorMessage } from '@/api/httpClient';
import { payzoApi } from '@/api/payzoApi';
import { useAuthStore } from '@/store/useAuthStore';

export const AuthPage: React.FC<{ defaultTab?: 'login' | 'register' }> = ({
  defaultTab = 'login',
}) => {
  const navigate = useNavigate();
  const { setSession } = useAuthStore();

  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPwd, setShowPwd] = useState(false);

  // Native Login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Native Register
  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');

  // Login with E-Shopy Dialog
  const [eshopyOpen, setEshopyOpen] = useState(false);
  const [eshopyId, setEshopyId] = useState('');
  const [eshopyPwd, setEshopyPwd] = useState('');
  const [showEshopyPwd, setShowEshopyPwd] = useState(false);
  const [eshopyLoading, setEshopyLoading] = useState(false);
  const [eshopyError, setEshopyError] = useState<string | null>(null);

  useEffect(() => {
    setTab(defaultTab);
    setError(null);
  }, [defaultTab]);

  const handleNativeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (tab === 'login') {
        const res = await payzoApi.login({
          identifier: identifier.trim(),
          password,
        });
        setSession(res);
        navigate('/', { replace: true });
      } else {
        const cleanPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        if (cleanPhone.length !== 10) {
          setError('Enter a valid 10-digit mobile number.');
          setLoading(false);
          return;
        }
        const res = await payzoApi.register({
          name: name.trim(),
          mobileNumber: cleanPhone,
          email: email.trim() || undefined,
          password,
        });
        setSession(res);
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Authentication failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleLoginWithEshopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setEshopyError(null);
    if (!eshopyId.trim() || !eshopyPwd) {
      setEshopyError('Enter your E-Shopy mobile/email and password.');
      return;
    }
    setEshopyLoading(true);
    try {
      const res = await payzoApi.loginWithEshopy({
        identifier: eshopyId.trim(),
        password: eshopyPwd,
      });
      setSession(res);
      setEshopyOpen(false);
      navigate('/', { replace: true });
    } catch (err) {
      setEshopyError(getApiErrorMessage(err, 'Unable to sign in with E-Shopy account.'));
    } finally {
      setEshopyLoading(false);
    }
  };

  return (
    <Box className="payzo-page-shell">
      <Container maxWidth="xs">
        <Card sx={{ mt: 2 }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Box textAlign="center" mb={2}>
              <Box
                component="img"
                src="/payzo-logo.png"
                alt="Payzo"
                sx={{
                  height: 44,
                  width: 'auto',
                  maxWidth: 195,
                  objectFit: 'contain',
                  mx: 'auto',
                  mb: 1.25,
                  display: 'block',
                }}
              />
              <Typography variant="h5" fontWeight={800}>
                {tab === 'login' ? 'Sign In to Payzo' : 'Create Payzo Account'}
              </Typography>
              <Typography variant="body2" color="text.secondary" mt={0.5}>
                Instant mobile recharges, BBPS utility bills &amp; Payzo Wallet.
              </Typography>
            </Box>

            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTab(v as 'login' | 'register');
                setError(null);
              }}
              variant="fullWidth"
              sx={{ mb: 2.5, borderBottom: '1px solid #E2E8F0' }}
            >
              <Tab value="login" label="Login" />
              <Tab value="register" label="Register" />
            </Tabs>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={handleNativeSubmit}>
              <Stack spacing={2}>
                {tab === 'login' ? (
                  <>
                    <TextField
                      fullWidth
                      required
                      label="Mobile Number / Email / Payzo ID"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Phone size={16} />
                          </InputAdornment>
                        ),
                      }}
                    />
                    <TextField
                      fullWidth
                      required
                      type={showPwd ? 'text' : 'password'}
                      label="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <KeyRound size={16} />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton size="small" onClick={() => setShowPwd((p) => !p)}>
                              {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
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
                      color="secondary"
                      disabled={loading}
                      sx={{ py: 1.35, fontWeight: 800 }}
                    >
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}
                    </Button>

                    <Divider>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>
                        OR
                      </Typography>
                    </Divider>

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
                      onClick={() => {
                        setEshopyError(null);
                        setEshopyOpen(true);
                      }}
                      sx={{
                        py: 1.2,
                        fontWeight: 800,
                        borderRadius: '8px',
                        borderColor: '#E5E7EB',
                        color: '#172B30',
                        bgcolor: '#FFFFFF',
                        '&:hover': {
                          borderColor: '#FF7900',
                          bgcolor: 'rgba(255, 121, 0, 0.06)',
                        },
                      }}
                    >
                      Login with E-Shopy Account
                    </Button>
                  </>
                ) : (
                  <>
                    <TextField
                      fullWidth
                      required
                      label="Full Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <User size={16} />
                          </InputAdornment>
                        ),
                      }}
                    />
                    <TextField
                      fullWidth
                      required
                      label="10-Digit Mobile Number"
                      value={mobileNumber}
                      onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      InputProps={{
                        startAdornment: <InputAdornment position="start">+91</InputAdornment>,
                      }}
                    />
                    <TextField
                      fullWidth
                      label="Email (optional)"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Mail size={16} />
                          </InputAdornment>
                        ),
                      }}
                    />
                    <TextField
                      fullWidth
                      required
                      type={showPwd ? 'text' : 'password'}
                      label="Password (min 6 characters)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton size="small" onClick={() => setShowPwd((p) => !p)}>
                              {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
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
                      color="secondary"
                      disabled={loading}
                      sx={{ py: 1.35, fontWeight: 800 }}
                    >
                      {loading ? <CircularProgress size={22} color="inherit" /> : 'Create Payzo Account'}
                    </Button>
                  </>
                )}
              </Stack>
            </Box>
          </CardContent>
        </Card>
      </Container>

      {/* Login with E-Shopy Modal (mirrors VayGo & ODOO Taxi) */}
      <Dialog open={eshopyOpen} onClose={() => setEshopyOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Box
              component="img"
              src="/eshopy-favicon.png"
              alt="E-Shopy"
              sx={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'contain' }}
            />
            <Typography variant="subtitle1" fontWeight={800} color="#172B30">
              Login with E-Shopy
            </Typography>
          </Stack>
          <IconButton size="small" onClick={() => setEshopyOpen(false)} aria-label="Close">
            <X size={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5, mt: 0.5 }}>
            <Box
              component="img"
              src="/eshopy-logo.svg"
              alt="E-Shopy"
              sx={{ height: 40, width: 'auto', maxWidth: 180, objectFit: 'contain' }}
            />
          </Box>
          <Typography variant="body2" textAlign="center" color="text.secondary" mb={2}>
            Sign in with your E-Shopy credentials. Your profile details will sync into your Payzo account automatically.
          </Typography>

          {eshopyError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {eshopyError}
            </Alert>
          )}

          <Box component="form" onSubmit={handleLoginWithEshopy}>
            <Stack spacing={2} pb={1}>
              <TextField
                fullWidth
                required
                label="E-Shopy Mobile / Email / ID"
                value={eshopyId}
                onChange={(e) => {
                  setEshopyId(e.target.value);
                  if (eshopyError) setEshopyError(null);
                }}
                autoComplete="username"
              />
              <TextField
                fullWidth
                required
                type={showEshopyPwd ? 'text' : 'password'}
                label="E-Shopy Password"
                value={eshopyPwd}
                onChange={(e) => {
                  setEshopyPwd(e.target.value);
                  if (eshopyError) setEshopyError(null);
                }}
                autoComplete="current-password"
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setShowEshopyPwd((p) => !p)}>
                        {showEshopyPwd ? <EyeOff size={16} /> : <Eye size={16} />}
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
                disabled={eshopyLoading}
                sx={{
                  py: 1.35,
                  fontWeight: 800,
                  bgcolor: '#FF7900',
                  '&:hover': { bgcolor: '#E85D04' },
                }}
              >
                {eshopyLoading ? (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <CircularProgress size={18} color="inherit" />
                    <span>Signing in…</span>
                  </Stack>
                ) : (
                  'Continue with E-Shopy'
                )}
              </Button>
            </Stack>
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
};
