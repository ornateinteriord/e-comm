import React from 'react';
import { Box, Chip, Container, Typography } from '@mui/material';
import { Info } from 'lucide-react';

export const DemoNoticeBanner: React.FC = () => {
  return (
    <Box
      sx={{
        bgcolor: '#0B0D0E',
        color: '#FFFFFF',
        borderBottom: '1px solid #24292F',
        py: 0.75,
      }}
    >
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
              bgcolor: '#FF8509',
              color: '#0B0D0E',
              fontWeight: 800,
              fontSize: '0.68rem',
              '& .MuiChip-icon': { color: '#0B0D0E' },
            }}
          />
          <Typography variant="caption" sx={{ color: '#D1D5DB' }}>
            Frontend-only showcase: rides, OTPs, payments, driver dispatch, and GPS tracking are simulated with mock data.
          </Typography>
        </Box>
      </Container>
    </Box>
  );
};
