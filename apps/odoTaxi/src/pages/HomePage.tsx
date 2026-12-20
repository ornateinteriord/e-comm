import React from 'react';
import { Box, Button, Card, CardContent, Chip, Container, Stack, Typography } from '@mui/material';
import { ArrowRight, Car, Clock, MapPin, Navigation, ShieldCheck, Sparkles } from 'lucide-react';
import { Link as RouterLink } from 'react-router';

export const HomePage: React.FC = () => {
  return (
    <Box>
      {/* Hero Section */}
      <Box
        sx={{
          bgcolor: '#0B0D0E',
          color: '#FFFFFF',
          py: { xs: 6, md: 10 },
          borderBottom: '1px solid #24292F',
        }}
      >
        <Container maxWidth="lg">
          <Stack spacing={3} maxWidth={760}>
            <Chip
              size="small"
              icon={<Sparkles size={14} />}
              label="ODOO TAXI · Urban & Intercity Mobility (Demo)"
              sx={{
                alignSelf: 'flex-start',
                bgcolor: 'rgba(255, 133, 9, 0.16)',
                color: '#FF8509',
                border: '1px solid rgba(255, 133, 9, 0.35)',
                '& .MuiChip-icon': { color: '#FF8509' },
              }}
            />

            <Typography
              variant="h2"
              sx={{
                fontSize: { xs: '2.1rem', md: '3.25rem' },
                lineHeight: 1.1,
                letterSpacing: '-0.03em',
              }}
            >
              Reliable rides across every corner of your city with{' '}
              <span style={{ color: '#FF8509' }}>ODOO TAXI</span>.
            </Typography>

            <Typography variant="body1" sx={{ color: '#D1D5DB', fontSize: '1.08rem', maxWidth: 640 }}>
              Book City cabs, Hourly Rentals, or Outstation trips in seconds. Compare Bike, Auto,
              Mini, Sedan, and SUV fares upfront with PIN-verified simulated dispatch.
            </Typography>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} pt={1}>
              <Button
                component={RouterLink}
                to="/book"
                variant="contained"
                color="secondary"
                size="large"
                endIcon={<ArrowRight size={18} />}
                sx={{ px: 3.5, py: 1.5, fontSize: '1rem' }}
              >
                Book a Ride Now
              </Button>
              <Button
                component={RouterLink}
                to="/about"
                variant="outlined"
                size="large"
                sx={{
                  px: 3,
                  py: 1.5,
                  color: '#FFFFFF',
                  borderColor: '#374151',
                  '&:hover': { borderColor: '#FF8509', color: '#FF8509' },
                }}
              >
                Learn About Us
              </Button>
            </Stack>
          </Stack>
        </Container>
      </Box>

      {/* Services Section */}
      <Container maxWidth="lg" sx={{ py: 7 }}>
        <Typography variant="h4" fontWeight={800} mb={1}>
          Three Ways to Move
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={4}>
          Choose the trip mode that fits your schedule—every flow is interactive and backed by our demo API.
        </Typography>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
            gap: 3,
          }}
        >
          {[
            {
              icon: <MapPin size={22} />,
              title: 'City Rides',
              desc: 'Point-to-point urban trips across Bike, Auto, Mini, Prime Sedan, and SUV with instant ETA.',
            },
            {
              icon: <Clock size={22} />,
              title: 'Hourly Rentals',
              desc: 'Keep a dedicated cab and driver for 2h, 4h, 8h, or 12h multi-stop errands and meetings.',
            },
            {
              icon: <Navigation size={22} />,
              title: 'Outstation Trips',
              desc: 'Comfortable one-way and round-trip intercity rides to nearby weekend and business hubs.',
            },
          ].map((svc) => (
            <Card key={svc.title}>
              <CardContent sx={{ p: 3 }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2,
                    bgcolor: '#0B0D0E',
                    color: '#FF8509',
                    display: 'grid',
                    placeItems: 'center',
                    mb: 2,
                  }}
                >
                  {svc.icon}
                </Box>
                <Typography variant="h6" mb={1}>
                  {svc.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" mb={2}>
                  {svc.desc}
                </Typography>
                <Button component={RouterLink} to="/book" size="small" endIcon={<ArrowRight size={15} />}>
                  Explore {svc.title}
                </Button>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Container>

      {/* Why ODOO TAXI */}
      <Box sx={{ bgcolor: '#FFFFFF', borderTop: '1px solid #E5E7EB', borderBottom: '1px solid #E5E7EB', py: 7 }}>
        <Container maxWidth="lg">
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: 4,
              alignItems: 'center',
            }}
          >
            <Box>
              <Typography variant="h4" fontWeight={800} mb={1.5}>
                Built for speed, safety &amp; transparency
              </Typography>
              <Typography variant="body1" color="text.secondary" mb={3}>
                From 4-digit ride PIN verification to upfront fare breakdowns and scheduled pickups,
                ODOO TAXI keeps every journey predictable.
              </Typography>
              <Stack direction="row" spacing={1.5}>
                <Button component={RouterLink} to="/register" variant="contained" color="primary">
                  Create Account
                </Button>
                <Button component={RouterLink} to="/contact" variant="outlined">
                  Contact Us
                </Button>
              </Stack>
            </Box>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 2,
              }}
            >
              {[
                { stat: '5', label: 'Vehicle Tiers', icon: <Car size={18} /> },
                { stat: '24/7', label: 'Demo Support', icon: <ShieldCheck size={18} /> },
                { stat: '4-Digit', label: 'Ride PIN Check', icon: <Sparkles size={18} /> },
                { stat: '10+', label: 'Mapped City Hubs', icon: <MapPin size={18} /> },
              ].map((item) => (
                <Box
                  key={item.label}
                  sx={{
                    p: 2.5,
                    borderRadius: 3,
                    bgcolor: '#F7F8FA',
                    border: '1px solid #E5E7EB',
                  }}
                >
                  <Box sx={{ color: '#E67300', mb: 1 }}>{item.icon}</Box>
                  <Typography variant="h4" fontWeight={800}>
                    {item.stat}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    {item.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Container>
      </Box>
    </Box>
  );
};
