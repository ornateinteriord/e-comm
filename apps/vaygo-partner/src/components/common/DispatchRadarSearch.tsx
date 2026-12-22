import { Box, Typography } from '@mui/material';

export function DispatchRadarSearch({
  isOnline,
  accentColor = '#DC2626',
  titleOnline = 'Searching for VayGo bookings',
  titleOffline = 'Dispatch Radar Paused',
  subtitleOnline = 'Stay online with live GPS — nearby freight and Packers & Movers jobs will appear here automatically.',
  subtitleOffline = 'Toggle Online above with live GPS to start receiving VayGo loads.',
}: {
  isOnline: boolean;
  accentColor?: string;
  titleOnline?: string;
  titleOffline?: string;
  subtitleOnline?: string;
  subtitleOffline?: string;
}) {
  return (
    <Box
      sx={{
        py: 3.5,
        px: 2.5,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          width: 132,
          height: 132,
          borderRadius: '50%',
          border: `2px solid ${isOnline ? `${accentColor}55` : '#E5E7EB'}`,
          bgcolor: isOnline ? `${accentColor}0A` : '#F8FAFC',
          boxShadow: isOnline ? `0 0 0 8px ${accentColor}12, inset 0 0 20px ${accentColor}14` : 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          mb: 2,
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            width: 84,
            height: 84,
            borderRadius: '50%',
            border: `1px dashed ${isOnline ? `${accentColor}45` : '#CBD5E1'}`,
            pointerEvents: 'none',
          }}
        />
        <Box
          sx={{
            position: 'absolute',
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: `1px solid ${isOnline ? `${accentColor}28` : '#E2E8F0'}`,
            pointerEvents: 'none',
          }}
        />
        <Box
          className={isOnline ? 'radar-sweep-arm' : undefined}
          sx={{ position: 'absolute', inset: 0, borderRadius: '50%', pointerEvents: 'none' }}
        >
          {isOnline && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                background: `conic-gradient(from 0deg, transparent 275deg, ${accentColor}20 325deg, ${accentColor}55 360deg)`,
              }}
            />
          )}
          <Box
            sx={{
              position: 'absolute',
              left: '50%',
              bottom: '50%',
              width: 2.5,
              height: '49%',
              transform: 'translateX(-50%)',
              borderRadius: '999px',
              background: isOnline ? accentColor : '#94A3B8',
            }}
          />
        </Box>
        <Box
          sx={{
            position: 'relative',
            zIndex: 2,
            width: 14,
            height: 14,
            borderRadius: '50%',
            bgcolor: isOnline ? accentColor : '#94A3B8',
            border: '2.5px solid #FFFFFF',
            boxShadow: isOnline ? `0 0 0 4px ${accentColor}38` : '0 0 0 3px rgba(148, 163, 184, 0.2)',
          }}
        />
      </Box>
      <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.4 }}>
        {isOnline ? titleOnline : titleOffline}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 320, fontSize: '0.82rem' }}>
        {isOnline ? subtitleOnline : subtitleOffline}
      </Typography>
    </Box>
  );
}
