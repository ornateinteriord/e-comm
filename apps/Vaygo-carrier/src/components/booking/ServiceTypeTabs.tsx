import React from 'react';
import { Box, Tab, Tabs } from '@mui/material';
import { Navigation, Package, Truck } from 'lucide-react';
import { ServiceType } from '@/types/booking';

interface ServiceTypeTabsProps {
  value: ServiceType;
  onChange: (value: ServiceType) => void;
}

export const ServiceTypeTabs: React.FC<ServiceTypeTabsProps> = ({ value, onChange }) => {
  return (
    <Box sx={{ borderBottom: '1px solid #E5E7EB', mb: 2 }}>
      <Tabs
        value={value}
        onChange={(_, next) => onChange(next as ServiceType)}
        variant="fullWidth"
        TabIndicatorProps={{ style: { backgroundColor: '#DC2626', height: 3, borderRadius: 3 } }}
        sx={{
          minHeight: 44,
          '& .MuiTab-root': {
            minHeight: 44,
            fontWeight: 700,
            fontSize: '0.8rem',
            color: '#6B7280',
            '&.Mui-selected': { color: '#111827' },
          },
        }}
      >
        <Tab value="intracity" label="Intra-City" icon={<Truck size={15} />} iconPosition="start" />
        <Tab value="intercity" label="Intercity" icon={<Navigation size={15} />} iconPosition="start" />
        <Tab value="packers" label="Packers" icon={<Package size={15} />} iconPosition="start" />
      </Tabs>
    </Box>
  );
};
