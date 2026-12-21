import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  Drawer,
  Grid,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Check as CheckIcon,
  CheckCircle as CheckCircleIcon,
  Close as CloseIcon,
  ContentCopy as ContentCopyIcon,
  Lock as LockIcon,
  Login as LoginIcon,
  OpenInNew as OpenInNewIcon,
  VerifiedUser as VerifiedUserIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';

export interface RegistrationCardData {
  accountIdLabel: string;
  accountId: string;
  username: string;
  fullName: string;
  mobileNumber: string;
  email?: string;
  password: string;
  sponsorName?: string;
  sponsorCode?: string;
  sponsorLabel?: string;
  loginUrl: string;
  loginUrlDisplay: string;
}

interface RegistrationSuccessCardProps {
  open: boolean;
  onClose: () => void;
  onPrimaryAction: () => void;
  primaryActionLabel: string;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  brandName: string;
  accentColor?: string;
  statusLabel?: string;
  data: RegistrationCardData | null;
}

export const RegistrationSuccessCard: React.FC<RegistrationSuccessCardProps> = ({
  open,
  onClose,
  onPrimaryAction,
  primaryActionLabel,
  secondaryActionLabel,
  onSecondaryAction,
  brandName,
  accentColor = '#FF8509',
  statusLabel = 'Pending Admin Activation',
  data,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [showPwd, setShowPwd] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!data) return null;

  const copyToClipboard = async (text: string, fieldKey: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedField(fieldKey);
      setTimeout(() => {
        setCopiedField((curr) => (curr === fieldKey ? null : curr));
      }, 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAll = () => {
    const lines = [
      `=== ${brandName.toUpperCase()} REGISTRATION DETAILS ===`,
      `${data.accountIdLabel}: ${data.accountId}`,
      `Username: ${data.username}`,
      `Full Name: ${data.fullName}`,
      `Mobile: +91 ${data.mobileNumber}`,
      data.email ? `Email: ${data.email}` : null,
      `Password: ${data.password}`,
      data.sponsorName ? `Sponsor: ${data.sponsorName}` : null,
      data.sponsorCode ? `Sponsor Code: ${data.sponsorCode}` : null,
      `Login URL: ${data.loginUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    void copyToClipboard(lines, 'all');
  };

  const fieldCard = (
    label: string,
    value: string,
    copyKey?: string,
    mono = false,
    extraAction?: React.ReactNode,
  ) => (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        py: 0.85,
        px: 1.25,
        bgcolor: '#FFFFFF',
        borderRadius: '8px',
        border: '1px solid #E2E8F0',
        minHeight: 46,
      }}
    >
      <Box sx={{ minWidth: 0, pr: 1, overflow: 'hidden' }}>
        <Typography
          variant="caption"
          sx={{
            color: '#64748B',
            fontWeight: 700,
            fontSize: '0.67rem',
            textTransform: 'uppercase',
            display: 'block',
            lineHeight: 1.2,
          }}
        >
          {label}
        </Typography>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 800,
            color: '#0F172A',
            fontFamily: mono ? 'monospace' : 'inherit',
            fontSize: '0.9rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {value}
        </Typography>
      </Box>
      <Stack direction="row" spacing={0.25} alignItems="center" flexShrink={0}>
        {extraAction}
        {copyKey && (
          <Tooltip title={copiedField === copyKey ? 'Copied!' : `Copy ${label}`} arrow>
            <IconButton
              size="small"
              onClick={() => void copyToClipboard(value, copyKey)}
              sx={{
                p: 0.5,
                color: copiedField === copyKey ? '#16A34A' : '#64748B',
                bgcolor: copiedField === copyKey ? '#ECFDF5' : 'transparent',
              }}
            >
              {copiedField === copyKey ? <CheckIcon sx={{ fontSize: 16 }} /> : <ContentCopyIcon sx={{ fontSize: 16 }} />}
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );

  const innerContent = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        maxHeight: isMobile ? '90dvh' : '88vh',
        overflow: 'hidden',
      }}
    >
      {isMobile && (
        <Box sx={{ pt: 1.25, pb: 0.5, display: 'flex', justifyContent: 'center', flexShrink: 0, bgcolor: '#FFFFFF' }}>
          <Box sx={{ width: 40, height: 4, borderRadius: 99, bgcolor: '#CBD5E1' }} />
        </Box>
      )}

      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="flex-start"
        sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 1, sm: 2.5 }, pb: 1.5, borderBottom: '1px solid #E2E8F0', flexShrink: 0, bgcolor: '#FFFFFF' }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: '10px',
              bgcolor: '#ECFDF5',
              color: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid #A7F3D0',
              flexShrink: 0,
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 24 }} />
          </Box>
          <Box>
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap">
              <Typography variant="h6" fontWeight={800} sx={{ color: '#0F172A', lineHeight: 1.2, fontSize: '1.08rem' }}>
                Registration Successful
              </Typography>
              <Chip
                label={statusLabel}
                size="small"
                sx={{
                  bgcolor: '#FFF7ED',
                  color: '#C2410C',
                  fontWeight: 700,
                  fontSize: '0.68rem',
                  height: 20,
                  border: '1px solid #FED7AA',
                }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: '#64748B' }}>
              Welcome, <strong>{data.fullName}</strong>. Please save your {brandName} credentials.
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" onClick={onClose} sx={{ color: '#94A3B8' }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          px: { xs: 2, sm: 3 },
          py: 2,
        }}
      >
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0', height: '100%' }}>
            <Typography
              variant="subtitle2"
              fontWeight={800}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: '#0F172A', mb: 1.25 }}
            >
              <LockIcon sx={{ fontSize: 16, color: accentColor }} />
              Login Credentials
            </Typography>
            <Stack spacing={1}>
              {fieldCard(data.accountIdLabel, data.accountId, 'accountId', true)}
              {fieldCard('Username (Mobile)', data.username, 'username', true)}
              {fieldCard(
                'Password',
                showPwd ? data.password : '••••••••',
                'password',
                showPwd,
                <Tooltip title={showPwd ? 'Hide password' : 'Show password'} arrow>
                  <IconButton size="small" onClick={() => setShowPwd((p) => !p)} sx={{ p: 0.5, color: '#64748B' }}>
                    {showPwd ? <VisibilityOff sx={{ fontSize: 16 }} /> : <Visibility sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Tooltip>,
              )}
              {data.email && fieldCard('Email', data.email, 'email')}
            </Stack>
          </Box>
        </Grid>

        <Grid item xs={12} sm={6}>
          <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: '#F8FAFC', border: '1px solid #E2E8F0', height: '100%' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
              <Typography
                variant="subtitle2"
                fontWeight={800}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: '#0F172A' }}
              >
                <VerifiedUserIcon sx={{ fontSize: 16, color: '#16A34A' }} />
                Sponsor &amp; Portal
              </Typography>
              {data.sponsorLabel && (
                <Chip
                  label={data.sponsorLabel}
                  size="small"
                  sx={{ bgcolor: '#ECFDF5', color: '#047857', fontWeight: 700, fontSize: '0.66rem', height: 20 }}
                />
              )}
            </Stack>
            <Stack spacing={1}>
              {fieldCard('Full Name', data.fullName)}
              {fieldCard('Mobile Number', `+91 ${data.mobileNumber}`, 'mobile', true)}
              {data.sponsorName && fieldCard('Sponsor Name', data.sponsorName)}
              {data.sponsorCode && fieldCard('Sponsor Code', data.sponsorCode, 'sponsorCode', true)}
              <Box
                sx={{
                  py: 0.85,
                  px: 1.25,
                  bgcolor: '#FFFFFF',
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: '#64748B', fontWeight: 700, fontSize: '0.67rem', textTransform: 'uppercase', display: 'block' }}
                >
                  Login Portal Link
                </Typography>
                <Box
                  component="a"
                  href={data.loginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{
                    color: accentColor,
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {data.loginUrlDisplay}
                  <OpenInNewIcon sx={{ fontSize: 14 }} />
                </Box>
              </Box>
            </Stack>
          </Box>
        </Grid>
      </Grid>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        spacing={1}
        sx={{
          mt: 2,
          p: 1.25,
          px: 1.5,
          borderRadius: '8px',
          bgcolor: '#FFFBEB',
          border: '1px solid #FEF3C7',
        }}
      >
        <Typography variant="caption" sx={{ color: '#92400E', fontWeight: 600 }}>
          Sign in at <strong>{data.loginUrlDisplay}</strong> with ID <strong>{data.accountId}</strong> to upload KYC.
        </Typography>
        <Button
          size="small"
          onClick={handleCopyAll}
          startIcon={copiedField === 'all' ? <CheckIcon sx={{ fontSize: 15, color: '#16A34A' }} /> : <ContentCopyIcon sx={{ fontSize: 15 }} />}
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            fontSize: '0.75rem',
            flexShrink: 0,
            bgcolor: copiedField === 'all' ? '#ECFDF5' : '#FFFFFF',
            color: copiedField === 'all' ? '#16A34A' : '#334155',
            border: `1px solid ${copiedField === 'all' ? '#86EFAC' : '#CBD5E1'}`,
            borderRadius: '6px',
            alignSelf: { xs: 'flex-start', sm: 'center' },
          }}
        >
          {copiedField === 'all' ? 'Copied All' : 'Copy All'}
        </Button>
      </Stack>

      </Box>

      <Stack
        direction={{ xs: 'column-reverse', sm: 'row' }}
        justifyContent="flex-end"
        spacing={1.25}
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.75,
          pb: isMobile ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : 2.25,
          borderTop: '1px solid #E2E8F0',
          flexShrink: 0,
          bgcolor: '#FFFFFF',
        }}
      >
        {secondaryActionLabel && onSecondaryAction && (
          <Button
            variant="outlined"
            component="a"
            href={data.loginUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onSecondaryAction}
            endIcon={<OpenInNewIcon sx={{ fontSize: 16 }} />}
            sx={{ fontWeight: 700, textTransform: 'none', borderRadius: '8px' }}
          >
            {secondaryActionLabel}
          </Button>
        )}
        <Button
          variant="contained"
          onClick={onPrimaryAction}
          startIcon={<LoginIcon sx={{ fontSize: 17 }} />}
          sx={{
            fontWeight: 800,
            textTransform: 'none',
            borderRadius: '8px',
            px: 3,
            bgcolor: accentColor,
            color: '#FFFFFF',
            '&:hover': { bgcolor: accentColor, opacity: 0.92 },
          }}
        >
          {primaryActionLabel}
        </Button>
      </Stack>
    </Box>
  );

  if (isMobile) {
    return (
      <Drawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        transitionDuration={{ enter: 260, exit: 200 }}
        PaperProps={{
          sx: {
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            maxHeight: '90dvh',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
      >
        {innerContent}
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: '16px',
          maxWidth: 720,
          overflow: 'hidden',
          boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.25)',
        },
      }}
    >
      <DialogContent sx={{ p: 0 }}>{innerContent}</DialogContent>
    </Dialog>
  );
};
