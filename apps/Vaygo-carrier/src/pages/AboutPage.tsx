import React from 'react';
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { ArrowRight, Globe, ShieldCheck, Truck } from 'lucide-react';
import { Link as RouterLink } from 'react-router';

export const AboutPage: React.FC = () => {
  return (
    <Box className="vaygo-page-shell">
      <Container maxWidth="lg">
        <Stack spacing={2} maxWidth={760} mb={5}>
          <Typography variant="h3" fontWeight={800}>
            About <span className="vaygo-red-highlight">Vaygo-carrier</span>
          </Typography>
          <Typography variant="body1" color="text.secondary" fontSize="1.05rem">
            Vaygo-carrier is E-Shopy&apos;s logistics and carrier-booking platform, designed to connect
            merchants, households, and enterprises with reliable goods transport from 500 kg crates
            to 3,500+ kg container trucks.
          </Typography>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3, mb: 5 }}>
          {[
            { icon: <Truck size={22} />, title: 'Standardized Fleet', body: 'Five clearly defined payload classes with exact cargo dimensions and transparent per-km rates.' },
            { icon: <ShieldCheck size={22} />, title: 'Verified Handoffs', body: '4-digit Pickup PINs, partner ratings, and optional Goods Protection Cover on every booking.' },
            { icon: <Globe size={22} />, title: 'Multi-City Coverage', body: 'Built for major Indian logistics corridors including Bengaluru, Mumbai, Delhi NCR, Hyderabad, Pune & Chennai.' },
          ].map((c) => (
            <Card key={c.title}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: '#111827', color: '#DC2626', display: 'grid', placeItems: 'center', mb: 2 }}>
                  {c.icon}
                </Box>
                <Typography variant="h6" mb={1}>{c.title}</Typography>
                <Typography variant="body2" color="text.secondary">{c.body}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Box sx={{ p: { xs: 3, md: 4 }, borderRadius: 4, bgcolor: '#111827', color: '#FFFFFF', display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={800}>Ready to dispatch a shipment?</Typography>
            <Typography variant="body2" sx={{ color: '#9CA3AF', mt: 0.5 }}>Compare vehicle classes and simulated fares in seconds.</Typography>
          </Box>
          <Button component={RouterLink} to="/book" variant="contained" color="secondary" endIcon={<ArrowRight size={17} />}>
            Book a Vehicle
          </Button>
        </Box>
      </Container>
    </Box>
  );
};
