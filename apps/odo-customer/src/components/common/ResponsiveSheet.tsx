import React from 'react';
import { Box, Drawer, IconButton, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';

export interface ResponsiveSheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerBg?: string;
  headerColor?: string;
  desktopWidth?: number;
  children: React.ReactNode;
}

/**
 * Slides up from the bottom on mobile, and slides in from the right on desktop.
 */
export const ResponsiveSheet: React.FC<ResponsiveSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  headerBg = '#FFFFFF',
  headerColor = '#0B0D0E',
  desktopWidth = 420,
  children,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Drawer
      anchor={isMobile ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
      transitionDuration={{ enter: 260, exit: 200 }}
      PaperProps={{
        sx: isMobile
          ? {
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              maxHeight: '92vh',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }
          : {
              width: desktopWidth,
              maxWidth: '94vw',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '-8px 0 32px rgba(11, 13, 14, 0.16)',
            },
      }}
    >
      {isMobile && (
        <Box sx={{ bgcolor: headerBg, pt: 1.1, pb: 0.25, display: 'flex', justifyContent: 'center' }}>
          <Box sx={{ width: 40, height: 4, borderRadius: 99, bgcolor: headerColor === '#FFFFFF' ? 'rgba(255,255,255,0.35)' : '#CBD5E1' }} />
        </Box>
      )}
      {title && (
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{
            px: 2.5,
            py: 1.75,
            bgcolor: headerBg,
            color: headerColor,
            borderBottom: headerBg === '#FFFFFF' ? '1px solid #E5E7EB' : 'none',
          }}
        >
          <Box>
            <Typography fontWeight={800} fontSize="1.05rem" component="div">{title}</Typography>
            {subtitle && (
              <Typography variant="caption" sx={{ opacity: 0.8 }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          <IconButton size="small" onClick={onClose} sx={{ color: headerColor }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
      )}
      <Box sx={{ p: 2.5, overflowY: 'auto', overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', flex: 1, pb: isMobile ? 'calc(20px + env(safe-area-inset-bottom, 0px))' : 2.5 }}>
        {children}
      </Box>
    </Drawer>
  );
};
