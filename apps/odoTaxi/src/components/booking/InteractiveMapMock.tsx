import React, { useEffect, useState } from 'react';
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import { MOCK_LOCATIONS } from '@/data/locations';
import { MockLocation, RideStatus } from '@/types/booking';

interface InteractiveMapMockProps {
  pickup: MockLocation | null;
  drop: MockLocation | null;
  activeStatus?: RideStatus;
  onSelectHub?: (loc: MockLocation) => void;
}

export const InteractiveMapMock: React.FC<InteractiveMapMockProps> = ({
  pickup,
  drop,
  activeStatus,
  onSelectHub,
}) => {
  const [zoom, setZoom] = useState(1);
  const [progress, setProgress] = useState(0.25);

  useEffect(() => {
    if (!activeStatus || activeStatus === 'completed' || activeStatus === 'cancelled') {
      setProgress(0.25);
      return;
    }

    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 0.95 ? 0.15 : prev + 0.04));
    }, 650);

    return () => window.clearInterval(timer);
  }, [activeStatus]);

  const hasRoute = Boolean(pickup && drop && pickup.id !== drop.id);
  const startX = pickup?.mapX ?? 470;
  const startY = pickup?.mapY ?? 265;
  const endX = drop?.mapX ?? 690;
  const endY = drop?.mapY ?? 250;
  const ctrlX = (startX + endX) / 2;
  const ctrlY = Math.min(startY, endY) - 70;

  // Quadratic Bezier point for simulated moving cab
  const t = progress;
  const cabX = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * ctrlX + t * t * endX;
  const cabY = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * ctrlY + t * t * endY;

  return (
    <Box sx={{ position: 'relative', height: '100%', minHeight: 380, bgcolor: '#111418' }}>
      {/* Top Overlay */}
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{
          position: 'absolute',
          top: 14,
          left: 14,
          right: 14,
          zIndex: 4,
          pointerEvents: 'none',
        }}
      >
        <Chip
          size="small"
          icon={<Compass size={14} />}
          label="Interactive City Map (Simulated)"
          sx={{
            pointerEvents: 'auto',
            bgcolor: 'rgba(11, 13, 14, 0.88)',
            color: '#FF8509',
            border: '1px solid rgba(255, 133, 9, 0.4)',
            '& .MuiChip-icon': { color: '#FF8509' },
          }}
        />

        <Stack direction="row" spacing={0.5} sx={{ pointerEvents: 'auto' }}>
          <Tooltip title="Zoom in">
            <IconButton
              size="small"
              onClick={() => setZoom((z) => Math.min(1.35, +(z + 0.15).toFixed(2)))}
              sx={{ bgcolor: 'rgba(255,255,255,0.92)', '&:hover': { bgcolor: '#FFFFFF' } }}
            >
              <Plus size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Zoom out">
            <IconButton
              size="small"
              onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.15).toFixed(2)))}
              sx={{ bgcolor: 'rgba(255,255,255,0.92)', '&:hover': { bgcolor: '#FFFFFF' } }}
            >
              <Minus size={16} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reset view">
            <IconButton
              size="small"
              onClick={() => setZoom(1)}
              sx={{ bgcolor: 'rgba(255,255,255,0.92)', '&:hover': { bgcolor: '#FFFFFF' } }}
            >
              <RotateCcw size={15} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      {/* SVG Map Canvas */}
      <Box sx={{ width: '100%', height: '100%', minHeight: 380, overflow: 'hidden' }}>
        <svg
          viewBox="0 0 1000 620"
          style={{
            width: '100%',
            height: '100%',
            minHeight: 380,
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            transition: 'transform 0.25s ease',
            display: 'block',
          }}
          role="img"
          aria-label="Simulated city map showing pickup and drop locations"
        >
          <defs>
            <pattern id="odoGrid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#1E242B" strokeWidth="1" />
            </pattern>
          </defs>

          <rect width="1000" height="620" fill="#13171C" />
          <rect width="1000" height="620" fill="url(#odoGrid)" />

          {/* Mock arterial roads */}
          <path d="M 40 260 Q 480 230 960 290" fill="none" stroke="#242B33" strokeWidth="14" strokeLinecap="round" />
          <path d="M 465 30 Q 485 310 420 590" fill="none" stroke="#242B33" strokeWidth="12" strokeLinecap="round" />
          <path d="M 160 120 Q 520 340 820 560" fill="none" stroke="#1F252C" strokeWidth="9" strokeLinecap="round" />
          <ellipse cx="470" cy="265" rx="260" ry="175" fill="none" stroke="#1F252C" strokeWidth="8" />

          {/* Route Curve */}
          {hasRoute && (
            <>
              <path
                d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke="#0B0D0E"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke="#FF8509"
                strokeWidth="4.5"
                strokeLinecap="round"
                className="odo-route-line"
              />
            </>
          )}

          {/* City Hubs */}
          {MOCK_LOCATIONS.map((loc) => {
            const isPickup = pickup?.id === loc.id;
            const isDrop = drop?.id === loc.id;
            return (
              <g
                key={loc.id}
                style={{ cursor: onSelectHub ? 'pointer' : 'default' }}
                onClick={() => onSelectHub?.(loc)}
              >
                <circle
                  cx={loc.mapX}
                  cy={loc.mapY}
                  r={isPickup || isDrop ? 12 : 6}
                  fill={isPickup ? '#FF8509' : isDrop ? '#FFFFFF' : '#4B5563'}
                  stroke="#0B0D0E"
                  strokeWidth={isPickup || isDrop ? 3 : 1.5}
                />
                {(isPickup || isDrop) && (
                  <circle
                    cx={loc.mapX}
                    cy={loc.mapY}
                    r={20}
                    fill="none"
                    stroke={isPickup ? '#FF8509' : '#FFFFFF'}
                    strokeOpacity={0.4}
                    strokeWidth={2}
                  />
                )}
                <text
                  x={loc.mapX}
                  y={loc.mapY - 16}
                  textAnchor="middle"
                  fill={isPickup ? '#FF8509' : isDrop ? '#FFFFFF' : '#9CA3AF'}
                  fontSize={isPickup || isDrop ? '13' : '11'}
                  fontWeight={isPickup || isDrop ? '700' : '500'}
                >
                  {loc.name}
                </text>
              </g>
            );
          })}

          {/* Simulated Moving Cab Marker */}
          {hasRoute && (
            <g transform={`translate(${cabX}, ${cabY})`}>
              <circle r="13" fill="#0B0D0E" stroke="#FF8509" strokeWidth="3" />
              <text x="0" y="4" textAnchor="middle" fill="#FF8509" fontSize="11" fontWeight="800">
                CAB
              </text>
            </g>
          )}
        </svg>
      </Box>

      {/* Bottom Legend */}
      <Box
        sx={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          right: 12,
          bgcolor: 'rgba(11, 13, 14, 0.88)',
          color: '#E5E7EB',
          px: 2,
          py: 1,
          borderRadius: 2,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Typography variant="caption">
          Click any hub on the map to set Pickup/Drop · Green = Pickup · White = Drop
        </Typography>
        <Typography variant="caption" sx={{ color: '#FF8509', fontWeight: 700 }}>
          {pickup && drop ? `${pickup.name} → ${drop.name}` : 'Select pickup & drop'}
        </Typography>
      </Box>
    </Box>
  );
};
