import React from 'react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { AlertCircle, Inbox } from 'lucide-react';

interface StateFeedbackProps {
  type: 'loading' | 'empty' | 'error';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const StateFeedback: React.FC<StateFeedbackProps> = ({
  type,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  if (type === 'loading') {
    return (
      <Stack alignItems="center" justifyContent="center" spacing={1.5} py={5} textAlign="center">
        <CircularProgress size={32} sx={{ color: '#DC2626' }} />
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
      </Stack>
    );
  }

  if (type === 'error') {
    return (
      <Alert
        severity="error"
        icon={<AlertCircle size={20} />}
        action={
          actionLabel && onAction ? (
            <Button color="inherit" size="small" onClick={onAction}>
              {actionLabel}
            </Button>
          ) : undefined
        }
        sx={{ borderRadius: 2 }}
      >
        <Typography variant="subtitle2" fontWeight={700}>
          {title}
        </Typography>
        {description && <Typography variant="body2">{description}</Typography>}
      </Alert>
    );
  }

  return (
    <Box
      sx={{
        p: 4,
        borderRadius: 3,
        border: '1px dashed #D1D5DB',
        bgcolor: '#FAFAFA',
        textAlign: 'center',
      }}
    >
      <Stack alignItems="center" spacing={1.2}>
        <Inbox size={32} color="#6B7280" />
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary" maxWidth={360}>
            {description}
          </Typography>
        )}
        {actionLabel && onAction && (
          <Button variant="contained" color="secondary" size="small" onClick={onAction} sx={{ mt: 1 }}>
            {actionLabel}
          </Button>
        )}
      </Stack>
    </Box>
  );
};
