import React, { useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { MapPin, Plus, Save, Trash2, Truck } from 'lucide-react';
import { Link as RouterLink } from 'react-router';
import { StateFeedback } from '@/components/common/StateFeedback';
import { CARRIER_LOCATIONS } from '@/data/locations';
import { useAuthStore } from '@/store/useAuthStore';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile, addSavedAddress, removeSavedAddress } = useAuthStore();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredPayment, setPreferredPayment] = useState(user?.preferredPayment ?? 'upi');
  const [savedNotice, setSavedNotice] = useState(false);

  const [addrLabel, setAddrLabel] = useState<'Warehouse' | 'Home' | 'Office' | 'Other'>('Warehouse');
  const [addrLocId, setAddrLocId] = useState(CARRIER_LOCATIONS[0].id);

  if (!user) {
    return (
      <Box className="vaygo-page-shell">
        <Container maxWidth="sm">
          <StateFeedback
            type="empty"
            title="You are signed out"
            description="Sign in as a Customer or Partner to view and manage your profile."
          />
          <Box textAlign="center" mt={2}>
            <Button component={RouterLink} to="/login" variant="contained" color="secondary">
              Go to Login
            </Button>
          </Box>
        </Container>
      </Box>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name, email, phone, preferredPayment });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleAddAddress = () => {
    const loc = CARRIER_LOCATIONS.find((l) => l.id === addrLocId);
    if (!loc) return;
    addSavedAddress({
      id: `va-${Date.now()}`,
      label: addrLabel,
      locationId: loc.id,
      address: loc.address,
    });
  };

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="md">
        <Typography variant="h4" fontWeight={800} mb={3}>
          {user.role === 'partner' ? 'Partner Profile' : 'Customer Profile'}
        </Typography>

        <Stack spacing={3}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack direction="row" spacing={2} alignItems="center" mb={3} flexWrap="wrap">
                <Avatar sx={{ width: 56, height: 56, bgcolor: '#111827', color: '#DC2626', fontSize: 22 }}>
                  {user.name.charAt(0).toUpperCase()}
                </Avatar>
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="h6">{user.name}</Typography>
                    <Chip
                      size="small"
                      label={user.role === 'partner' ? 'Partner / Driver' : 'Customer'}
                      sx={{ bgcolor: '#FEF2F2', color: '#991B1B' }}
                    />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    Demo account since {user.memberSince}
                  </Typography>
                </Box>
              </Stack>

              {user.role === 'partner' && user.partnerDetails && (
                <Alert icon={<Truck size={18} />} severity="info" sx={{ mb: 2.5 }}>
                  <Typography variant="body2">
                    <strong>Partner Vehicle:</strong> {user.partnerDetails.vehicleType} ({user.partnerDetails.vehicleModel}) · Plate:{' '}
                    <strong>{user.partnerDetails.plateNumber}</strong> · DL: {user.partnerDetails.drivingLicenseNumber}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                    Base: {user.partnerDetails.city}, {user.partnerDetails.state} ({user.partnerDetails.pincode}) · Operating Pincodes:{' '}
                    {user.partnerDetails.servicePincodes} · Status: {user.partnerDetails.licenseStatus}
                  </Typography>
                </Alert>
              )}

              {savedNotice && <Alert severity="success" sx={{ mb: 2 }}>Profile updated locally.</Alert>}

              <Box component="form" onSubmit={handleSave}>
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
                    <TextField fullWidth label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField fullWidth label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                    <TextField
                      fullWidth
                      select
                      label="Preferred Payment (Simulated)"
                      value={preferredPayment}
                      onChange={(e) => setPreferredPayment(e.target.value as 'upi' | 'card' | 'wallet' | 'cash')}
                    >
                      <MenuItem value="upi">UPI</MenuItem>
                      <MenuItem value="card">Card</MenuItem>
                      <MenuItem value="wallet">VaygoWallet</MenuItem>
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
              <Typography variant="h6" mb={2}>Saved Warehouses &amp; Addresses</Typography>
              <Stack spacing={1.25} mb={2.5}>
                {user.savedAddresses.map((addr) => (
                  <Stack key={addr.id} direction="row" justifyContent="space-between" alignItems="center" sx={{ p: 1.5, border: '1px solid #E5E7EB', borderRadius: 2 }}>
                    <Stack direction="row" spacing={1.5} alignItems="center">
                      <MapPin size={18} color="#B91C1C" />
                      <Box>
                        <Typography variant="subtitle2" fontWeight={700}>{addr.label}</Typography>
                        <Typography variant="caption" color="text.secondary">{addr.address}</Typography>
                      </Box>
                    </Stack>
                    <IconButton aria-label="Remove address" onClick={() => removeSavedAddress(addr.id)} size="small">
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
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value as typeof addrLabel)}
                  sx={{ minWidth: 130 }}
                >
                  <MenuItem value="Warehouse">Warehouse</MenuItem>
                  <MenuItem value="Home">Home</MenuItem>
                  <MenuItem value="Office">Office</MenuItem>
                  <MenuItem value="Other">Other</MenuItem>
                </TextField>
                <TextField select size="small" fullWidth label="Hub Location" value={addrLocId} onChange={(e) => setAddrLocId(e.target.value)}>
                  {CARRIER_LOCATIONS.map((loc) => (
                    <MenuItem key={loc.id} value={loc.id}>{loc.name} — {loc.area}</MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" startIcon={<Plus size={16} />} onClick={handleAddAddress}>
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
