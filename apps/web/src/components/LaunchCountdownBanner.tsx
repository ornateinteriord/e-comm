import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Box, Button, Chip, Container, Stack, Typography, useTheme } from "@mui/material";
import { keyframes } from "@mui/material/styles";
import {
  AutoAwesome as SparkleIcon,
  CalendarMonth as CalendarIcon,
  ArrowForward as ArrowForwardIcon,
} from "@mui/icons-material";

/** Target timestamp: January 1, 2027 00:00:00 IST */
export const LAUNCH_TARGET_MS = new Date("2027-01-01T00:00:00+05:30").getTime();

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

function pad2(value: number): string {
  return String(value).padStart(2, "0");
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

  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    getCountdownParts(LAUNCH_TARGET_MS, Date.now()),
  );

  useEffect(() => {
    const update = () => {
      setCountdown(getCountdownParts(LAUNCH_TARGET_MS, Date.now()));
    };
    update();
    const timerId = window.setInterval(update, 1000);
    return () => window.clearInterval(timerId);
  }, []);

  const handleCta = () => {
    if (onAction) {
      onAction();
    } else {
      navigate("/search");
    }
  };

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
    border: isLight
      ? "1px solid rgba(255, 121, 0, 0.3)"
      : "1px solid rgba(255, 121, 0, 0.42)",
    backgroundImage: isLight
      ? "linear-gradient(125deg, #FFF7ED 0%, #FFFFFF 35%, #FFEDD5 70%, #ECFDF5 100%)"
      : "linear-gradient(125deg, #0B1120 0%, #132A31 38%, #1E1B4B 72%, #2D160B 100%)",
    backgroundSize: "220% 220%",
    animation: `${gradientShift} 10s ease infinite`,
    boxShadow: isLight
      ? "0 12px 30px -14px rgba(255, 121, 0, 0.28)"
      : "0 18px 40px -14px rgba(0, 0, 0, 0.7), 0 0 28px -10px rgba(255, 121, 0, 0.25)",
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
          bgcolor: isLight ? "rgba(255, 121, 0, 0.14)" : "rgba(255, 121, 0, 0.22)",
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

  const liveBadge = (
    <Chip
      size="small"
      icon={
        <Box
          component="span"
          sx={{
            width: 7,
            height: 7,
            borderRadius: "50%",
            bgcolor: countdown.isLive ? "#10B981" : "#FF7900",
            ml: 0.75,
            animation: `${pulseDot} 1.6s ease-in-out infinite`,
          }}
        />
      }
      label={countdown.isLive ? "LIVE NOW • STARTED JAN 2027" : "STARTING JANUARY 2027"}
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
    return (
      <Box
        component="section"
        aria-label="January 2027 Launch Countdown"
        sx={{ mx: 1, mt: 1, mb: 0.5 }}
      >
        <Box sx={surfaceSx}>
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
              {liveBadge}
              <CalendarIcon
                sx={{
                  fontSize: 16,
                  color: isLight ? "#FF7900" : "#FFB066",
                  flexShrink: 0,
                }}
              />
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
              E-Shopy 2027 Grand Launch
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
              New services & exclusive deals starting Jan 1, 2027
            </Typography>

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
                mt: 0.85,
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                minHeight: "auto",
                minWidth: "auto",
                cursor: "pointer",
                color: isLight ? "#C2410C" : "#FFB066",
                fontWeight: 800,
                fontSize: "0.72rem",
                "&:hover": { textDecoration: "underline" },
              }}
            >
              <span>Browse 2027 Preview Catalog</span>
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
      aria-label="January 2027 Launch Countdown"
      sx={{
        width: "100%",
        bgcolor: isLight ? "#FFFFFF" : "#0B1120",
        pt: { xs: 2, md: 2.5 },
        pb: { xs: 2, md: 2.5 },
        borderBottom: `1px solid ${isLight ? "#E5E7EB" : "rgba(255, 255, 255, 0.08)"}`,
      }}
    >
      <Container maxWidth="lg">
        <Box sx={surfaceSx}>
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
                {liveBadge}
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
                E-Shopy 2027 Grand Launch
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
                Starting January 1, 2027 — unlock upcoming lifestyle services, curated flagship drops, and New Year rewards.
              </Typography>

              <Button
                variant="contained"
                size="medium"
                onClick={handleCta}
                endIcon={<ArrowForwardIcon />}
                sx={{
                  bgcolor: "#FF7900",
                  color: "#FFFFFF",
                  fontWeight: 800,
                  px: 2.5,
                  py: 1,
                  borderRadius: "8px",
                  boxShadow: "0 6px 18px rgba(255, 121, 0, 0.35)",
                  "&:hover": { bgcolor: "#E85D04" },
                }}
              >
                Explore Catalog
              </Button>
            </Box>

            {/* Right Live Countdown Timer */}
            <Box sx={{ width: { xs: "100%", md: "auto" }, flexShrink: 0 }}>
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
            </Box>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
