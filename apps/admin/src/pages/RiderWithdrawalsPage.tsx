import { Box, Typography } from '@mui/material';
import RiderWithdrawalsPanel from '../components/delivery/RiderWithdrawalsPanel';

export default function RiderWithdrawalsPage() {
  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 800, color: '#0f172a' }}>
          Rider Payouts &amp; Withdrawals
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Review rider withdrawal requests, verify linked bank or UPI accounts, and record UTR settlement references
        </Typography>
      </Box>

      <RiderWithdrawalsPanel />
    </Box>
  );
}
