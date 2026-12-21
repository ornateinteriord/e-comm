import { useState, type FormEvent } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import {
  CheckCircle as VerifiedIcon,
  CheckCircleOutline as CheckIcon,
  ContentCopy as CopyIcon,
  Download as DownloadIcon,
  Lock as LockIcon,
  MyLocation as GpsIcon,
  OpenInNew as OpenIcon,
  UploadFile as UploadIcon,
  VerifiedUser as SponsorIcon,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { Tooltip } from '@mui/material';
import type {
  DeliveryAppReleaseInfo,
  HelperServiceType,
  PackersMoversScope,
  ServiceAreaScope,
  VayGoTruckSubType,
} from '@ornate/types';

export type FleetPartnerKind = 'rider' | 'vaygo' | 'taxi';

const API_BASE = import.meta.env.VITE_API_GATEWAY_URL
  ? `${import.meta.env.VITE_API_GATEWAY_URL.replace(/\/+$/, '')}/api/v1`
  : '/api/v1';

const DELIVERY_PORTAL_URL = (
  import.meta.env.VITE_DELIVERY_PORTAL_URL || 'https://delivery.eshopy.biz'
).replace(/\/+$/, '');

const VAYGO_PORTAL_URL = (
  import.meta.env.VITE_VAYGO_PARTNER_URL ||
  import.meta.env.VITE_VAYGO_APP_URL ||
  import.meta.env.VITE_VAYGO_PORTAL_URL ||
  'https://partner.vaygo.biz'
).replace(/\/+$/, '');

const ODOTAXI_PORTAL_URL = (
  import.meta.env.VITE_ODOTAXI_PARTNER_URL ||
  import.meta.env.VITE_ODOTAXI_APP_URL ||
  import.meta.env.VITE_ODOTAXI_PORTAL_URL ||
  'https://partner.odootaxi.com'
).replace(/\/+$/, '');

const DEFAULT_R2_APK_URL = 'https://pub-2672d8e5cfda4a9193da020fa13dc9ac.r2.dev/E-Shopy-Rider.apk';

const partnerApi = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 15000,
});

interface VehicleOption {
  value: string;
  label: string;
  subtitle?: string;
  image?: string;
  apiVehicleType?: string;
  truckSubType?: VayGoTruckSubType;
}

interface FleetMeta {
  title: string;
  subtitle: string;
  badgeText: string;
  accentColor: string;
  registerEndpoint: string;
  uploadEndpoint: string;
  partnerProgram?: 'rider' | 'vaygo';
  vehicleOptions: VehicleOption[];
  defaultVehicle: string;
  showModelField: boolean;
  showPermitField: boolean;
  requireDl: boolean;
  areaLabel: string;
  areaPlaceholder: string;
  postTitle: string;
  postNote: string;
  showRiderAppLinks: boolean;
  loginPortalUrl?: string;
  loginPortalLabel?: string;
}

const FLEET_CONFIG: Record<FleetPartnerKind, FleetMeta> = {
  rider: {
    title: 'E-Shopy Rider Registration',
    subtitle: 'Deliver local storefront orders across your city on Two-Wheeler (Gear or Non-Gear).',
    badgeText: 'E-COMMERCE FLEET',
    accentColor: '#0F766E',
    registerEndpoint: '/delivery/register',
    uploadEndpoint: '/delivery/me/documents',
    partnerProgram: 'rider',
    vehicleOptions: [
      {
        value: 'two_wheeler_gear',
        label: 'Gear Bike',
        subtitle: 'Two-Wheeler (Gear)',
        image: '/vehicles/rider-gear.jpg',
        apiVehicleType: 'two_wheeler_gear',
      },
      {
        value: 'two_wheeler_non_gear',
        label: 'Non-Gear',
        subtitle: 'Scooter / EV Two-Wheeler',
        image: '/vehicles/rider-non-gear.jpg',
        apiVehicleType: 'two_wheeler_non_gear',
      },
    ],
    defaultVehicle: 'two_wheeler_gear',
    showModelField: false,
    showPermitField: false,
    requireDl: true,
    areaLabel: 'Preferred Delivery Pincodes (comma separated)',
    areaPlaceholder: '560001, 560002, 560034',
    postTitle: 'E-Shopy Rider Application Submitted',
    postNote: 'Upload your KYC photos below so Admin can activate your Rider ID in Partner Accounts.',
    showRiderAppLinks: true,
  },
  vaygo: {
    title: 'E-Shopy VayGo Partner Registration',
    subtitle: 'Commercial goods transport — Mini 3W, 3 Wheeler, Tata Ace (with helper options), and Trucks up to 22ft.',
    badgeText: 'VAYGO LOGISTICS',
    accentColor: '#FF7900',
    registerEndpoint: '/delivery/register',
    uploadEndpoint: '/delivery/me/documents',
    partnerProgram: 'vaygo',
    vehicleOptions: [
      { value: 'mini_3w', label: 'Mini 3W', subtitle: '90 kg', image: '/vehicles/vaygo-mini-3w.jpg', apiVehicleType: 'mini_3w' },
      { value: 'auto', label: '3 Wheeler', subtitle: '500 kg', image: '/vehicles/vaygo-auto.jpg', apiVehicleType: 'auto' },
      { value: 'tata_ace', label: 'Tata Ace', subtitle: '750 kg · Helper option', image: '/vehicles/vaygo-tata-ace.jpg', apiVehicleType: 'tata_ace' },
      { value: 'pickup_8ft', label: 'Pickup 8ft', subtitle: '1200 kg', image: '/vehicles/vaygo-pickup-8ft.jpg', apiVehicleType: 'truck', truckSubType: 'pickup_8ft' },
      { value: 'pickup_9ft', label: 'Pickup 9ft', subtitle: '1700 kg', image: '/vehicles/vaygo-pickup-9ft.jpg', apiVehicleType: 'truck', truckSubType: 'pickup_9ft' },
      { value: 'tata_407', label: 'Tata 407', subtitle: '2500 kg', image: '/vehicles/vaygo-tata-407.jpg', apiVehicleType: 'truck', truckSubType: 'tata_407' },
      { value: 'truck_14ft', label: '14ft Truck', subtitle: '3500 kg', image: '/vehicles/vaygo-truck-14ft.jpg', apiVehicleType: 'truck', truckSubType: 'truck_14ft' },
      { value: 'truck_17ft', label: '17ft Truck', subtitle: '4500 kg', image: '/vehicles/vaygo-truck-17ft.jpg', apiVehicleType: 'truck', truckSubType: 'truck_17ft' },
      { value: 'truck_19ft', label: '19ft Truck', subtitle: '6000 kg', image: '/vehicles/vaygo-truck-19ft.jpg', apiVehicleType: 'truck', truckSubType: 'truck_19ft' },
      { value: 'truck_22ft', label: '22ft Truck', subtitle: '7000 kg', image: '/vehicles/vaygo-truck-22ft.jpg', apiVehicleType: 'truck', truckSubType: 'truck_22ft' },
    ],
    defaultVehicle: 'tata_ace',
    showModelField: true,
    showPermitField: true,
    requireDl: true,
    areaLabel: 'Preferred Operating Pincodes (comma separated)',
    areaPlaceholder: '560001, 560034, 560100',
    postTitle: 'E-Shopy VayGo Partner Application Submitted',
    postNote:
      'Upload your KYC documents below. Admin will activate and verify your VayGo partner account.',
    showRiderAppLinks: false,
    loginPortalUrl: VAYGO_PORTAL_URL,
    loginPortalLabel: 'Login to VayGo (www.vaygo.biz)',
  },
  taxi: {
    title: 'ODOO Taxi Partner Registration',
    subtitle: 'Join the ODOO Taxi passenger fleet for city cab rides, airport drops, and auto trips.',
    badgeText: 'PASSENGER MOBILITY',
    accentColor: '#CA8A04',
    registerEndpoint: '/taxi-partners/register',
    uploadEndpoint: '/taxi-partners/me/documents',
    vehicleOptions: [
      { value: 'auto', label: 'Auto', subtitle: '3-Seater Passenger', image: '/vehicles/taxi-auto.jpg' },
      { value: 'hatchback', label: 'Mini (Hatchback)', subtitle: '4-Seater Compact', image: '/vehicles/taxi-hatchback.jpg' },
      { value: 'sedan', label: 'Prime Sedan', subtitle: '4-Seater Comfort', image: '/vehicles/taxi-sedan.jpg' },
      { value: 'suv', label: 'Prime SUV', subtitle: '6–7 Seater Spacious', image: '/vehicles/taxi-suv.jpg' },
      { value: 'luxury', label: 'Executive Luxury', subtitle: 'Premium Sedan', image: '/vehicles/taxi-luxury.jpg' },
    ],
    defaultVehicle: 'sedan',
    showModelField: true,
    showPermitField: true,
    requireDl: true,
    areaLabel: 'Operating City Zones / Hubs (comma separated)',
    areaPlaceholder: 'Airport, MG Road, Indiranagar, Electronic City',
    postTitle: 'ODOO Taxi Partner Application Submitted',
    postNote: 'Upload your driving license, RC, and ID proof below for Admin verification & activation.',
    showRiderAppLinks: false,
    loginPortalUrl: ODOTAXI_PORTAL_URL,
    loginPortalLabel: 'Login to ODOO Taxi (odootaxi.com)',
  },
};

type KycDocKey =
  | 'drivingLicenseUrl'
  | 'vehicleRcUrl'
  | 'idProofUrl'
  | 'profilePhotoUrl'
  | 'permitUrl';

interface VerifiedSponsor {
  referralCode: string;
  referralName: string;
  referralType: string;
  label: string;
}

interface RegisteredPartnerResult {
  partnerId: string;
  name: string;
  mobileNumber: string;
  email?: string;
  vehicleType: string;
  vehicleNumber: string;
  status: string;
  kycStatus?: string;
  referralCode?: string;
  referralName?: string;
  referralType?: string;
  kycDocuments?: Record<string, string | undefined>;
}

function getErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { error?: { message?: string }; message?: string } } };
  return (
    axiosErr.response?.data?.error?.message ||
    axiosErr.response?.data?.message ||
    fallback
  );
}

interface FleetPartnerFormProps {
  kind: FleetPartnerKind;
  releaseInfo?: DeliveryAppReleaseInfo | null;
  embedded?: boolean;
}

export default function FleetPartnerForm({ kind, releaseInfo, embedded = false }: FleetPartnerFormProps) {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const cfg = FLEET_CONFIG[kind];

  const [name, setName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [vehicleType, setVehicleType] = useState(cfg.defaultVehicle);
  const [serviceScope, setServiceScope] = useState<ServiceAreaScope>('within_city');
  const [withHelper, setWithHelper] = useState(false);
  const [maxHelpers, setMaxHelpers] = useState(1);
  const [helperServiceType, setHelperServiceType] = useState<HelperServiceType>('both');
  const [packersMoversEnabled, setPackersMoversEnabled] = useState(false);
  const [packersMoversScope, setPackersMoversScope] = useState<PackersMoversScope>('both');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState('');
  const [commercialPermitNumber, setCommercialPermitNumber] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [serviceZones, setServiceZones] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [registeredPartner, setRegisteredPartner] = useState<RegisteredPartnerResult | null>(null);
  const [submittedPassword, setSubmittedPassword] = useState('');
  const [showCredPassword, setShowCredPassword] = useState(true);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<KycDocKey | null>(null);
  const [kycNotice, setKycNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Mandatory Sponsor / Referral state (required for VayGo & ODOO Taxi)
  const requiresSponsor = kind === 'vaygo' || kind === 'taxi';
  const [referralCode, setReferralCode] = useState('');
  const [verifyingSponsor, setVerifyingSponsor] = useState(false);
  const [verifiedSponsor, setVerifiedSponsor] = useState<VerifiedSponsor | null>(null);
  const [sponsorError, setSponsorError] = useState<string | null>(null);

  const handleVerifySponsor = async () => {
    const cleanCode = referralCode.trim();
    setSponsorError(null);
    setVerifiedSponsor(null);
    if (!cleanCode) {
      setSponsorError('Enter Sponsor / Referral code or 10-digit mobile number.');
      return;
    }
    const endpoint = kind === 'vaygo' ? '/vaygo/auth/verify-referral' : '/odotaxi/auth/verify-referral';
    setVerifyingSponsor(true);
    try {
      const resp = await partnerApi.get(endpoint, {
        params: { code: cleanCode, targetRole: 'partner' },
      });
      if (resp.data?.data) {
        setVerifiedSponsor(resp.data.data);
      } else {
        setSponsorError('Invalid or ineligible sponsor code.');
      }
    } catch (err) {
      setSponsorError(getErrorMessage(err, 'Invalid or ineligible sponsor code.'));
    } finally {
      setVerifyingSponsor(false);
    }
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedField(key);
      setTimeout(() => {
        setCopiedField((curr) => (curr === key ? null : curr));
      }, 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const isBicycle = kind === 'rider' && vehicleType === 'bicycle';

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleCaptureGps = () => {
    setFormError(null);
    if (!navigator.geolocation) {
      setFormError('Geolocation is not supported on this device.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setIsLocating(false);
      },
      () => {
        setFormError('Could not retrieve GPS location. You can still submit without coordinates.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errors: Record<string, string> = {};
    const digits = mobileNumber.replace(/\D/g, '').slice(-10);
    const resolvedVehicleNumber =
      vehicleNumber.trim().toUpperCase() || (isBicycle ? 'BICYCLE' : '');

    if (requiresSponsor && !verifiedSponsor) {
      errors.referralCode = 'Please enter and verify your Sponsor / Referral code first.';
      setFormError('Sponsor / Referral code verification is required before submitting.');
    }
    if (name.trim().length < 2) errors.name = 'Full name must be at least 2 characters.';
    if (digits.length !== 10) errors.mobileNumber = 'Enter a valid 10-digit mobile number.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
    if (!isBicycle && resolvedVehicleNumber.length < 3) {
      errors.vehicleNumber = 'Vehicle registration number is required.';
    }
    if (cfg.showModelField && vehicleModel.trim().length < 2) {
      errors.vehicleModel = 'Enter vehicle make & model (e.g., Bajaj RE, Swift Dzire).';
    }
    if (cfg.requireDl && drivingLicenseNumber.trim().length < 4) {
      errors.drivingLicenseNumber = 'Driving license number is required.';
    }
    if (!city.trim()) errors.city = 'City is required.';
    if (!stateName.trim()) errors.state = 'State is required.';
    if (pincode.trim().length !== 6) errors.pincode = 'Enter a valid 6-digit pincode.';

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const selectedOpt = cfg.vehicleOptions.find((o) => o.value === vehicleType);
      const apiVehicleType = selectedOpt?.apiVehicleType || vehicleType;
      const derivedTruckSubType = selectedOpt?.truckSubType;

      const payload: Record<string, unknown> = {
        ...(requiresSponsor && verifiedSponsor ? { referralCode: verifiedSponsor.referralCode } : {}),
        name: name.trim(),
        mobileNumber: digits,
        email: email.trim() || undefined,
        password,
        vehicleType: apiVehicleType,
        vehicleNumber: resolvedVehicleNumber,
        drivingLicenseNumber: drivingLicenseNumber.trim().toUpperCase() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        lat: coords?.lat,
        lng: coords?.lng,
      };

      if (cfg.partnerProgram) {
        payload.partnerProgram = cfg.partnerProgram;
        payload.servicePincodes = serviceZones;
      } else {
        payload.serviceAreas = serviceZones;
      }

      if (kind === 'vaygo') {
        payload.vaygoPreferences = {
          ...(derivedTruckSubType ? { truckSubType: derivedTruckSubType } : {}),
          serviceScope,
          ...(apiVehicleType === 'tata_ace'
            ? {
                helperConfig: withHelper
                  ? { withHelper: true, maxHelpers, serviceType: helperServiceType }
                  : { withHelper: false, maxHelpers: 0 },
              }
            : {}),
          packersMoversEnabled,
          ...(packersMoversEnabled ? { packersMoversScope } : {}),
        };
      }

      if (vehicleModel.trim()) payload.vehicleModel = vehicleModel.trim();
      if (commercialPermitNumber.trim()) {
        payload.commercialPermitNumber = commercialPermitNumber.trim().toUpperCase();
      }

      const resp = await partnerApi.post(cfg.registerEndpoint, payload);
      if (resp.data?.success && resp.data?.data) {
        setSubmittedPassword(password);
        setShowCredPassword(true);
        setRegistrationToken(resp.data.data.accessToken || null);
        setRegisteredPartner(resp.data.data.partner);
        setKycNotice(null);
      }
    } catch (err) {
      setFormError(getErrorMessage(err, 'Registration failed. Please review your details.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUploadDoc = async (docType: KycDocKey, file?: File) => {
    if (!file || !registrationToken) return;
    setUploadingField(docType);
    setKycNotice(null);
    try {
      const formData = new FormData();
      formData.append('docType', docType);
      formData.append('file', file);
      const resp = await partnerApi.post(cfg.uploadEndpoint, formData, {
        headers: {
          Authorization: `Bearer ${registrationToken}`,
          'Content-Type': 'multipart/form-data',
        },
      });
      if (resp.data?.success && resp.data?.data?.partner) {
        setRegisteredPartner(resp.data.data.partner);
        setKycNotice({ type: 'success', text: 'Document uploaded and attached to your application.' });
      }
    } catch (err) {
      setKycNotice({
        type: 'error',
        text: getErrorMessage(err, 'Document upload failed. Try a smaller image file.'),
      });
    } finally {
      setUploadingField(null);
    }
  };

  const handleReset = () => {
    setRegisteredPartner(null);
    setRegistrationToken(null);
    setSubmittedPassword('');
    setReferralCode('');
    setVerifiedSponsor(null);
    setSponsorError(null);
    setKycNotice(null);
    setFormError(null);
    setFieldErrors({});
    setName('');
    setMobileNumber('');
    setEmail('');
    setPassword('');
    setVehicleModel('');
    setVehicleNumber('');
    setWithHelper(false);
    setMaxHelpers(1);
    setHelperServiceType('both');
    setServiceScope('within_city');
    setPackersMoversEnabled(false);
    setPackersMoversScope('both');
    setDrivingLicenseNumber('');
    setCommercialPermitNumber('');
    setCity('');
    setStateName('');
    setPincode('');
    setServiceZones('');
    setCoords(null);
  };

  const docRows: Array<{ key: KycDocKey; label: string; hint: string }> = isBicycle
    ? [
        { key: 'idProofUrl', label: 'Government ID Proof', hint: 'Aadhaar, PAN, or Voter ID' },
        { key: 'profilePhotoUrl', label: 'Partner Photo', hint: 'Clear front-facing photo' },
      ]
    : [
        { key: 'drivingLicenseUrl', label: 'Driving License Photo', hint: 'Front side showing DL number & validity' },
        { key: 'vehicleRcUrl', label: 'Vehicle RC Photo', hint: 'Registration certificate matching plate number' },
        { key: 'idProofUrl', label: 'Government ID Proof', hint: 'Aadhaar, PAN, or Voter ID' },
        { key: 'profilePhotoUrl', label: 'Partner Photo', hint: 'Clear front-facing photo' },
        ...(kind === 'taxi'
          ? [{ key: 'permitUrl' as KycDocKey, label: 'Commercial Permit / Badge (Optional)', hint: 'Yellow-board permit or taxi badge' }]
          : []),
      ];

  const surfaceBg = isLight ? '#FFFFFF' : '#111827';
  const hairline = isLight ? '#E2E8F0' : 'rgba(255,255,255,0.1)';
  const apkDownloadHref = releaseInfo?.apkUrl?.trim() || DEFAULT_R2_APK_URL;

  if (registeredPartner) {
    const portalBase = cfg.loginPortalUrl?.replace(/\/+$/, '') || '';
    const portalLoginUrl = portalBase
      ? `${portalBase}/login?id=${encodeURIComponent(registeredPartner.partnerId)}`
      : `${DELIVERY_PORTAL_URL}/login`;
    const portalDisplay =
      kind === 'vaygo'
        ? 'partner.vaygo.biz/login'
        : kind === 'taxi'
          ? 'partner.odootaxi.com/login'
          : 'delivery.eshopy.biz/login';
    const sponsorNameVal = registeredPartner.referralName || verifiedSponsor?.referralName || '';
    const sponsorCodeVal = registeredPartner.referralCode || verifiedSponsor?.referralCode || '';
    const credEmail = registeredPartner.email || email.trim();

    const copyAllPartner = () => {
      const lines = [
        `=== ${cfg.title.toUpperCase()} ===`,
        `Partner / Customer ID: ${registeredPartner.partnerId}`,
        `Username (Mobile): ${registeredPartner.mobileNumber}`,
        `Full Name: ${registeredPartner.name}`,
        credEmail ? `Email: ${credEmail}` : null,
        submittedPassword ? `Password: ${submittedPassword}` : null,
        sponsorNameVal ? `Sponsor Name: ${sponsorNameVal}` : null,
        sponsorCodeVal ? `Sponsor Code: ${sponsorCodeVal}` : null,
        `Login URL: ${portalLoginUrl}`,
      ]
        .filter(Boolean)
        .join('\n');
      void copyToClipboard(lines, 'all');
    };

    const credRow = (
      label: string,
      value: string,
      copyKey?: string,
      mono = false,
      extra?: React.ReactNode,
    ) => (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          py: 0.85,
          px: 1.25,
          bgcolor: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.04)',
          borderRadius: '8px',
          border: `1px solid ${hairline}`,
          minHeight: 46,
        }}
      >
        <Box sx={{ minWidth: 0, pr: 1, overflow: 'hidden' }}>
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontWeight: 700, fontSize: '0.67rem', textTransform: 'uppercase', display: 'block', lineHeight: 1.2 }}
          >
            {label}
          </Typography>
          <Typography
            variant="body2"
            sx={{
              fontWeight: 800,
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
          {extra}
          {copyKey && (
            <Tooltip title={copiedField === copyKey ? 'Copied!' : `Copy ${label}`} arrow>
              <IconButton
                size="small"
                onClick={() => void copyToClipboard(value, copyKey)}
                sx={{ p: 0.5, color: copiedField === copyKey ? '#16A34A' : 'text.secondary' }}
              >
                {copiedField === copyKey ? <CheckIcon fontSize="small" /> : <CopyIcon sx={{ fontSize: 16 }} />}
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </Box>
    );

    return (
      <Paper
        elevation={0}
        sx={
          embedded
            ? { p: 0, bgcolor: 'transparent' }
            : { p: { xs: 2.25, sm: 3.5 }, borderRadius: '10px', border: `1px solid ${hairline}`, bgcolor: surfaceBg }
        }
      >
        <Stack spacing={2.5}>
          {/* Header Banner */}
          <Paper
            elevation={0}
            sx={{
              p: 2,
              borderRadius: '12px',
              border: '1.5px solid #10B981',
              bgcolor: isLight ? '#ECFDF5' : 'rgba(16, 185, 129, 0.1)',
            }}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.25} alignItems={{ sm: 'center' }}>
              <Stack direction="row" spacing={1.25} alignItems="center">
                <CheckIcon sx={{ fontSize: 32, color: '#059669' }} />
                <Box>
                  <Typography variant="overline" sx={{ color: '#047857', fontWeight: 800, display: 'block', lineHeight: 1.2 }}>
                    REGISTRATION SUCCESSFUL
                  </Typography>
                  <Typography variant="h6" fontWeight={900} sx={{ lineHeight: 1.2 }}>
                    {cfg.postTitle}
                  </Typography>
                </Box>
              </Stack>
              <Chip
                size="small"
                color="warning"
                label="PENDING ADMIN ACTIVATION"
                sx={{ fontWeight: 800, alignSelf: { xs: 'flex-start', sm: 'center' } }}
              />
            </Stack>
          </Paper>

          {/* Detailed Credentials Card (E-Shopy Style) */}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: isLight ? '#F8FAFC' : 'rgba(255,255,255,0.03)', border: `1px solid ${hairline}`, height: '100%' }}>
                <Typography variant="subtitle2" fontWeight={800} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}>
                  <LockIcon sx={{ fontSize: 16, color: cfg.accentColor }} />
                  Login Credentials
                </Typography>
                <Stack spacing={1}>
                  {credRow('Partner / Customer ID', registeredPartner.partnerId, 'partnerId', true)}
                  {credRow('Username (Mobile)', registeredPartner.mobileNumber, 'username', true)}
                  {submittedPassword &&
                    credRow(
                      'Password',
                      showCredPassword ? submittedPassword : '••••••••',
                      'password',
                      showCredPassword,
                      <IconButton size="small" onClick={() => setShowCredPassword((p) => !p)} sx={{ p: 0.5, color: 'text.secondary' }}>
                        {showCredPassword ? <VisibilityOff sx={{ fontSize: 16 }} /> : <Visibility sx={{ fontSize: 16 }} />}
                      </IconButton>,
                    )}
                  {credEmail && credRow('Email Address', credEmail, 'email')}
                </Stack>
              </Box>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Box sx={{ p: 1.75, borderRadius: '12px', bgcolor: isLight ? '#F8FAFC' : 'rgba(255,255,255,0.03)', border: `1px solid ${hairline}`, height: '100%' }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }}>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <SponsorIcon sx={{ fontSize: 16, color: '#16A34A' }} />
                    Sponsor &amp; Portal
                  </Typography>
                  {verifiedSponsor && (
                    <Chip size="small" label={verifiedSponsor.label} sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700, bgcolor: '#ECFDF5', color: '#047857' }} />
                  )}
                </Stack>
                <Stack spacing={1}>
                  {credRow('Full Name', registeredPartner.name)}
                  {credRow('Mobile Number', `+91 ${registeredPartner.mobileNumber}`, 'mobile', true)}
                  {sponsorNameVal && credRow('Sponsor Name', sponsorNameVal)}
                  {sponsorCodeVal && credRow('Sponsor Code', sponsorCodeVal, 'sponsorCode', true)}
                  <Box sx={{ py: 0.85, px: 1.25, bgcolor: isLight ? '#FFFFFF' : 'rgba(255,255,255,0.04)', borderRadius: '8px', border: `1px solid ${hairline}` }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, fontSize: '0.67rem', textTransform: 'uppercase', display: 'block' }}>
                      Partner Login URL
                    </Typography>
                    <Box
                      component="a"
                      href={portalLoginUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{
                        color: cfg.accentColor,
                        fontWeight: 800,
                        fontSize: '0.85rem',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 0.5,
                        '&:hover': { textDecoration: 'underline' },
                      }}
                    >
                      {portalDisplay}
                      <OpenIcon sx={{ fontSize: 14 }} />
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
            sx={{ p: 1.25, px: 1.5, borderRadius: '8px', bgcolor: isLight ? '#FFFBEB' : 'rgba(245,158,11,0.12)', border: '1px solid #FEF3C7' }}
          >
            <Typography variant="caption" sx={{ color: isLight ? '#92400E' : '#FDE68A', fontWeight: 600 }}>
              Save your Partner ID (<strong>{registeredPartner.partnerId}</strong>) and password to log in at <strong>{portalDisplay}</strong>.
            </Typography>
            <Button
              size="small"
              onClick={copyAllPartner}
              startIcon={copiedField === 'all' ? <CheckIcon fontSize="small" color="success" /> : <CopyIcon sx={{ fontSize: 15 }} />}
              sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.75rem', bgcolor: isLight ? '#FFFFFF' : 'transparent', border: `1px solid ${hairline}`, borderRadius: '6px', flexShrink: 0 }}
            >
              {copiedField === 'all' ? 'Copied All' : 'Copy All'}
            </Button>
          </Stack>

          <Typography variant="body2" color="text.secondary">
            {cfg.postNote}
          </Typography>

          {kycNotice && (
            <Alert severity={kycNotice.type} onClose={() => setKycNotice(null)} sx={{ borderRadius: '8px' }}>
              {kycNotice.text}
            </Alert>
          )}

          <Box>
            <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
              Upload KYC Documents
            </Typography>
            <Grid container spacing={1.5}>
              {docRows.map((doc) => {
                const uploadedUrl = registeredPartner.kycDocuments?.[doc.key];
                const isUploading = uploadingField === doc.key;
                return (
                  <Grid item xs={12} sm={6} key={doc.key}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 1.5,
                        borderRadius: '8px',
                        border: `1px solid ${uploadedUrl ? '#10B981' : hairline}`,
                        bgcolor: isLight ? '#F8FAFC' : 'rgba(255,255,255,0.03)',
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={800}>
                            {doc.label}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {doc.hint}
                          </Typography>
                        </Box>
                        {uploadedUrl && <CheckIcon color="success" fontSize="small" />}
                      </Stack>
                      <Button
                        component="label"
                        size="small"
                        variant={uploadedUrl ? 'outlined' : 'contained'}
                        fullWidth
                        disabled={isUploading}
                        startIcon={isUploading ? <CircularProgress size={14} color="inherit" /> : <UploadIcon />}
                        sx={{
                          fontWeight: 700,
                          textTransform: 'none',
                          bgcolor: uploadedUrl ? undefined : '#FF7900',
                          '&:hover': { bgcolor: uploadedUrl ? undefined : '#E85D04' },
                        }}
                      >
                        {isUploading ? 'Uploading...' : uploadedUrl ? 'Replace Photo' : 'Upload Photo'}
                        <input
                          hidden
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadDoc(doc.key, e.target.files?.[0])}
                        />
                      </Button>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          </Box>

          <Divider />

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} justifyContent="space-between">
            {cfg.showRiderAppLinks ? (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                <Button
                  variant="contained"
                  startIcon={<DownloadIcon />}
                  onClick={() => window.open(apkDownloadHref, '_blank', 'noopener,noreferrer')}
                  sx={{ bgcolor: '#172B30', fontWeight: 700, textTransform: 'none', '&:hover': { bgcolor: '#0E1C20' } }}
                >
                  {releaseInfo?.versionName ? `Download Rider APK (v${releaseInfo.versionName})` : 'Download Rider APK'}
                </Button>
                <Button
                  variant="outlined"
                  component="a"
                  href={DELIVERY_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  endIcon={<OpenIcon fontSize="small" />}
                  sx={{ fontWeight: 700, textTransform: 'none' }}
                >
                  Rider Portal (delivery.eshopy.biz)
                </Button>
              </Stack>
            ) : cfg.loginPortalUrl ? (
              <Button
                variant="contained"
                component="a"
                href={`${cfg.loginPortalUrl.replace(/\/+$/, '')}/login?id=${encodeURIComponent(registeredPartner.partnerId)}`}
                target="_blank"
                rel="noopener noreferrer"
                endIcon={<OpenIcon fontSize="small" />}
                sx={{
                  bgcolor: cfg.accentColor,
                  fontWeight: 700,
                  textTransform: 'none',
                  '&:hover': { bgcolor: cfg.accentColor, opacity: 0.92 },
                }}
              >
                {kind === 'vaygo'
                  ? 'Login at partner.vaygo.biz'
                  : kind === 'taxi'
                    ? 'Login at partner.odootaxi.com'
                    : cfg.loginPortalLabel || 'Login'}
              </Button>
            ) : null}
            <Button variant="text" onClick={handleReset} sx={{ fontWeight: 700, textTransform: 'none' }}>
              Register Another Partner
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }

  return (
    <Paper
      elevation={0}
      sx={
        embedded
          ? { p: 0, bgcolor: 'transparent' }
          : { p: { xs: 2.25, sm: 3.5 }, borderRadius: '10px', border: `1px solid ${hairline}`, bgcolor: surfaceBg }
      }
    >
      <Box component="form" onSubmit={handleSubmit} noValidate>
        {!embedded && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.5,
            pb: 2,
            mb: 2.5,
            borderBottom: `1px solid ${hairline}`,
          }}
        >
          <Box>
            <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap">
              {(kind === 'vaygo' || kind === 'taxi') && (
                <Box
                  component="img"
                  src={kind === 'vaygo' ? '/vaygo-partner-logo.png' : '/odootaxi-partner-logo.png'}
                  alt={kind === 'vaygo' ? 'VayGo Partner' : 'ODOO Taxi Partner'}
                  sx={{
                    height: 36,
                    width: 'auto',
                    objectFit: 'contain',
                    bgcolor: '#FFFFFF',
                    px: 0.75,
                    py: 0.25,
                    borderRadius: '8px',
                    border: `1px solid ${hairline}`,
                  }}
                />
              )}
              <Chip
                size="small"
                label={cfg.badgeText}
                sx={{
                  height: 22,
                  fontSize: '0.66rem',
                  fontWeight: 800,
                  bgcolor: `${cfg.accentColor}1A`,
                  color: cfg.accentColor,
                  border: `1px solid ${cfg.accentColor}44`,
                }}
              />
              <Typography variant="h6" fontWeight={900} sx={{ fontSize: { xs: '1.05rem', sm: '1.2rem' } }}>
                {cfg.title}
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
              {cfg.subtitle}
            </Typography>
          </Box>
          {cfg.showRiderAppLinks ? (
            <Typography variant="caption" color="text.secondary">
              Already active?{' '}
              <Box
                component="a"
                href={DELIVERY_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: '#FF7900', fontWeight: 700, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                Sign in at delivery.eshopy.biz
              </Box>
            </Typography>
          ) : cfg.loginPortalUrl ? (
            <Typography variant="caption" color="text.secondary">
              Already active?{' '}
              <Box
                component="a"
                href={cfg.loginPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: cfg.accentColor, fontWeight: 700, textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                {cfg.loginPortalLabel || 'Sign in'}
              </Box>
            </Typography>
          ) : null}
        </Box>
        )}

        {formError && (
          <Alert severity="error" sx={{ mb: 2.5, borderRadius: '8px' }}>
            {formError}
          </Alert>
        )}

        {requiresSponsor && (
          <Box
            sx={{
              p: 2,
              mb: 3,
              borderRadius: '10px',
              bgcolor: isLight ? '#F8FAFC' : 'rgba(255,255,255,0.03)',
              border: `1.5px solid ${verifiedSponsor ? '#10B981' : fieldErrors.referralCode ? '#EF4444' : hairline}`,
            }}
          >
            <Typography
              variant="subtitle2"
              fontWeight={800}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}
            >
              <SponsorIcon sx={{ fontSize: 18, color: verifiedSponsor ? '#10B981' : cfg.accentColor }} />
              Sponsor / Referral Code * (Code or 10-Digit Mobile)
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
              <TextField
                fullWidth
                required
                size="small"
                placeholder={kind === 'vaygo' ? 'e.g. DLV00001 or 9876543210' : 'e.g. TAX00001 or 9876543210'}
                value={referralCode}
                error={Boolean(fieldErrors.referralCode || sponsorError)}
                onChange={(e) => {
                  setReferralCode(e.target.value);
                  setVerifiedSponsor(null);
                  setSponsorError(null);
                  clearFieldError('referralCode');
                }}
              />
              <Button
                type="button"
                variant="contained"
                disabled={verifyingSponsor || !referralCode.trim()}
                onClick={() => void handleVerifySponsor()}
                sx={{
                  minWidth: 120,
                  fontWeight: 800,
                  textTransform: 'none',
                  borderRadius: '8px',
                  bgcolor: cfg.accentColor,
                  '&:hover': { bgcolor: cfg.accentColor, opacity: 0.92 },
                }}
              >
                {verifyingSponsor ? <CircularProgress size={18} color="inherit" /> : 'Verify'}
              </Button>
            </Stack>
            {verifiedSponsor && (
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1, color: '#047857' }}>
                <VerifiedIcon sx={{ fontSize: 18 }} />
                <Typography variant="caption" fontWeight={800}>
                  Verified: {verifiedSponsor.referralName} ({verifiedSponsor.label})
                </Typography>
              </Stack>
            )}
            {(sponsorError || fieldErrors.referralCode) && (
              <Typography variant="caption" color="error" fontWeight={700} display="block" sx={{ mt: 0.75 }}>
                {sponsorError || fieldErrors.referralCode}
              </Typography>
            )}
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
              {kind === 'vaygo'
                ? 'Eligible sponsors: E-Shopy Vendor, E-Shopy User, or VayGo Partner.'
                : 'Eligible sponsors: E-Shopy Vendor, E-Shopy User, or ODOO Taxi Partner.'}
            </Typography>
          </Box>
        )}

        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
          1. Partner Account Details
        </Typography>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              required
              size="small"
              label="Full Name"
              value={name}
              error={Boolean(fieldErrors.name)}
              helperText={fieldErrors.name}
              onChange={(e) => {
                clearFieldError('name');
                setName(e.target.value);
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              required
              size="small"
              label="Mobile Number"
              placeholder="10-digit mobile"
              value={mobileNumber}
              error={Boolean(fieldErrors.mobileNumber)}
              helperText={fieldErrors.mobileNumber}
              onChange={(e) => {
                clearFieldError('mobileNumber');
                setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
              }}
              inputProps={{ maxLength: 10, inputMode: 'numeric' }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Typography variant="body2" fontWeight={700} color="text.secondary">
                      +91
                    </Typography>
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="email"
              label="Email (Optional)"
              value={email}
              error={Boolean(fieldErrors.email)}
              helperText={fieldErrors.email}
              onChange={(e) => {
                clearFieldError('email');
                setEmail(e.target.value);
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              required
              size="small"
              type={showPassword ? 'text' : 'password'}
              label="Password (min 6 chars)"
              value={password}
              error={Boolean(fieldErrors.password)}
              helperText={fieldErrors.password}
              onChange={(e) => {
                clearFieldError('password');
                setPassword(e.target.value);
              }}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
        </Grid>

        <Divider sx={{ my: 2.5 }} />

        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
          2. Vehicle &amp; License Credentials
        </Typography>
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12}>
            <Typography variant="caption" fontWeight={800} sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
              Select Vehicle Type *
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns:
                  kind === 'rider'
                    ? 'repeat(2, minmax(0, 1fr))'
                    : { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))' },
                gap: 1.25,
              }}
            >
              {cfg.vehicleOptions.map((opt) => {
                const selected = vehicleType === opt.value;
                return (
                  <Paper
                    key={opt.value}
                    elevation={0}
                    role="button"
                    tabIndex={0}
                    onClick={() => setVehicleType(opt.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setVehicleType(opt.value);
                      }
                    }}
                    sx={{
                      p: 1.25,
                      cursor: 'pointer',
                      textAlign: 'center',
                      borderRadius: '10px',
                      border: selected ? `2px solid ${cfg.accentColor}` : `1px solid ${hairline}`,
                      bgcolor: selected
                        ? isLight
                          ? `${cfg.accentColor}0F`
                          : `${cfg.accentColor}22`
                        : isLight
                          ? '#FFFFFF'
                          : 'rgba(255,255,255,0.02)',
                      boxShadow: selected ? `0 4px 14px ${cfg.accentColor}24` : 'none',
                      transition: 'all 0.15s ease',
                      '&:hover': {
                        borderColor: cfg.accentColor,
                      },
                    }}
                  >
                    {opt.image && (
                      <Box
                        sx={{
                          bgcolor: '#FFFFFF',
                          borderRadius: '8px',
                          p: 0.5,
                          mb: 0.75,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Box
                          component="img"
                          src={opt.image}
                          alt={opt.label}
                          sx={{
                            width: '100%',
                            maxWidth: kind === 'rider' ? 116 : 96,
                            height: kind === 'rider' ? 88 : 68,
                            objectFit: 'contain',
                            display: 'block',
                          }}
                        />
                      </Box>
                    )}
                    <Typography variant="body2" fontWeight={800} sx={{ fontSize: '0.82rem', lineHeight: 1.2 }}>
                      {opt.label}
                    </Typography>
                    {opt.subtitle && (
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ fontSize: '0.69rem', mt: 0.2 }}>
                        {opt.subtitle}
                      </Typography>
                    )}
                  </Paper>
                );
              })}
            </Box>
          </Grid>
          {cfg.showModelField && (
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                required
                size="small"
                label="Vehicle Make & Model"
                placeholder={kind === 'taxi' ? 'e.g., Swift Dzire, Bajaj RE' : 'e.g., Tata Ace, Activa 6G'}
                value={vehicleModel}
                error={Boolean(fieldErrors.vehicleModel)}
                helperText={fieldErrors.vehicleModel}
                onChange={(e) => {
                  clearFieldError('vehicleModel');
                  setVehicleModel(e.target.value);
                }}
              />
            </Grid>
          )}
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              required={!isBicycle}
              size="small"
              label={isBicycle ? 'Bicycle / Frame Tag (Optional)' : 'Vehicle Registration Number'}
              placeholder={isBicycle ? 'BICYCLE' : 'KA01AB1234'}
              value={vehicleNumber}
              error={Boolean(fieldErrors.vehicleNumber)}
              helperText={fieldErrors.vehicleNumber}
              onChange={(e) => {
                clearFieldError('vehicleNumber');
                setVehicleNumber(e.target.value.toUpperCase());
              }}
            />
          </Grid>
          <Grid item xs={12} sm={cfg.showPermitField ? 6 : 6}>
            <TextField
              fullWidth
              required={cfg.requireDl}
              size="small"
              label={isBicycle ? 'Driving License Number (Optional)' : 'Driving License Number'}
              placeholder="DL-XXXXXXXXXXXX"
              value={drivingLicenseNumber}
              error={Boolean(fieldErrors.drivingLicenseNumber)}
              helperText={fieldErrors.drivingLicenseNumber}
              onChange={(e) => {
                clearFieldError('drivingLicenseNumber');
                setDrivingLicenseNumber(e.target.value.toUpperCase());
              }}
            />
          </Grid>
          {cfg.showPermitField && (
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="Commercial Permit / Badge Number (Optional)"
                placeholder="Yellow-board / commercial permit ID"
                value={commercialPermitNumber}
                onChange={(e) => setCommercialPermitNumber(e.target.value.toUpperCase())}
              />
            </Grid>
          )}

        </Grid>

        {kind === 'vaygo' && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
              Service &amp; Helper Preferences
            </Typography>
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  fullWidth
                  required
                  size="small"
                  label="Where do you want to provide service?"
                  value={serviceScope}
                  onChange={(e) => setServiceScope(e.target.value as ServiceAreaScope)}
                >
                  <MenuItem value="within_city">Within City Only</MenuItem>
                  <MenuItem value="outstation">Outstation Only (Different Cities)</MenuItem>
                  <MenuItem value="both">Both / Any (Within City &amp; Outstation)</MenuItem>
                </TextField>
              </Grid>

              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Enable Packers & Movers?"
                  value={packersMoversEnabled ? 'yes' : 'no'}
                  onChange={(e) => setPackersMoversEnabled(e.target.value === 'yes')}
                >
                  <MenuItem value="no">No (Default)</MenuItem>
                  <MenuItem value="yes">Yes — Accept Packers &amp; Movers</MenuItem>
                </TextField>
              </Grid>

              {packersMoversEnabled && (
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    fullWidth
                    required
                    size="small"
                    label="Packers & Movers Preferred Scope"
                    value={packersMoversScope}
                    onChange={(e) => setPackersMoversScope(e.target.value as PackersMoversScope)}
                  >
                    <MenuItem value="within_city">Within City</MenuItem>
                    <MenuItem value="between_city">Between Cities</MenuItem>
                    <MenuItem value="both">Both / Any</MenuItem>
                  </TextField>
                </Grid>
              )}

              {vehicleType === 'tata_ace' && (
                <>
                  <Grid item xs={12}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2,
                        borderRadius: '8px',
                        border: '1px solid #fed7aa',
                        bgcolor: isLight ? '#fff7ed' : 'rgba(255,121,0,0.08)',
                      }}
                    >
                      <Typography variant="caption" fontWeight={800} sx={{ color: '#ea580c', display: 'block', mb: 1.5 }}>
                        TATA ACE HELPER OPTIONS (MAX 5 HELPERS)
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Helper Availability"
                            value={withHelper ? 'yes' : 'no'}
                            onChange={(e) => setWithHelper(e.target.value === 'yes')}
                          >
                            <MenuItem value="no">Without Helper</MenuItem>
                            <MenuItem value="yes">With Helper</MenuItem>
                          </TextField>
                        </Grid>

                        {withHelper && (
                          <>
                            <Grid item xs={12} sm={4}>
                              <TextField
                                select
                                fullWidth
                                required
                                size="small"
                                label="Number of Helpers (Max 5)"
                                value={maxHelpers}
                                onChange={(e) => setMaxHelpers(Number(e.target.value))}
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <MenuItem key={n} value={n}>
                                    {n} {n === 1 ? 'Helper' : 'Helpers'}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </Grid>
                            <Grid item xs={12} sm={4}>
                              <TextField
                                select
                                fullWidth
                                required
                                size="small"
                                label="Helper Service Type"
                                value={helperServiceType}
                                onChange={(e) => setHelperServiceType(e.target.value as HelperServiceType)}
                              >
                                <MenuItem value="loading">Loading Only</MenuItem>
                                <MenuItem value="unloading">Unloading Only</MenuItem>
                                <MenuItem value="both">Both (Loading + Unloading)</MenuItem>
                              </TextField>
                            </Grid>
                          </>
                        )}
                      </Grid>
                    </Paper>
                  </Grid>
                </>
              )}
            </Grid>
          </>
        )}

        <Divider sx={{ my: 2.5 }} />

        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.5 }}>
          3. Base City &amp; Operating Zone
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              required
              size="small"
              label="City"
              value={city}
              error={Boolean(fieldErrors.city)}
              helperText={fieldErrors.city}
              onChange={(e) => {
                clearFieldError('city');
                setCity(e.target.value);
              }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              required
              size="small"
              label="State"
              value={stateName}
              error={Boolean(fieldErrors.state)}
              helperText={fieldErrors.state}
              onChange={(e) => {
                clearFieldError('state');
                setStateName(e.target.value);
              }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              required
              size="small"
              label="Base Pincode"
              value={pincode}
              error={Boolean(fieldErrors.pincode)}
              helperText={fieldErrors.pincode}
              onChange={(e) => {
                clearFieldError('pincode');
                setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
              }}
              inputProps={{ maxLength: 6, inputMode: 'numeric' }}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              size="small"
              label={cfg.areaLabel}
              placeholder={cfg.areaPlaceholder}
              value={serviceZones}
              onChange={(e) => setServiceZones(e.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Button
                type="button"
                variant="outlined"
                size="small"
                startIcon={isLocating ? <CircularProgress size={14} /> : <GpsIcon />}
                disabled={isLocating}
                onClick={handleCaptureGps}
                sx={{ textTransform: 'none', fontWeight: 700, alignSelf: 'flex-start' }}
              >
                {coords ? `GPS Captured (${coords.lat}, ${coords.lng})` : 'Capture Current GPS Coordinates'}
              </Button>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={isSubmitting}
                sx={{
                  bgcolor: '#FF7900',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  px: 3.5,
                  py: 1.2,
                  borderRadius: '8px',
                  textTransform: 'none',
                  '&:hover': { bgcolor: '#E85D04' },
                }}
              >
                {isSubmitting ? 'Submitting Application...' : 'Submit Partner Application'}
              </Button>
            </Stack>
          </Grid>
        </Grid>
      </Box>
    </Paper>
  );
}
