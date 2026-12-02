import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';

interface LevelTokenCoinBadgeProps {
  variant: 'level' | 'token';
  value: number;
  size?: number;
  label?: string;
}

export default function LevelTokenCoinBadge({
  variant,
  value,
  size = 30,
  label,
}: LevelTokenCoinBadgeProps) {
  const isLevel = variant === 'level';
  const displayLabel = label ?? (isLevel ? 'LVL' : 'TOK');
  const tooltipTitle = isLevel ? `Level: ${value}` : `Tokens: ${value}`;
  const digits = String(value).length;
  const fontSize =
    digits >= 4
      ? Math.max(9, Math.round(size * 0.28))
      : digits === 3
      ? Math.max(10, Math.round(size * 0.34))
      : Math.max(11, Math.round(size * 0.42));

  return (
    <Tooltip title={tooltipTitle} arrow>
      <Box
        sx={{
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.3,
          userSelect: 'none',
        }}
      >
        <Box
          sx={{
            position: 'relative',
            width: size,
            height: size,
            borderRadius: '50%',
            p: '2px',
            background: isLevel
              ? 'linear-gradient(135deg, #93C5FD 0%, #3B82F6 50%, #1D4ED8 100%)'
              : 'linear-gradient(135deg, #FFE082 0%, #FFA000 50%, #C67100 100%)',
            boxShadow: isLevel
              ? '0 3px 8px rgba(37, 99, 235, 0.32), 0 1px 2px rgba(0,0,0,0.2), inset 0 1px 1.5px rgba(255,255,255,0.7), inset 0 -1.5px 2.5px rgba(0,0,0,0.35)'
              : '0 3px 8px rgba(255, 143, 0, 0.38), 0 1px 2px rgba(0,0,0,0.2), inset 0 1px 1.5px rgba(255,255,255,0.7), inset 0 -1.5px 2.5px rgba(0,0,0,0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Box
            sx={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              background: isLevel
                ? 'radial-gradient(circle at 35% 30%, #BFDBFE 0%, #2563EB 55%, #1E40AF 100%)'
                : 'radial-gradient(circle at 35% 30%, #FFE082 0%, #FFA000 55%, #E65100 100%)',
              border: '1px dashed rgba(255, 255, 255, 0.6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.45), inset 0 -1px 2px rgba(0,0,0,0.3)',
              position: 'relative',
            }}
          >
            {/* Top Specular Gloss Highlight */}
            <Box
              sx={{
                position: 'absolute',
                top: '10%',
                left: '20%',
                width: '60%',
                height: '30%',
                borderRadius: '50%',
                background: 'linear-gradient(to bottom, rgba(255,255,255,0.52), rgba(255,255,255,0))',
                pointerEvents: 'none',
              }}
            />
            <Typography
              sx={{
                fontWeight: 900,
                fontSize: `${fontSize}px`,
                color: '#FFFFFF',
                lineHeight: 1,
                fontFamily: 'system-ui, -apple-system, sans-serif',
                textShadow: '0 1px 2px rgba(0,0,0,0.5)',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {value}
            </Typography>
          </Box>
        </Box>

        {displayLabel ? (
          <Typography
            sx={{
              fontSize: '9px',
              fontWeight: 800,
              letterSpacing: '0.07em',
              lineHeight: 1,
              color: isLevel ? '#1D4ED8' : '#B45309',
              textTransform: 'uppercase',
            }}
          >
            {displayLabel}
          </Typography>
        ) : null}
      </Box>
    </Tooltip>
  );
}
