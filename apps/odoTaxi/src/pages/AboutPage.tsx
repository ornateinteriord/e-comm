import React from 'react';
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { ArrowRight, Award, ShieldCheck, Users } from 'lucide-react';
import { Link as RouterLink } from 'react-router';

export const AboutPage: React.FC = () => {
  return (
    <Box className="odo-page-shell">
      <Container maxWidth="lg">
        <Stack spacing={2} maxWidth={760} mb={5}>
          <Typography variant="h3" fontWeight={800}>
            About <span className="odo-lime-highlight">ODOO TAXI</span>
          </Typography>
          <Typography variant="body1" color="text.secondary" fontSize="1.05rem">
            ODOO TAXI is a modern urban mobility showcase designed to make everyday commuting,
            hourly rentals, and intercity travel effortless, transparent, and accessible on every device.
          </Typography>
        </Stack>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
            gap: 3,
            mb: 5,
          }}
        >
          {[
            {
              icon: <ShieldCheck size={22} />,
              title: 'Safety First',
              desc: 'Every simulated trip includes a unique 4-digit verification PIN, driver rating visibility, and clear fare receipts.',
            },
            {
              icon: <Users size={22} />,
              title: 'Inclusive Fleet',
              desc: 'From nimble Moto bikes for solo commuters to 6-seater Prime SUVs for families and airport luggage.',
            },
            {
              icon: <Award size={22} />,
              title: 'Transparent Pricing',
              desc: 'Upfront base fare, distance rate, and platform fee estimates before you confirm any ride.',
            },
          ].map((card) => (
            <Card key={card.title}>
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
                  {card.icon}
                </Box>
                <Typography variant="h6" mb={1}>
                  {card.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {card.desc}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Box
          sx={{
            p: { xs: 3, md: 4 },
            borderRadius: 4,
            bgcolor: '#0B0D0E',
            color: '#FFFFFF',
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', sm: 'center' },
            gap: 2,
          }}
        >
          <Box>
            <Typography variant="h5" fontWeight={800}>
              Ready to try the booking flow?
            </Typography>
            <Typography variant="body2" sx={{ color: '#9CA3AF', mt: 0.5 }}>
              Test City, Rental, and Outstation bookings with our interactive map.
            </Typography>
          </Box>
          <Button
            component={RouterLink}
            to="/book"
            variant="contained"
            color="secondary"
            endIcon={<ArrowRight size={17} />}
          >
            Go to Booking
          </Button>
        </Box>
      </Container>
    </Box>
  );
};
