import { Box, Container, Typography, useTheme } from "@mui/material";
import { keyframes } from "@mui/material/styles";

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

interface LaunchCountdownBannerProps {
  compact?: boolean;
}

export default function LaunchCountdownBanner({
  compact = false,
}: LaunchCountdownBannerProps) {
  const theme = useTheme();
  const isLight = theme.palette.mode === "light";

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
    py: compact ? 2.5 : { xs: 4, sm: 5, md: 6 },
    px: compact ? 1.5 : { xs: 2.5, md: 4 },
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
  };

  const decorativeLayers = (
    <>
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

  const comingSoonText = (
    <Typography
      component="h2"
      sx={{
        position: "relative",
        zIndex: 1,
        fontWeight: 900,
        fontSize: compact
          ? "clamp(1.5rem, 6vw, 2rem)"
          : { xs: "2.25rem", sm: "3.25rem", md: "4.25rem" },
        lineHeight: 1.05,
        letterSpacing: "-0.03em",
        color: isLight ? "#172B30" : "#FFFFFF",
        backgroundImage: isLight
          ? "linear-gradient(135deg, #172B30 0%, #EA580C 60%, #FF7900 100%)"
          : "linear-gradient(135deg, #FFFFFF 0%, #FED7AA 60%, #FF7900 100%)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
      }}
    >
      Coming Soon
    </Typography>
  );

  if (compact) {
    return (
      <Box component="section" aria-label="Coming Soon" sx={{ mx: 1, mt: 1, mb: 0.5 }}>
        <Box sx={surfaceSx}>
          {decorativeLayers}
          {comingSoonText}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      component="section"
      aria-label="Coming Soon"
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
          {comingSoonText}
        </Box>
      </Container>
    </Box>
  );
}
