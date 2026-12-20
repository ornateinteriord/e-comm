import React, { useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { MapPin, Plus, Save, Trash2 } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { StateFeedback } from '@/components/common/StateFeedback';
import { MOCK_LOCATIONS } from '@/data/locations';
import { useAuthStore } from '@/store/useAuthStore';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile, addSavedPlace, removeSavedPlace } = useAuthStore();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredPayment, setPreferredPayment] = useState(user?.preferredPayment ?? 'upi');
  const [savedNotice, setSavedNotice] = useState(false);

  const [placeLabel, setPlaceLabel] = useState<'Home' | 'Work' | 'Other'>('Other');
  const [placeLocId, setPlaceLocId] = useState(MOCK_LOCATIONS[0].id);

  if (!user) {
    return (
      <Box className="odo-page-shell">
        <Container maxWidth="sm">
          <StateFeedback
            type="empty"
            title="You are signed out"
            description="Sign in with the simulated OTP flow to view and edit your customer profile."
            actionLabel="Go to Login"
            onAction={() => undefined}
          />
          <Box textAlign="center" mt={2}>
            <Button component={RouterLink} to="/auth" variant="contained" color="secondary">
              Login / Register
            </Button>
          </Box>
        </Container>
      </Box>
    );
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name, email, phone, preferredPayment });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddPlace = () => {
    const loc = MOCK_LOCATIONS.find((l) => l.id === placeLocId);
    if (!loc) return;
    addSavedPlace({
      id: `sp-${Date.now()}`,
      label: placeLabel,
      locationId: loc.id,
      address: loc.address,
    });
  };

  return (
    <Box className="odo-page-shell">
      <Container maxWidth="md">
        <Typography variant="h4" fontWeight={800} mb={3}>
          Customer Profile
        </Typography>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={2} alignItems="center" mb={3}>
                <Avatar sx={{ width: 56, height: 56, bgcolor: '#0B0D0E', color: '#FF8509', fontSize: 22 }}>
                  {user.name.charAt(0).toUpperCase()}
                </Avatar>
                <Box>
                  <Typography variant="h6">{user.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {user.role === 'partner' ? 'ODOO Taxi Partner' : 'Customer'} · Demo member since {user.memberSince}
                  </Typography>
                </Box>
              </Stack>

              {user.role === 'partner' && user.partnerDetails && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  <Typography variant="body2">
                    <strong>Partner Vehicle:</strong> {user.partnerDetails.vehicleType} ({user.partnerDetails.vehicleModel}) · Plate:{' '}
                    <strong>{user.partnerDetails.plateNumber}</strong> · DL: {user.partnerDetails.drivingLicenseNumber}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                    Base: {user.partnerDetails.city}, {user.partnerDetails.state} ({user.partnerDetails.pincode}) · Zones:{' '}
                    {user.partnerDetails.serviceAreas} · Status: {user.partnerDetails.licenseStatus}
                  </Typography>
                </Alert>
              )}

              {savedNotice && (
                <Alert severity="success" sx={{ mb: 2 }}>
                  Profile updated locally in your browser.
                </Alert>
              )}

              <Box component="form" onSubmit={handleSaveProfile}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      fullWidth
                      label="Full Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                    <TextField
                      fullWidth
                      label="Phone Number"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </Stack>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField
                      fullWidth
                      label="Email Address"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                    <TextField
                      fullWidth
                      select
                      label="Preferred Payment (Simulated)"
                      value={preferredPayment}
                      onChange={(e) =>
                        setPreferredPayment(e.target.value as 'upi' | 'card' | 'wallet' | 'cash')
                      }
                    >
                      <MenuItem value="upi">UPI</MenuItem>
                      <MenuItem value="card">Card</MenuItem>
                      <MenuItem value="wallet">OdoWallet</MenuItem>
                      <MenuItem value="cash">Cash</MenuItem>
                    </TextField>
                  </Stack>

                  <Box>
                    <Button type="submit" variant="contained" color="secondary" startIcon={<Save size={16} />}>
                      Save Changes
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" mb={2}>
                Saved Places
              </Typography>
              <Stack spacing={1.25} mb={2.5}>
                {user.savedPlaces.map((place) => (
                  <Stack
                    key={place.id}
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ p: 1.5, border: '1px solid #E5E7EB', borderRadius: 2 }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <MapPin size={18} color="#E67300" />
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>
                          {place.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {place.address}
                        </Typography>
                      </Box>
                    </Stack>
                    <IconButton aria-label="Remove saved place" onClick={() => removeSavedPlace(place.id)} size="small">
                      <Trash2 size={16} />
                    </IconButton>
                  </Stack>
                ))}
              </Stack>

              <Divider sx={{ mb: 2 }} />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField
                  select
                  size="small"
                  label="Label"
                  value={placeLabel}
                  onChange={(e) => setPlaceLabel(e.target.value as 'Home' | 'Work' | 'Other')}
                  sx={{ minWidth: 120 }}
                >
                  <MenuItem value="Home">Home</MenuItem>
                  <MenuItem value="Work">Work</MenuItem>
                  <MenuItem value="Other">Other</MenuItem>
                </TextField>
                <TextField
                  select
                  size="small"
                  fullWidth
                  label="City Hub"
                  value={placeLocId}
                  onChange={(e) => setPlaceLocId(e.target.value)}
                >
                  {MOCK_LOCATIONS.map((loc) => (
                    <MenuItem key={loc.id} value={loc.id}>
                      {loc.name} — {loc.area}
                    </MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" startIcon={<Plus size={16} />} onClick={handleAddPlace}>
                  Add
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Container>
    </Box>
  );
};
