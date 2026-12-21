import React from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Button, Card, Container, Divider, Stack, Typography } from '@mui/material';
import { ArrowBack as BackIcon, Shield as ShieldIcon } from '@mui/icons-material';
import { LegalFooter } from '@/components/layout/LegalFooter';

export type PolicyKey = 'privacy' | 'terms' | 'refund' | 'cookies' | 'safety';

const POLICIES: Record<
  PolicyKey,
  { title: string; subtitle: string; sections: Array<{ heading: string; body: string; bullets?: string[] }> }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How ODOO Taxi collects, uses, and protects your ride and driver data.',
    sections: [
      {
        heading: '1. Overview',
        body: 'ODOO Taxi (operated by E-Shopy Store Private Limited) respects your privacy. This policy details how we handle your information when booking Bike Taxi, Auto, Mini, Prime Sedan, SUV, or Executive Luxury rides via www.odootaxi.com.',
      },
      {
        heading: '2. Data We Collect',
        body: 'We collect only the information needed to dispatch rides, ensure passenger safety, verify drivers, and issue receipts:',
        bullets: [
          'Account details: name, mobile number, email, and sponsor/referral attribution code.',
          'Trip & GPS data: pickup/drop locations, live driver coordinates during active trips, and trip timestamps.',
          'Payment records: Razorpay payment references and fare receipts (we never store card or UPI PINs).',
          'Driver KYC documents: driving license, vehicle RC, ID proof, commercial permit, and driver photo.',
        ],
      },
      {
        heading: '3. Data Protection & Retention',
        body: 'Data is secured with TLS encryption and retained while your account is active or as required by Indian law (up to 7 years for financial records). For privacy or deletion requests, email eshopy650@gmail.com.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Terms governing passenger bookings, fares, Start-Ride OTP, and driver partners.',
    sections: [
      {
        heading: '1. Service Scope',
        body: 'ODOO Taxi connects passengers with independent licensed driver partners across Bike Taxi, Auto, Mini (Hatchback), Prime Sedan, Prime SUV, and Executive Luxury categories.',
      },
      {
        heading: '2. Fares & Prepaid Bookings',
        body: 'Ride fares are calculated dynamically from route distance, vehicle category, base fare, and applicable GST before checkout. Trips are confirmed upon online payment via Razorpay.',
      },
      {
        heading: '3. Start-Ride OTP & Passenger Conduct',
        body: 'Every confirmed ride generates a 4-digit Start-Ride OTP. Share it only once you are seated with the matching driver and vehicle number. Abusive behavior or unlawful use may result in account suspension.',
      },
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    subtitle: 'Clear guidelines for ride cancellations and Razorpay refunds.',
    sections: [
      {
        heading: '1. Cancellation Before Trip Start',
        body: 'Passengers may cancel a ride before the Start-Ride OTP is verified. Eligible refunds for prepaid Razorpay payments are initiated automatically back to your original payment method.',
      },
      {
        heading: '2. Cancellation After Trip Start',
        body: 'Once the trip is in progress, it cannot be cancelled from the app. For assistance or fare disputes, email eshopy650@gmail.com with your ride code (ODO-XXXXXX).',
      },
      {
        heading: '3. Refund Timelines',
        body: 'Approved Razorpay refunds typically settle within 5–7 business days depending on your bank or UPI app.',
      },
      {
        heading: '4. Unpaid / Closed Checkouts',
        body: 'If Razorpay checkout is closed before payment completes, no charge is captured and the unpaid ride draft is automatically cancelled.',
      },
    ],
  },
  cookies: {
    title: 'Cookies & Local Storage Policy',
    subtitle: 'How ODOO Taxi uses essential cookies and browser storage.',
    sections: [
      {
        heading: '1. Essential Storage',
        body: 'We use browser local storage and HTTP-only cookies strictly to maintain login sessions for Passengers and Driver Partners and keep active ride status synced.',
      },
      {
        heading: '2. Maps & Payment Gateways',
        body: 'Razorpay Checkout, OpenStreetMap/Nominatim, OSRM, and CARTO map tiles may set technical cookies required for payment security and map performance.',
      },
      {
        heading: '3. Managing Cookies',
        body: 'You can clear browser storage and cookies anytime in your browser settings. Clearing essential storage will sign you out of ODOO Taxi.',
      },
    ],
  },
  safety: {
    title: 'Safety Guidelines',
    subtitle: 'Passenger and driver safety standards on every ODOO Taxi ride.',
    sections: [
      {
        heading: '1. Verify Driver & Vehicle Plate',
        body: 'Confirm the driver’s name, rating, vehicle model, and registration number shown on your Ride Pass before boarding.',
      },
      {
        heading: '2. Share Trip & SOS',
        body: 'Use the Share Trip button on your active ride screen to send your live tracking link to family or friends, and tap SOS (112) anytime during an emergency.',
      },
      {
        heading: '3. Support Contact',
        body: 'Report safety concerns or lost items immediately at eshopy650@gmail.com with your ride code (ODO-XXXXXX).',
      },
    ],
  },
};

export const PolicyPage: React.FC<{ policy: PolicyKey }> = ({ policy }) => {
  const data = POLICIES[policy];
  return (
    <Box sx={{ bgcolor: '#F7F8FA', minHeight: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column' }}>
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 }, flex: 1 }}>
        <Button component={RouterLink} to="/" startIcon={<BackIcon />} color="inherit" sx={{ mb: 2, fontWeight: 700 }}>
          Back to Home
        </Button>
        <Card sx={{ p: { xs: 2.5, md: 4.5 } }}>
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
            <ShieldIcon sx={{ color: '#FF8509' }} />
            <Typography variant="h4" fontWeight={800} sx={{ fontSize: { xs: '1.5rem', md: '2rem' } }}>
              {data.title}
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {data.subtitle}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 3 }}>
            Effective Date: December 21, 2026 · ODOO Taxi (www.odootaxi.com)
          </Typography>
          <Divider sx={{ mb: 3 }} />
          <Stack spacing={3}>
            {data.sections.map((s) => (
              <Box key={s.heading}>
                <Typography variant="h6" fontWeight={700} sx={{ mb: 0.75, fontSize: '1.05rem' }}>
                  {s.heading}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.75 }}>
                  {s.body}
                </Typography>
                {s.bullets && (
                  <Box component="ul" sx={{ pl: 2.5, mt: 1, color: '#4B5563', fontSize: '0.875rem', lineHeight: 1.75 }}>
                    {s.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </Box>
                )}
              </Box>
            ))}
          </Stack>
        </Card>
      </Container>
      <LegalFooter />
    </Box>
  );
};
