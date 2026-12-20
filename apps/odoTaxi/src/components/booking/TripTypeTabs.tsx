import React from 'react';
import { Box, Tab, Tabs } from '@mui/material';
import { Clock, MapPin, Navigation } from 'lucide-react';
import { TripType } from '@/types/booking';

interface TripTypeTabsProps {
  value: TripType;
  onChange: (value: TripType) => void;
}

export const TripTypeTabs: React.FC<TripTypeTabsProps> = ({ value, onChange }) => {
  return (
    <Box sx={{ borderBottom: '1px solid #E5E7EB', mb: 2 }}>
      <Tabs
        value={value}
        onChange={(_, next) => onChange(next as TripType)}
        variant="fullWidth"
        TabIndicatorProps={{
          style: { backgroundColor: '#E67300', height: 3, borderRadius: 3 },
        }}
        sx={{
          minHeight: 44,
          '& .MuiTab-root': {
            minHeight: 44,
            fontWeight: 700,
            color: '#6B7280',
            '&.Mui-selected': { color: '#0B0D0E' },
          },
        }}
      >
        <Tab value="city" label="City" icon={<MapPin size={16} />} iconPosition="start" />
        <Tab value="rental" label="Rental" icon={<Clock size={16} />} iconPosition="start" />
        <Tab value="outstation" label="Outstation" icon={<Navigation size={16} />} iconPosition="start" />
      </Tabs>
    </Box>
  );
};
