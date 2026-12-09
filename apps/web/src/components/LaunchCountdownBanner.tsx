import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import confetti from "canvas-confetti";
import { Box, Button, Chip, Container, Stack, Typography, useTheme } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import SparkleIcon from "@mui/icons-material/AutoAwesome";
import CalendarIcon from "@mui/icons-material/CalendarMonth";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CheckIcon from "@mui/icons-material/Check";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";

/** Target timestamp: January 1, 2027 00:00:00 IST */
export const LAUNCH_TARGET_MS = new Date("2027-01-01T00:00:00+05:30").getTime();

/** Celebration fires only within 5 seconds of crossing zero so later reloads stay calm. */
export const CELEBRATION_WINDOW_MS = 5000;

export const LAUNCH_PROMO_CODE = "WELCOME2027";

export const LAUNCH_CONFETTI_COLORS = [
  "#F97316", // Brand orange
  "#FB923C", // Light orange
  "#FACC15", // Festive gold
  "#FFFFFF", // Crisp white
];

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLive: boolean;
}

export function getCountdownParts(
  targetMs: number = LAUNCH_TARGET_MS,
  nowMs: number = Date.now(),
): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isLive: true };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return { days, hours, minutes, seconds, isLive: false };
}

/**
 * Returns true only right when the countdown crosses zero (`diff <= 0 && diff > -5000`),
 * preventing celebration replays on subsequent page refreshes after launch day.
 */
export function shouldTriggerLaunchCelebration(
  targetMs: number = LAUNCH_TARGET_MS,
  nowMs: number = Date.now(),
): boolean {
  const diff = targetMs - nowMs;
  return diff <= 0 && diff > -CELEBRATION_WINDOW_MS;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function fireLaunchConfetti(bannerEl: HTMLElement | null, compact: boolean): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "1400";
  document.body.appendChild(canvas);

  if (!canvas.getContext("2d")) {
    canvas.remove();
    return;
  }

  const cannon = confetti.create(canvas, {
    resize: true,
    useWorker: false,
    disableForReducedMotion: true,
  });

  const rect = bannerEl?.getBoundingClientRect();
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const hasVisibleRect = Boolean(rect && rect.width > 0 && rect.height > 0);

  const originY = hasVisibleRect
    ? Math.min(0.85, Math.max(0.12, (rect!.top + rect!.height * 0.55) / vh))
    : 0.32;
  const leftOriginX = hasVisibleRect
    ? Math.min(0.45, Math.max(0.02, (rect!.left + 12) / vw))
    : 0.08;
  const rightOriginX = hasVisibleRect
    ? Math.max(0.55, Math.min(0.98, (rect!.right - 12) / vw))
    : 0.92;

  const primaryCount = compact ? 42 : 64;
  const accentCount = compact ? 22 : 34;
  const baseVelocity = compact ? 42 : 52;
  const accentVelocity = compact ? 30 : 38;

  const sharedOptions = {
    colors: LAUNCH_CONFETTI_COLORS,
    disableForReducedMotion: true,
    ticks: 260,
    zIndex: 1400,
  };

  const promises = [
    // Left-edge dual-layer cannon
    cannon({
      ...sharedOptions,
      particleCount: primaryCount,
      angle: 55,
      spread: 62,
      startVelocity: baseVelocity,
      decay: 0.91,
      gravity: 0.78,
      scalar: 1.05,
      origin: { x: leftOriginX, y: originY },
    }),
    cannon({
      ...sharedOptions,
      particleCount: accentCount,
      angle: 42,
      spread: 78,
      startVelocity: accentVelocity,
      decay: 0.92,
      gravity: 0.72,
      scalar: 0.9,
      origin: { x: leftOriginX, y: originY },
    }),
    // Right-edge dual-layer cannon
    cannon({
      ...sharedOptions,
      particleCount: primaryCount,
      angle: 125,
      spread: 62,
      startVelocity: baseVelocity,
      decay: 0.91,
      gravity: 0.78,
      scalar: 1.05,
      origin: { x: rightOriginX, y: originY },
    }),
    cannon({
      ...sharedOptions,
      particleCount: accentCount,
      angle: 138,
      spread: 78,
      startVelocity: accentVelocity,
      decay: 0.92,
      gravity: 0.72,
      scalar: 0.9,
      origin: { x: rightOriginX, y: originY },
    }),
  ].filter((p): p is Promise<null> => Boolean(p));

  if (promises.length > 0) {
    void Promise.all(promises).finally(() => {
      canvas.remove();
    });
  } else {
    canvas.remove();
  }
}

const gradientShift = keyframes`
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;

const shimmerSweep = keyframes`
  0% { transform: translateX(-140%) skewX(-18deg); }
  55% { transform: translateX(220%) skewX(-18deg); }
  100% { transform: translateX(220%) skewX(-18deg); }
`;

const floatOrb = keyframes`
  0%, 100% { transform: translate(0px, 0px) scale(1); }
  50% { transform: translate(10px, -12px) scale(1.08); }
`;

const pulseDot = keyframes`
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.45); opacity: 0.45; }
`;

const liveReveal = keyframes`
  0% { opacity: 0; transform: translateY(8px) scale(0.97); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
`;

const giftGlowPulse = keyframes`
  0%, 100% { box-shadow: 0 10px 26px -10px rgba(249, 115, 22, 0.28), 0 0 0 1px rgba(250, 204, 21, 0.24); }
  50% { box-shadow: 0 14px 32px -8px rgba(249, 115, 22, 0.42), 0 0 18px -2px rgba(250, 204, 21, 0.36); }
`;

const ctaHoverSweep = keyframes`
  0% { transform: translateX(-130%) skewX(-20deg); }
  100% { transform: translateX(240%) skewX(-20deg); }
`;

interface LaunchCountdownBannerProps {
  compact?: boolean;
  onAction?: () => void;
}

export default function LaunchCountdownBanner({
  compact = false,
  onAction,
}: LaunchCountdownBannerProps) {
  const theme = useTheme();
  const navigate = useNavigate();
  const isLight = theme.palette.mode === "light";
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const hasCelebrated = useRef(false);
  const copyTimeoutRef = useRef<number | null>(null);

  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    getCountdownParts(LAUNCH_TARGET_MS, Date.now()),
  );
  const [copiedPromo, setCopiedPromo] = useState(false);

  useEffect(() => {
    let timerId: number | undefined;

    const update = () => {
      const next = getCountdownParts(LAUNCH_TARGET_MS, Date.now());
      setCountdown((prev) => {
        if (
          prev.days === next.days &&
          prev.hours === next.hours &&
          prev.minutes === next.minutes &&
          prev.seconds === next.seconds &&
          prev.isLive === next.isLive
        ) {
          return prev;
        }
        return next;
      });
      if (next.isLive && timerId !== undefined) {
        window.clearInterval(timerId);
        timerId = undefined;
      }
    };

    update();
    if (!getCountdownParts(LAUNCH_TARGET_MS, Date.now()).isLive) {
      // 250ms cadence ensures zero-crossing occurs promptly without stalling on 00
      timerId = window.setInterval(update, 250);
    }

    return () => {
      if (timerId !== undefined) {
        window.clearInterval(timerId);
      }
    };
  }, []);

  useEffect(() => {
    if (!countdown.isLive || hasCelebrated.current) return;

    if (shouldTriggerLaunchCelebration(LAUNCH_TARGET_MS, Date.now())) {
      hasCelebrated.current = true;
      fireLaunchConfetti(bannerRef.current, compact);
    }
  }, [countdown.isLive, compact]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const handleCta = () => {
    if (onAction) {
      onAction();
    } else {
      navigate("/search");
    }
  };

  const handleCopyPromo = useCallback(async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(LAUNCH_PROMO_CODE);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = LAUNCH_PROMO_CODE;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedPromo(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopiedPromo(false);
        copyTimeoutRef.current = null;
      }, 2200);
    }
  }, []);

  const timerUnits = [
    { label: compact ? "DAYS" : "Days", value: pad2(countdown.days) },
    { label: compact ? "HRS" : "Hours", value: pad2(countdown.hours) },
    { label: compact ? "MIN" : "Mins", value: pad2(countdown.minutes) },
    { label: compact ? "SEC" : "Secs", value: pad2(countdown.seconds) },
  ];

  const surfaceSx = {
    position: "relative",
    overflow: "hidden",
    borderRadius: compact ? "12px" : "16px",
    border: countdown.isLive
      ? isLight
        ? "1px solid rgba(249, 115, 22, 0.45)"
        : "1px solid rgba(251, 146, 60, 0.55)"
      : isLight
        ? "1px solid rgba(255, 121, 0, 0.3)"
        : "1px solid rgba(255, 121, 0, 0.42)",
    backgroundImage: countdown.isLive
      ? isLight
        ? "linear-gradient(125deg, #FFF7ED 0%, #FFFFFF 36%, #FEF3C7 72%, #FFEDD5 100%)"
        : "linear-gradient(125deg, #0B1120 0%, #1C1917 38%, #29180B 72%, #1E1B4B 100%)"
      : isLight
        ? "linear-gradient(125deg, #FFF7ED 0%, #FFFFFF 35%, #FFEDD5 70%, #ECFDF5 100%)"
        : "linear-gradient(125deg, #0B1120 0%, #132A31 38%, #1E1B4B 72%, #2D160B 100%)",
    backgroundSize: "220% 220%",
    animation: `${gradientShift} 10s ease infinite`,
    boxShadow: countdown.isLive
      ? isLight
        ? "0 14px 36px -14px rgba(249, 115, 22, 0.38), 0 0 24px -10px rgba(250, 204, 21, 0.32)"
        : "0 18px 44px -14px rgba(0, 0, 0, 0.78), 0 0 32px -10px rgba(249, 115, 22, 0.35)"
      : isLight
        ? "0 12px 30px -14px rgba(255, 121, 0, 0.28)"
        : "0 18px 40px -14px rgba(0, 0, 0, 0.7), 0 0 28px -10px rgba(255, 121, 0, 0.25)",
    transition: "border-color 0.4s ease, box-shadow 0.4s ease",
    p: compact ? 1.5 : { xs: 2.5, md: 3.5 },
  };

  const decorativeLayers = (
    <>
      {/* Animated Floating Orbs */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          top: compact ? -28 : -48,
          right: compact ? -20 : 60,
          width: compact ? 96 : 180,
          height: compact ? 96 : 180,
          borderRadius: "50%",
          bgcolor: countdown.isLive
            ? isLight
              ? "rgba(250, 204, 21, 0.22)"
              : "rgba(250, 204, 21, 0.18)"
            : isLight
              ? "rgba(255, 121, 0, 0.14)"
              : "rgba(255, 121, 0, 0.22)",
          filter: compact ? "blur(18px)" : "blur(32px)",
          animation: `${floatOrb} 6.5s ease-in-out infinite`,
          pointerEvents: "none",
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          bottom: compact ? -26 : -54,
          left: compact ? -20 : 120,
          width: compact ? 88 : 160,
          height: compact ? 88 : 160,
          borderRadius: "50%",
          bgcolor: isLight ? "rgba(23, 43, 48, 0.08)" : "rgba(20, 184, 166, 0.16)",
          filter: compact ? "blur(16px)" : "blur(28px)",
          animation: `${floatOrb} 8s ease-in-out infinite reverse`,
          pointerEvents: "none",
        }}
      />
      {/* Diagonal Shimmer Sweep */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          width: "45%",
          background: isLight
            ? "linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.55) 50%, transparent 100%)"
            : "linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.09) 50%, transparent 100%)",
          animation: `${shimmerSweep} 5.5s ease-in-out infinite`,
          pointerEvents: "none",
        }}
      />
    </>
  );

  const renderBadgeRow = () => {
    if (countdown.isLive) {
      return (
        <Chip
          size="small"
          icon={
            <Box
              component="span"
              sx={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                bgcolor: "#10B981",
                boxShadow: "0 0 0 2px rgba(16, 185, 129, 0.28)",
                ml: 0.75,
                animation: `${pulseDot} 1.6s ease-in-out infinite`,
              }}
            />
          }
          label="🎉 LIVE NOW • 2027 EDITION"
          sx={{
            height: compact ? 24 : 28,
            fontSize: compact ? "0.62rem" : "0.72rem",
            fontWeight: 900,
            letterSpacing: "0.06em",
            bgcolor: isLight ? "rgba(249, 115, 22, 0.14)" : "rgba(249, 115, 22, 0.22)",
            color: isLight ? "#C2410C" : "#FDE68A",
            border: `1px solid ${
              isLight ? "rgba(249, 115, 22, 0.38)" : "rgba(250, 204, 21, 0.42)"
            }`,
            borderRadius: "6px",
            animation: `${liveReveal} 0.4s cubic-bezier(0.22, 1, 0.36, 1) both`,
            "& .MuiChip-label": { px: compact ? 0.85 : 1.15 },
          }}
        />
      );
    }

    const preLaunchBadge = (
      <Chip
        size="small"
        icon={
          <Box
            component="span"
            sx={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              bgcolor: "#FF7900",
              ml: 0.75,
              animation: `${pulseDot} 1.6s ease-in-out infinite`,
            }}
          />
        }
        label="STARTING JANUARY 2027"
        sx={{
          height: compact ? 22 : 26,
          fontSize: compact ? "0.6rem" : "0.7rem",
          fontWeight: 900,
          letterSpacing: "0.06em",
          bgcolor: isLight ? "rgba(255, 121, 0, 0.12)" : "rgba(255, 121, 0, 0.18)",
          color: isLight ? "#C2410C" : "#FFB066",
          border: `1px solid ${isLight ? "rgba(255, 121, 0, 0.35)" : "rgba(255, 121, 0, 0.45)"}`,
          borderRadius: "6px",
          "& .MuiChip-label": { px: compact ? 0.75 : 1.1 },
        }}
      />
    );

    if (compact) {
      return preLaunchBadge;
    }

    return (
      <>
        {preLaunchBadge}
        <Chip
          size="small"
          icon={<SparkleIcon sx={{ fontSize: "14px !important", color: "#FF7900 !important" }} />}
          label="NEW YEAR EDITION"
          sx={{
            height: 26,
            fontSize: "0.68rem",
            fontWeight: 800,
            letterSpacing: "0.05em",
            bgcolor: isLight ? "rgba(23, 43, 48, 0.06)" : "rgba(255, 255, 255, 0.08)",
            color: isLight ? "#172B30" : "#E2E8F0",
            borderRadius: "6px",
          }}
        />
      </>
    );
  };

  const renderLaunchGiftCard = () => (
    <Box
      sx={{
        width: compact ? "100%" : { xs: "100%", md: 372 },
        borderRadius: compact ? "10px" : "14px",
        px: compact ? 1.5 : { xs: 2, sm: 2.75 },
        py: compact ? 1.35 : { xs: 1.75, sm: 2 },
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        bgcolor: isLight ? "rgba(255, 255, 255, 0.94)" : "rgba(15, 23, 42, 0.82)",
        backdropFilter: "blur(10px)",
        border: isLight
          ? "1px solid rgba(255, 121, 0, 0.28)"
          : "1px solid rgba(251, 146, 60, 0.42)",
        animation: `${liveReveal} 0.45s cubic-bezier(0.22, 1, 0.36, 1) both, ${giftGlowPulse} 3.2s ease-in-out infinite 0.5s`,
      }}
    >
      <Chip
        size="small"
        icon={
          <CardGiftcardIcon
            sx={{
              fontSize: compact ? "13px !important" : "15px !important",
              color: "#FF7900 !important",
            }}
          />
        }
        label="Launch Gift Unlocked"
        sx={{
          height: compact ? 22 : 24,
          fontSize: compact ? "0.62rem" : "0.68rem",
          fontWeight: 900,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          bgcolor: isLight ? "rgba(255, 121, 0, 0.1)" : "rgba(255, 121, 0, 0.18)",
          color: isLight ? "#C2410C" : "#FFB066",
          border: `1px solid ${
            isLight ? "rgba(255, 121, 0, 0.24)" : "rgba(251, 146, 60, 0.36)"
          }`,
          borderRadius: "999px",
          "& .MuiChip-label": { px: 1 },
        }}
      />

      <Typography
        sx={{
          mt: compact ? 0.85 : 1.1,
          fontSize: compact ? "0.56rem" : "0.64rem",
          fontWeight: 800,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          color: isLight ? "#64748B" : "#94A3B8",
          lineHeight: 1.1,
        }}
      >
        Promo Code
      </Typography>

      <Box
        sx={{
          mt: 0.4,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: compact ? 0.75 : 1.1,
        }}
      >
        <Typography
          sx={{
            fontWeight: 900,
            fontSize: compact ? "1.08rem" : { xs: "1.35rem", sm: "1.6rem" },
            letterSpacing: "0.05em",
            fontVariantNumeric: "tabular-nums",
            color: isLight ? "#172B30" : "#FFFFFF",
            lineHeight: 1.15,
          }}
        >
          {LAUNCH_PROMO_CODE}
        </Typography>

        <Button
          size="small"
          variant={copiedPromo ? "contained" : "outlined"}
          onClick={handleCopyPromo}
          startIcon={
            copiedPromo ? (
              <CheckIcon sx={{ fontSize: "13px !important" }} />
            ) : (
              <ContentCopyIcon sx={{ fontSize: "13px !important" }} />
            )
          }
          aria-label={
            copiedPromo
              ? `Promo code ${LAUNCH_PROMO_CODE} copied`
              : `Copy promo code ${LAUNCH_PROMO_CODE}`
          }
          sx={{
            minHeight: compact ? 26 : 30,
            minWidth: "auto",
            px: compact ? 0.9 : 1.15,
            py: 0.25,
            borderRadius: "7px",
            fontSize: compact ? "0.64rem" : "0.72rem",
            fontWeight: 800,
            textTransform: "none",
            flexShrink: 0,
            ...(copiedPromo
              ? {
                  bgcolor: "#10B981",
                  color: "#FFFFFF",
                  borderColor: "#10B981",
                  "&:hover": { bgcolor: "#059669" },
                }
              : {
                  borderColor: isLight ? "rgba(255, 121, 0, 0.42)" : "rgba(251, 146, 60, 0.5)",
                  color: isLight ? "#C2410C" : "#FDBA74",
                  bgcolor: isLight ? "rgba(255, 247, 237, 0.75)" : "rgba(249, 115, 22, 0.14)",
                  "&:hover": {
                    borderColor: "#FF7900",
                    bgcolor: isLight ? "#FFEDD5" : "rgba(249, 115, 22, 0.24)",
                  },
                }),
          }}
        >
          {copiedPromo ? "Copied!" : "Copy"}
        </Button>
      </Box>

      <Typography
        sx={{
          mt: compact ? 0.65 : 0.85,
          fontSize: compact ? "0.66rem" : "0.78rem",
          fontWeight: 600,
          color: isLight ? "#64748B" : "#CBD5E1",
        }}
      >
        Extra 15% off your first order
      </Typography>

      <Box component="span" className="visually-hidden" aria-live="polite">
        {copiedPromo ? `Promo code ${LAUNCH_PROMO_CODE} copied to clipboard` : ""}
      </Box>
    </Box>
  );

  const liveCtaSx = {
    position: "relative",
    overflow: "hidden",
    background: "linear-gradient(135deg, #F97316 0%, #FF7900 55%, #FB923C 100%)",
    color: "#FFFFFF",
    fontWeight: 800,
    px: 2.5,
    py: 1,
    borderRadius: "8px",
    boxShadow:
      "0 8px 22px rgba(249, 115, 22, 0.4), 0 0 14px rgba(250, 204, 21, 0.28)",
    transition: "transform 0.2s ease, box-shadow 0.25s ease",
    "&::after": {
      content: '""',
      position: "absolute",
      top: 0,
      left: 0,
      width: "42%",
      height: "100%",
      background:
        "linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.45) 50%, transparent 100%)",
      transform: "translateX(-140%) skewX(-20deg)",
      pointerEvents: "none",
    },
    "& .MuiButton-endIcon": {
      transition: "transform 0.2s ease",
    },
    "&:hover": {
      background: "linear-gradient(135deg, #EA580C 0%, #F97316 55%, #FB923C 100%)",
      boxShadow:
        "0 10px 28px rgba(249, 115, 22, 0.55), 0 0 22px rgba(250, 204, 21, 0.48)",
      transform: "translateY(-1px)",
      "&::after": {
        animation: `${ctaHoverSweep} 0.75s ease forwards`,
      },
      "& .MuiButton-endIcon": {
        transform: "translateX(3px)",
      },
    },
  };

  const countdownCtaSx = {
    bgcolor: "#FF7900",
    color: "#FFFFFF",
    fontWeight: 800,
    px: 2.5,
    py: 1,
    borderRadius: "8px",
    boxShadow: "0 6px 18px rgba(255, 121, 0, 0.35)",
    "&:hover": { bgcolor: "#E85D04" },
  };

  const sectionLabel = countdown.isLive
    ? "E-Shopy 2027 is Officially Live"
    : "January 2027 Launch Countdown";

  if (compact) {
    return (
      <Box
        component="section"
        aria-label={sectionLabel}
        sx={{ mx: 1, mt: 1, mb: 0.5 }}
      >
        <Box ref={bannerRef} sx={surfaceSx}>
          {decorativeLayers}

          <Box sx={{ position: "relative", zIndex: 1 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 0.5,
                mb: 0.75,
              }}
            >
              {renderBadgeRow()}
              {!countdown.isLive && (
                <CalendarIcon
                  sx={{
                    fontSize: 16,
                    color: isLight ? "#FF7900" : "#FFB066",
                    flexShrink: 0,
                  }}
                />
              )}
            </Box>

            <Typography
              sx={{
                fontWeight: 900,
                fontSize: "0.95rem",
                lineHeight: 1.2,
                letterSpacing: "-0.02em",
                color: isLight ? "#172B30" : "#FFFFFF",
              }}
            >
              {countdown.isLive ? "E-Shopy 2027 is Officially Live!" : "E-Shopy 2027 Grand Launch"}
            </Typography>
            <Typography
              sx={{
                fontSize: "0.68rem",
                lineHeight: 1.35,
                mt: 0.25,
                mb: 1,
                color: isLight ? "#475569" : "#CBD5E1",
              }}
            >
              {countdown.isLive
                ? "Lifestyle services, curated flagship drops, and New Year rewards are now unlocked."
                : "New services & exclusive deals starting Jan 1, 2027"}
            </Typography>

            {countdown.isLive ? (
              renderLaunchGiftCard()
            ) : (
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                  gap: 0.65,
                }}
              >
                {timerUnits.map((unit) => (
                  <Box
                    key={unit.label}
                    sx={{
                      borderRadius: "8px",
                      py: 0.65,
                      px: 0.25,
                      textAlign: "center",
                      bgcolor: isLight
                        ? "rgba(255, 255, 255, 0.9)"
                        : "rgba(15, 23, 42, 0.72)",
                      backdropFilter: "blur(8px)",
                      border: isLight
                        ? "1px solid rgba(255, 121, 0, 0.28)"
                        : "1px solid rgba(255, 121, 0, 0.35)",
                    }}
                  >
                    <Typography
                      sx={{
                        fontWeight: 900,
                        fontSize: "0.95rem",
                        lineHeight: 1.1,
                        fontVariantNumeric: "tabular-nums",
                        color: isLight ? "#172B30" : "#FFFFFF",
                      }}
                    >
                      {unit.value}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: "0.55rem",
                        fontWeight: 800,
                        letterSpacing: "0.06em",
                        color: isLight ? "#FF7900" : "#FFB066",
                        mt: 0.15,
                      }}
                    >
                      {unit.label}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}

            <Box
              onClick={handleCta}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleCta();
                }
              }}
              sx={{
                mt: 0.95,
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                minHeight: "auto",
                minWidth: "auto",
                cursor: "pointer",
                ...(countdown.isLive
                  ? {
                      px: 1.25,
                      py: 0.55,
                      borderRadius: "7px",
                      background:
                        "linear-gradient(135deg, #F97316 0%, #FF7900 60%, #FB923C 100%)",
                      color: "#FFFFFF",
                      fontWeight: 800,
                      fontSize: "0.72rem",
                      boxShadow: "0 4px 14px rgba(249, 115, 22, 0.35)",
                      "&:hover": {
                        boxShadow: "0 6px 18px rgba(249, 115, 22, 0.48)",
                      },
                    }
                  : {
                      color: isLight ? "#C2410C" : "#FFB066",
                      fontWeight: 800,
                      fontSize: "0.72rem",
                      "&:hover": { textDecoration: "underline" },
                    }),
              }}
            >
              <span>
                {countdown.isLive ? "Shop 2027 Drops" : "Browse 2027 Preview Catalog"}
              </span>
              <ArrowForwardIcon sx={{ fontSize: 13 }} />
            </Box>
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      component="section"
      aria-label={sectionLabel}
      sx={{
        width: "100%",
        bgcolor: isLight ? "#FFFFFF" : "#0B1120",
        pt: { xs: 2, md: 2.5 },
        pb: { xs: 2, md: 2.5 },
        borderBottom: `1px solid ${isLight ? "#E5E7EB" : "rgba(255, 255, 255, 0.08)"}`,
      }}
    >
      <Container maxWidth="lg">
        <Box ref={bannerRef} sx={surfaceSx}>
          {decorativeLayers}

          <Box
            sx={{
              position: "relative",
              zIndex: 1,
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              alignItems: { xs: "flex-start", md: "center" },
              justifyContent: "space-between",
              gap: { xs: 2.5, md: 4 },
            }}
          >
            {/* Left Copy & CTA */}
            <Box sx={{ maxWidth: 560 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mb: 1.25 }}>
                {renderBadgeRow()}
              </Stack>

              <Typography
                variant="h4"
                sx={{
                  fontWeight: 900,
                  fontSize: { xs: "1.4rem", sm: "1.75rem", md: "2rem" },
                  letterSpacing: "-0.03em",
                  lineHeight: 1.15,
                  color: isLight ? "#172B30" : "#FFFFFF",
                }}
              >
                {countdown.isLive ? "E-Shopy 2027 is Officially Live!" : "E-Shopy 2027 Grand Launch"}
              </Typography>

              <Typography
                variant="body2"
                sx={{
                  mt: 0.75,
                  mb: 2,
                  color: isLight ? "#475569" : "#CBD5E1",
                  fontSize: { xs: "0.85rem", md: "0.95rem" },
                  lineHeight: 1.5,
                }}
              >
                {countdown.isLive
                  ? "Lifestyle services, curated flagship drops, and New Year rewards are now unlocked."
                  : "Starting January 1, 2027 — unlock upcoming lifestyle services, curated flagship drops, and New Year rewards."}
              </Typography>

              <Button
                variant="contained"
                size="medium"
                onClick={handleCta}
                endIcon={<ArrowForwardIcon />}
                sx={countdown.isLive ? liveCtaSx : countdownCtaSx}
              >
                {countdown.isLive ? "Shop 2027 Drops" : "Explore Catalog"}
              </Button>
            </Box>

            {/* Right Live Countdown Timer OR Launch Gift Card */}
            <Box sx={{ width: { xs: "100%", md: "auto" }, flexShrink: 0 }}>
              {countdown.isLive ? (
                renderLaunchGiftCard()
              ) : (
                <>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: "repeat(4, minmax(68px, 1fr))",
                      gap: { xs: 1, sm: 1.5 },
                    }}
                  >
                    {timerUnits.map((unit) => (
                      <Box
                        key={unit.label}
                        sx={{
                          minWidth: { sm: 78, md: 86 },
                          borderRadius: "12px",
                          py: { xs: 1.25, md: 1.5 },
                          px: 1,
                          textAlign: "center",
                          bgcolor: isLight
                            ? "rgba(255, 255, 255, 0.92)"
                            : "rgba(15, 23, 42, 0.72)",
                          backdropFilter: "blur(10px)",
                          border: isLight
                            ? "1px solid rgba(255, 121, 0, 0.28)"
                            : "1px solid rgba(255, 121, 0, 0.38)",
                          boxShadow: isLight
                            ? "0 6px 16px -8px rgba(23, 43, 48, 0.15)"
                            : "0 8px 20px -8px rgba(0, 0, 0, 0.6)",
                        }}
                      >
                        <Typography
                          sx={{
                            fontWeight: 900,
                            fontSize: { xs: "1.45rem", sm: "1.75rem", md: "1.95rem" },
                            lineHeight: 1.1,
                            fontVariantNumeric: "tabular-nums",
                            color: isLight ? "#172B30" : "#FFFFFF",
                          }}
                        >
                          {unit.value}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: isLight ? "#FF7900" : "#FFB066",
                            mt: 0.4,
                          }}
                        >
                          {unit.label}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                  <Typography
                    variant="caption"
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: { xs: "flex-start", md: "flex-end" },
                      gap: 0.6,
                      mt: 1,
                      color: isLight ? "#64748B" : "#94A3B8",
                      fontWeight: 700,
                      fontSize: "0.72rem",
                    }}
                  >
                    <CalendarIcon sx={{ fontSize: 14, color: "#FF7900" }} />
                    Countdown to January 1, 2027 • 00:00 IST
                  </Typography>
                </>
              )}
            </Box>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
