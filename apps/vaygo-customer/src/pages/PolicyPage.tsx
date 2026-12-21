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
    subtitle: 'How VayGo Logistics collects, uses, and safeguards your data.',
    sections: [
      {
        heading: '1. Overview',
        body: 'VayGo Logistics (operated by E-Shopy Store Private Limited) respects your privacy. This policy explains what information we collect when you book cargo trucks, mini 3-wheelers, Tata Ace with helpers, or Packers & Movers services via www.vaygo.biz.',
      },
      {
        heading: '2. Data We Collect',
        body: 'We collect only the information required to complete pickups, transit tracking, KYC verification, and billing:',
        bullets: [
          'Account details: name, mobile number, email, and sponsor/referral attribution code.',
          'Location & logistics data: pickup/drop addresses, GPS coordinates for live route tracking, and receiver contact details.',
          'Payment records: Razorpay transaction references and booking invoices (we never store card or UPI PINs).',
          'Partner KYC documents: driving license, vehicle RC, ID proof, and driver photo (strictly for partner activation).',
        ],
      },
      {
        heading: '3. Data Protection & Retention',
        body: 'Data is transmitted over TLS encryption and retained only while your account is active or as required by Indian taxation laws (up to 7 years for GST invoices). To request deletion or support, email eshopy650@gmail.com.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Rules governing bookings, pricing, helpers, and partner conduct on VayGo.',
    sections: [
      {
        heading: '1. Service Scope',
        body: 'VayGo connects customers with independent commercial vehicle partners (Mini 3W, 3 Wheeler, Tata Ace, and Trucks up to 22ft) and Packers & Movers providers for within-city and outstation goods transport.',
      },
      {
        heading: '2. Pricing & Prepaid Bookings',
        body: 'All fares shown before checkout are calculated dynamically from distance, vehicle category, outstation charges, optional Tata Ace helper selections (max 5 helpers for loading, unloading, or both), Packers & Movers options, and applicable GST. Bookings are confirmed upon full online payment via Razorpay.',
      },
      {
        heading: '3. Prohibited Goods',
        body: 'Customers must not ship illegal, hazardous, explosive, flammable, perishable contraband, or unstamped currency items. Partners may refuse pickup if prohibited goods are discovered.',
      },
      {
        heading: '4. Pickup OTP & Handover',
        body: 'A 4-digit Pickup OTP is issued for every confirmed booking. Share it only with the assigned VayGo partner at the time of loading handover.',
      },
    ],
  },
  refund: {
    title: 'Refund & Cancellation Policy',
    subtitle: 'Clear rules for cancellations, failed dispatches, and Razorpay refunds.',
    sections: [
      {
        heading: '1. Cancellation Before Pickup',
        body: 'You may cancel a booking at any time before pickup handover (before Pickup OTP verification). Approved refunds for prepaid Razorpay payments are initiated automatically back to your original payment method.',
      },
      {
        heading: '2. Cancellation After Pickup',
        body: 'Once goods are loaded and Pickup OTP has been verified, the booking cannot be cancelled directly from the app. Contact support at eshopy650@gmail.com for assistance.',
      },
      {
        heading: '3. Refund Timelines',
        body: 'Initiated Razorpay refunds typically reflect within 5–7 business days depending on your bank or UPI provider.',
      },
      {
        heading: '4. Unassigned or Abandoned Checkouts',
        body: 'If you close Razorpay before completing payment, no amount is charged and the draft booking is automatically cancelled.',
      },
    ],
  },
  cookies: {
    title: 'Cookies & Local Storage Policy',
    subtitle: 'How VayGo uses browser cookies and storage to keep your session fast and secure.',
    sections: [
      {
        heading: '1. Essential Storage',
        body: 'We use local storage and HTTP-only cookies strictly for authentication tokens, keeping you logged in as a Customer or Partner, and preserving active booking sessions.',
      },
      {
        heading: '2. Maps & Payments',
        body: 'Third-party services used during checkout and routing (Razorpay Checkout, OpenStreetMap/Nominatim, OSRM, and CARTO map tiles) may set technical cookies required for fraud prevention and tile caching.',
      },
      {
        heading: '3. Managing Cookies',
        body: 'You can clear cookies or local storage at any time from your browser settings. Note that disabling essential storage will sign you out of VayGo.',
      },
    ],
  },
  safety: {
    title: 'Safety & Shipping Guidelines',
    subtitle: 'Best practices for safe loading, transit, and interstate shifting.',
    sections: [
      {
        heading: '1. Proper Packaging',
        body: 'Secure fragile items with bubble wrap, sturdy cartons, and clear labels before the vehicle arrives. Select Packers & Movers if you need full packing material support.',
      },
      {
        heading: '2. Verify Partner & Vehicle',
        body: 'Always match the driver’s name, phone number, and vehicle registration number on your live tracking screen before handing over goods.',
      },
      {
        heading: '3. Emergency & Support',
        body: 'For any transit issue, billing query, or dispute, reach out to eshopy650@gmail.com with your booking code (CRR-XXXXXX).',
      },
    ],
  },
};

export const PolicyPage: React.FC<{ policy: PolicyKey }> = ({ policy }) => {
  const data = POLICIES[policy];
  return (
    <Box sx={{ bgcolor: '#F9FAFB', minHeight: 'calc(100vh - 64px)', display: 'flex', flexDirection: 'column' }}>
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 }, flex: 1 }}>
        <Button component={RouterLink} to="/" startIcon={<BackIcon />} color="inherit" sx={{ mb: 2, fontWeight: 700 }}>
          Back to Home
        </Button>
        <Card sx={{ p: { xs: 2.5, md: 4.5 } }}>
          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
            <ShieldIcon sx={{ color: '#DC2626' }} />
            <Typography variant="h4" fontWeight={800} sx={{ fontSize: { xs: '1.5rem', md: '2rem' } }}>
              {data.title}
            </Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            {data.subtitle}
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 3 }}>
            Effective Date: December 21, 2026 · VayGo Logistics (www.vaygo.biz)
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
