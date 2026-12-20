import React from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowRight,
  Box as BoxIcon,
  Building2,
  MapPin,
  Navigation,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { CITIES } from '@/data/locations';
import { CARRIER_VEHICLES } from '@/data/vehicles';
import { useBookingStore } from '@/store/useBookingStore';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { selectedCity, setSelectedCity, setServiceType, setSelectedVehicleId } = useBookingStore();

  const handleQuickTile = (
    route: string,
    service: 'intracity' | 'intercity' | 'packers',
    vehicleId?: 'three_wheeler' | 'mini_truck',
  ) => {
    setServiceType(service);
    if (vehicleId) setSelectedVehicleId(vehicleId);
    navigate(route);
  };

  return (
    <Box>
      {/* Red & White Logistics Hero + Floating Service Selector Card */}
      <Box
        sx={{
          background: 'linear-gradient(135deg, #991B1B 0%, #DC2626 55%, #EF4444 100%)',
          color: '#FFFFFF',
          py: { xs: 5, md: 8 },
        }}
      >
        <Container maxWidth="lg">
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1.15fr 0.85fr' },
              gap: 4,
              alignItems: 'center',
            }}
          >
            <Stack spacing={2.5}>
              <Chip
                size="small"
                icon={<Sparkles size={14} />}
                label="Vaygo-carrier · E-Shopy Logistics Partner (Demo)"
                sx={{
                  alignSelf: 'flex-start',
                  bgcolor: 'rgba(255, 255, 255, 0.16)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255, 255, 255, 0.35)',
                  '& .MuiChip-icon': { color: '#FFFFFF' },
                }}
              />

              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '2rem', md: '3rem' }, lineHeight: 1.12, letterSpacing: '-0.03em' }}
              >
                Delivery hai? <span style={{ color: '#FEE2E2', textDecoration: 'underline', textDecorationColor: '#FFFFFF' }}>Ho jayega.</span>
                <br />
                Goods transport made effortless.
              </Typography>

              <Typography variant="body1" sx={{ color: '#FEE2E2', fontSize: '1.05rem', maxWidth: 560 }}>
                Book 3-Wheelers, Tata Ace mini trucks, 8ft Pickups, 14ft/17ft Container Trucks, or
                Packers &amp; Movers across {selectedCity} with transparent upfront fares.
              </Typography>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} pt={0.5}>
                <Button
                  component={RouterLink}
                  to="/book"
                  variant="contained"
                  size="large"
                  endIcon={<ArrowRight size={18} />}
                  sx={{
                    bgcolor: '#FFFFFF',
                    color: '#111827',
                    fontWeight: 800,
                    '&:hover': { bgcolor: '#FEF2F2' },
                  }}
                >
                  Get Instant Estimate
                </Button>
                <Button
                  component={RouterLink}
                  to="/login"
                  variant="outlined"
                  size="large"
                  sx={{
                    color: '#FFFFFF',
                    borderColor: 'rgba(255,255,255,0.45)',
                    '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.08)' },
                  }}
                >
                  User / Partner Login
                </Button>
              </Stack>
            </Stack>

            {/* Floating White Porter-Style Quick Action Card */}
            <Card sx={{ borderRadius: 4, boxShadow: '0 24px 50px rgba(6, 23, 41, 0.35)' }}>
              <CardContent sx={{ p: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} gap={1}>
                  <Typography variant="subtitle1" fontWeight={800} color="#111827">
                    Select City &amp; Service
                  </Typography>
                  <TextField
                    select
                    size="small"
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    sx={{ minWidth: 145 }}
                  >
                    {CITIES.map((city) => (
                      <MenuItem key={city} value={city}>
                        {city}
                      </MenuItem>
                    ))}
                  </TextField>
                </Stack>

                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mb: 2 }}>
                  {[
                    {
                      title: '3-Wheeler / Ape',
                      sub: 'Up to 500 kg',
                      icon: <BoxIcon size={22} />,
                      onClick: () => handleQuickTile('/book', 'intracity', 'three_wheeler'),
                    },
                    {
                      title: 'Mini Trucks',
                      sub: '500 – 3,500+ kg',
                      icon: <Truck size={22} />,
                      onClick: () => handleQuickTile('/book', 'intracity', 'mini_truck'),
                    },
                    {
                      title: 'Packers & Movers',
                      sub: 'Home & Office',
                      icon: <Package size={22} />,
                      onClick: () => handleQuickTile('/packers-movers', 'packers'),
                    },
                    {
                      title: 'Intercity Freight',
                      sub: 'All-India Hubs',
                      icon: <Navigation size={22} />,
                      onClick: () => handleQuickTile('/book', 'intercity', 'mini_truck'),
                    },
                  ].map((tile) => (
                    <Box
                      key={tile.title}
                      role="button"
                      tabIndex={0}
                      onClick={tile.onClick}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          tile.onClick();
                        }
                      }}
                      sx={{
                        p: 1.75,
                        borderRadius: 2.5,
                        bgcolor: '#F9FAFB',
                        border: '1px solid #E5E7EB',
                        cursor: 'pointer',
                        transition: 'all 0.16s ease',
                        '&:hover': {
                          bgcolor: '#FEF2F2',
                          borderColor: '#DC2626',
                          transform: 'translateY(-2px)',
                        },
                      }}
                    >
                      <Box sx={{ color: '#DC2626', mb: 0.75 }}>{tile.icon}</Box>
                      <Typography variant="subtitle2" fontWeight={800} color="#111827">
                        {tile.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {tile.sub}
                      </Typography>
                    </Box>
                  ))}
                </Box>

                <Button
                  fullWidth
                  variant="contained"
                  color="secondary"
                  size="large"
                  endIcon={<ArrowRight size={17} />}
                  onClick={() => navigate('/book')}
                >
                  Check Fares in {selectedCity}
                </Button>
              </CardContent>
            </Card>
          </Box>
        </Container>
      </Box>

      {/* Fleet Showcase */}
      <Container maxWidth="lg" sx={{ py: 7 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'flex-end' }} mb={4} gap={1}>
          <Box>
            <Typography variant="h4" fontWeight={800} mb={0.5}>
              Vehicles for Every Load Size
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Compare payload capacities, cargo dimensions, and upfront base rates.
            </Typography>
          </Box>
          <Button component={RouterLink} to="/book" endIcon={<ArrowRight size={16} />}>
            Book Now
          </Button>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
          {CARRIER_VEHICLES.map((v) => (
            <Card key={v.id} sx={{ bgcolor: '#FFFFFF', borderColor: '#FEE2E2' }}>
              <CardContent sx={{ p: 2.25 }}>
                <Typography variant="subtitle1" fontWeight={800} color="#111827">
                  {v.name}
                </Typography>
                <Chip
                  size="small"
                  label={v.payloadLabel}
                  sx={{ mt: 0.75, mb: 1, bgcolor: '#FEF2F2', color: '#DC2626', fontWeight: 700 }}
                />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Box: {v.dimensions}
                </Typography>
                <Typography variant="body2" fontWeight={800} color="#DC2626" mt={1.25}>
                  Starts at ₹{v.baseFare}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Container>

      {/* Enterprise & Trust Highlights */}
      <Box sx={{ bgcolor: '#FFFFFF', borderTop: '1px solid #E5E7EB', borderBottom: '1px solid #E5E7EB', py: 6 }}>
        <Container maxWidth="lg">
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
            {[
              {
                icon: <ShieldCheck size={22} />,
                title: 'PIN-Verified Pickup',
                body: 'Every simulated shipment generates a 4-digit Pickup PIN for safe partner handoff.',
              },
              {
                icon: <MapPin size={22} />,
                title: 'Multi-Stop Routing',
                body: 'Add optional intermediate hubs and watch simulated route progress live on the map.',
              },
              {
                icon: <Building2 size={22} />,
                title: 'For Enterprises & Sellers',
                body: 'Dedicated E-Shopy fulfillment, bulk dispatch, and promo code VAYGO15 (15% off sim).',
              },
            ].map((item) => (
              <Box key={item.title} sx={{ p: 2.5, bgcolor: '#F9FAFB', borderRadius: 3, border: '1px solid #E5E7EB' }}>
                <Box sx={{ color: '#DC2626', mb: 1 }}>{item.icon}</Box>
                <Typography variant="subtitle1" fontWeight={700}>{item.title}</Typography>
                <Typography variant="body2" color="text.secondary" mt={0.5}>{item.body}</Typography>
              </Box>
            ))}
          </Box>
        </Container>
      </Box>
    </Box>
  );
};
