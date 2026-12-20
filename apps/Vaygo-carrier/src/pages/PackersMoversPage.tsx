import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { Package, Sparkles } from 'lucide-react';
import { CITIES } from '@/data/locations';
import { vaygoBookingService } from '@/services/bookingService';
import { PackersQuoteResponse } from '@/types/booking';

export const PackersMoversPage: React.FC = () => {
  const [city, setCity] = useState(CITIES[0]);
  const [moveSize, setMoveSize] = useState<'1BHK' | '2BHK' | '3BHK' | 'Villa' | 'Office'>('2BHK');
  const [pickupFloor, setPickupFloor] = useState(1);
  const [dropFloor, setDropFloor] = useState(2);
  const [hasLiftPickup, setHasLiftPickup] = useState(true);
  const [hasLiftDrop, setHasLiftDrop] = useState(true);
  const [packingTier, setPackingTier] = useState<'standard' | 'premium'>('standard');
  const [moveDate, setMoveDate] = useState('');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<PackersQuoteResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setError('Enter a valid 10-digit contact number.');
      return;
    }

    setLoading(true);
    try {
      const res = await vaygoBookingService.requestPackersQuote({
        city,
        moveSize,
        pickupFloor,
        dropFloor,
        hasLiftPickup,
        hasLiftDrop,
        packingTier,
        moveDate,
        phone,
      });
      setQuote(res.data);
    } catch {
      setError('Could not calculate Packers & Movers quote.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="md">
        <Typography variant="h3" fontWeight={800} mb={1}>
          Packers &amp; <span className="vaygo-red-highlight">Movers</span>
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={3}>
          Get an instant simulated relocation estimate for homes and offices.
        </Typography>

        <Card>
          <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {quote && (
              <Alert severity="success" icon={<Sparkles size={18} />} sx={{ mb: 3 }}>
                <Typography variant="subtitle2" fontWeight={800}>
                  Quote #{quote.quoteId}: ₹{quote.estimatedMin.toLocaleString()} – ₹{quote.estimatedMax.toLocaleString()} (Simulated)
                </Typography>
                <Typography variant="body2">
                  Recommended: {quote.recommendedTruck} · Crew Size: {quote.assignedCrewSize} helpers. {quote.message}
                </Typography>
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit}>
              <Stack spacing={2.25}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField select fullWidth label="City" value={city} onChange={(e) => setCity(e.target.value)}>
                    {CITIES.map((c) => (
                      <MenuItem key={c} value={c}>{c}</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    fullWidth
                    label="Move Size"
                    value={moveSize}
                    onChange={(e) => setMoveSize(e.target.value as typeof moveSize)}
                  >
                    {['1BHK', '2BHK', '3BHK', 'Villa', 'Office'].map((s) => (
                      <MenuItem key={s} value={s}>{s}</MenuItem>
                    ))}
                  </TextField>
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Pickup Floor"
                    value={pickupFloor}
                    onChange={(e) => setPickupFloor(Math.max(0, Number(e.target.value) || 0))}
                    inputProps={{ min: 0, max: 40 }}
                  />
                  <TextField
                    fullWidth
                    type="number"
                    label="Drop Floor"
                    value={dropFloor}
                    onChange={(e) => setDropFloor(Math.max(0, Number(e.target.value) || 0))}
                    inputProps={{ min: 0, max: 40 }}
                  />
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <FormControlLabel
                    control={<Switch checked={hasLiftPickup} onChange={(e) => setHasLiftPickup(e.target.checked)} color="secondary" />}
                    label="Service Lift at Pickup"
                  />
                  <FormControlLabel
                    control={<Switch checked={hasLiftDrop} onChange={(e) => setHasLiftDrop(e.target.checked)} color="secondary" />}
                    label="Service Lift at Drop"
                  />
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField
                    select
                    fullWidth
                    label="Packing Tier"
                    value={packingTier}
                    onChange={(e) => setPackingTier(e.target.value as 'standard' | 'premium')}
                  >
                    <MenuItem value="standard">Standard (Cartons &amp; Tape)</MenuItem>
                    <MenuItem value="premium">Premium (Bubble Wrap + Foam + Insurance Sim)</MenuItem>
                  </TextField>
                  <TextField
                    fullWidth
                    type="date"
                    label="Preferred Move Date"
                    value={moveDate}
                    onChange={(e) => setMoveDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                  />
                </Stack>

                <TextField
                  fullWidth
                  label="Contact Phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />

                <Box>
                  <Button
                    type="submit"
                    variant="contained"
                    color="secondary"
                    size="large"
                    startIcon={<Package size={18} />}
                    disabled={loading}
                  >
                    {loading ? 'Calculating Estimate...' : 'Get Simulated Shifting Quote'}
                  </Button>
                </Box>
              </Stack>
            </Box>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};
