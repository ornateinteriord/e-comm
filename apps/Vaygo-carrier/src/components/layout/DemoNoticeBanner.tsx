import React from 'react';
import { Box, Chip, Container, Typography } from '@mui/material';
import { Info } from 'lucide-react';

export const DemoNoticeBanner: React.FC = () => {
  return (
    <Box sx={{ bgcolor: '#111827', color: '#FFFFFF', borderBottom: '1px solid #24292F', py: 0.75 }}>
      <Container maxWidth="xl">
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            flexWrap: 'wrap',
            textAlign: 'center',
          }}
        >
          <Chip
            size="small"
            icon={<Info size={13} />}
            label="SIMULATED DEMO"
            sx={{
              height: 22,
              bgcolor: '#DC2626',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '0.68rem',
              '& .MuiChip-icon': { color: '#FFFFFF' },
            }}
          />
          <Typography variant="caption" sx={{ color: '#D1D5DB' }}>
            Vaygo-carrier (E-Shopy Logistics Partner): OTPs, payments, partner dispatch, and GPS tracking are simulated.
          </Typography>
        </Box>
      </Container>
    </Box>
  );
};
