import React from 'react';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
import { CalendarClock, Zap } from 'lucide-react';
import { ScheduleMode } from '@/types/booking';

interface SchedulePickerProps {
  mode: ScheduleMode;
  scheduledAt: string;
  error?: string | null;
  onModeChange: (mode: ScheduleMode) => void;
  onScheduledAtChange: (value: string) => void;
}

export const SchedulePicker: React.FC<SchedulePickerProps> = ({
  mode,
  scheduledAt,
  error,
  onModeChange,
  onScheduledAtChange,
}) => {
  const minDateTime = new Date(Date.now() + 15 * 60 * 1000).toISOString().slice(0, 16);

  return (
    <Box>
      <Stack direction="row" spacing={1}>
        <Button
          fullWidth
          size="small"
          variant={mode === 'now' ? 'contained' : 'outlined'}
          startIcon={<Zap size={15} />}
          onClick={() => onModeChange('now')}
          sx={{
            bgcolor: mode === 'now' ? '#0B0D0E' : 'transparent',
            color: mode === 'now' ? '#FF8509' : '#0B0D0E',
            borderColor: '#D1D5DB',
          }}
        >
          Ride Now
        </Button>
        <Button
          fullWidth
          size="small"
          variant={mode === 'later' ? 'contained' : 'outlined'}
          startIcon={<CalendarClock size={15} />}
          onClick={() => onModeChange('later')}
          sx={{
            bgcolor: mode === 'later' ? '#0B0D0E' : 'transparent',
            color: mode === 'later' ? '#FF8509' : '#0B0D0E',
            borderColor: '#D1D5DB',
          }}
        >
          Schedule Ride
        </Button>
      </Stack>

      {mode === 'later' && (
        <Box mt={1.5} className="odo-animate-fade-up">
          <TextField
            fullWidth
            size="small"
            type="datetime-local"
            label="Pickup Date & Time"
            value={scheduledAt}
            onChange={(e) => onScheduledAtChange(e.target.value)}
            inputProps={{ min: minDateTime }}
            InputLabelProps={{ shrink: true }}
            error={Boolean(error)}
            helperText={error || 'Select a time at least 15 minutes from now'}
          />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            Scheduled rides are simulated locally in your Ride History.
          </Typography>
        </Box>
      )}
    </Box>
  );
};
