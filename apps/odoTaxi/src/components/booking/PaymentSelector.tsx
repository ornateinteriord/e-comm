import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { Banknote, CreditCard, Smartphone, Wallet } from 'lucide-react';
import { PaymentMethod } from '@/types/booking';

interface PaymentSelectorProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
}

const METHODS: { id: PaymentMethod; label: string; sub: string; icon: React.ReactNode }[] = [
  { id: 'upi', label: 'UPI', sub: 'Simulated instant pay', icon: <Smartphone size={18} /> },
  { id: 'card', label: 'Card', sub: 'Visa / Mastercard (Demo)', icon: <CreditCard size={18} /> },
  { id: 'wallet', label: 'OdoWallet', sub: 'Mock balance ₹1,250', icon: <Wallet size={18} /> },
  { id: 'cash', label: 'Cash', sub: 'Pay driver after trip', icon: <Banknote size={18} /> },
];

export const PaymentSelector: React.FC<PaymentSelectorProps> = ({ value, onChange }) => {
  return (
    <Box>
      <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ mb: 1, display: 'block' }}>
        Payment Method (Simulated — No real charge)
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 1,
        }}
      >
        {METHODS.map((m) => {
          const selected = value === m.id;
          return (
            <Box
              key={m.id}
              role="button"
              tabIndex={0}
              onClick={() => onChange(m.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onChange(m.id);
                }
              }}
              sx={{
                p: 1.25,
                borderRadius: 2,
                border: selected ? '2px solid #0B0D0E' : '1px solid #E5E7EB',
                bgcolor: selected ? '#FFF9F2' : '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Box sx={{ color: selected ? '#E67300' : '#374151', display: 'flex' }}>{m.icon}</Box>
                <Box>
                  <Typography variant="body2" fontWeight={700}>
                    {m.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.1 }}>
                    {m.sub}
                  </Typography>
                </Box>
              </Stack>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};
