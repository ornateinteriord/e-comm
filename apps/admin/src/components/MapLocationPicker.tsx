import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import {
  Box,
  Typography,
  TextField,
  Button,
  Stack,
  CircularProgress,
  Paper,
  InputAdornment,
} from '@mui/material';
import {
  MyLocation as MyLocationIcon,
  Search as SearchIcon,
  Place as PlaceIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';

export interface LocationData {
  lat: number;
  lng: number;
  formattedAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  line1?: string;
}

interface MapLocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  onChange: (location: LocationData) => void;
  height?: number | string;
}

const DEFAULT_LAT = 12.9716;
const DEFAULT_LNG = 77.5946;

function parseNominatimAddress(data: any, latitude: number, longitude: number): LocationData {
  const display = data?.display_name || '';
  const addr = data?.address || {};
  const pincode = addr.postcode || '';
  const state = addr.state || '';
  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.suburb ||
    addr.county ||
    addr.state_district ||
    '';
  const street = [
    addr.house_number,
    addr.road || addr.suburb || addr.neighbourhood || addr.residential,
  ]
    .filter(Boolean)
    .join(', ');

  return {
    lat: latitude,
    lng: longitude,
    formattedAddress: display,
    city,
    state,
    pincode,
    line1: street,
  };
}

export default function MapLocationPicker({
  initialLat = DEFAULT_LAT,
  initialLng = DEFAULT_LNG,
  onChange,
  height = 300,
}: MapLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [lat, setLat] = useState<number>(initialLat);
  const [lng, setLng] = useState<number>(initialLng);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [addressLabel, setAddressLabel] = useState<string>('');

  const reverseGeocode = useCallback(async (latitude: number, longitude: number) => {
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
        { headers: { 'User-Agent': 'EShopyLocationPicker/1.0' } },
      );
      if (resp.ok) {
        const data = await resp.json();
        const parsed = parseNominatimAddress(data, latitude, longitude);
        setAddressLabel(parsed.formattedAddress || '');
        onChangeRef.current(parsed);
        return parsed.formattedAddress || '';
      }
    } catch {
      // fallback
    }
    onChangeRef.current({ lat: latitude, lng: longitude });
    return '';
  }, []);

  const updatePosition = useCallback(
    (newLat: number, newLng: number, skipReverse = false) => {
      const fixedLat = Number(newLat.toFixed(6));
      const fixedLng = Number(newLng.toFixed(6));
      setLat(fixedLat);
      setLng(fixedLng);

      if (markerRef.current) {
        markerRef.current.setLngLat([fixedLng, fixedLat]);
      }

      if (!skipReverse) {
        reverseGeocode(fixedLat, fixedLng);
      }
    },
    [reverseGeocode],
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap Contributors',
          },
        },
        layers: [
          {
            id: 'osm-layer',
            type: 'raster',
            source: 'osm',
            minzoom: 0,
            maxzoom: 19,
          },
        ],
      },
      center: [initialLng, initialLat],
      zoom: 13,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

    const markerEl = document.createElement('div');
    markerEl.innerHTML = `
      <div style="
        background: #FF7900;
        width: 34px;
        height: 34px;
        border-radius: 50% 50% 50% 0;
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 4px 14px rgba(255, 121, 0, 0.5);
        border: 2.5px solid #FFFFFF;
        cursor: grab;
      ">
        <svg style="transform: rotate(45deg); width: 18px; height: 18px; fill: white;" viewBox="0 0 24 24">
          <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
        </svg>
      </div>
    `;

    const marker = new maplibregl.Marker({
      element: markerEl,
      draggable: true,
      anchor: 'bottom',
    })
      .setLngLat([initialLng, initialLat])
      .addTo(map);

    marker.on('dragend', () => {
      const lngLat = marker.getLngLat();
      updatePosition(lngLat.lat, lngLat.lng);
    });

    map.on('click', (e) => {
      updatePosition(e.lngLat.lat, e.lngLat.lng);
    });

    map.on('load', () => map.resize());
    const resizeTimer = setTimeout(() => map.resize(), 180);

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  const handleSearchAddress = async () => {
    const query = searchQuery.trim();
    if (!query) return;

    setIsSearching(true);
    setSearchMessage(null);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(query)}&limit=1`,
        { headers: { 'User-Agent': 'EShopyLocationPicker/1.0' } },
      );
      if (resp.ok) {
        const results = await resp.json();
        if (results && results.length > 0) {
          const item = results[0];
          const newLat = Number(parseFloat(item.lat).toFixed(6));
          const newLng = Number(parseFloat(item.lon).toFixed(6));
          if (mapRef.current) {
            mapRef.current.flyTo({ center: [newLng, newLat], zoom: 15, duration: 1200 });
          }
          const parsed = parseNominatimAddress(item, newLat, newLng);
          setAddressLabel(parsed.formattedAddress || query);
          updatePosition(newLat, newLng, true);
          onChangeRef.current(parsed);
        } else {
          setSearchMessage(`No results found for "${query}". Try adding city or PIN code.`);
        }
      }
    } catch (err) {
      console.error('Failed to geocode address', err);
      setSearchMessage('Unable to search address right now. You can click directly on the map.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setSearchMessage('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setSearchMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        if (mapRef.current) {
          mapRef.current.flyTo({ center: [userLng, userLat], zoom: 16, duration: 1000 });
        }
        updatePosition(userLat, userLng);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setSearchMessage('Could not retrieve your location. Please ensure location permissions are granted.');
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  };

  return (
    <Box sx={{ width: '100%' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Search city, area, or landmark..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleSearchAddress();
            }
          }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" sx={{ color: '#94A3B8' }} />
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <Button
                  type="button"
                  variant="contained"
                  size="small"
                  onClick={handleSearchAddress}
                  disabled={isSearching || !searchQuery.trim()}
                  sx={{ minWidth: 70, py: 0.4, fontSize: '0.75rem' }}
                >
                  {isSearching ? <CircularProgress size={16} color="inherit" /> : 'Search'}
                </Button>
              </InputAdornment>
            ),
          }}
        />

        <Button
          type="button"
          variant="outlined"
          color="secondary"
          size="small"
          onClick={handleLocateMe}
          disabled={isLocating}
          startIcon={isLocating ? <CircularProgress size={16} /> : <MyLocationIcon />}
          sx={{
            borderColor: '#CBD5E1',
            color: '#172B30',
            bgcolor: '#FFFFFF',
            whiteSpace: 'nowrap',
            minHeight: 40,
            '&:hover': { bgcolor: '#F8FAFC', borderColor: '#94A3B8' },
          }}
        >
          {isLocating ? 'Locating...' : 'Locate Me'}
        </Button>
      </Stack>

      {searchMessage && (
        <Typography variant="caption" sx={{ color: '#B45309', fontWeight: 600, display: 'block', mb: 1 }}>
          {searchMessage}
        </Typography>
      )}

      <Box
        sx={{
          position: 'relative',
          width: '100%',
          height,
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid #E2E8F0',
        }}
      >
        <Box ref={mapContainerRef} sx={{ width: '100%', height: '100%' }} />

        <Paper
          elevation={2}
          sx={{
            position: 'absolute',
            top: 10,
            left: '50%',
            transform: 'translateX(-50%)',
            px: 1.75,
            py: 0.5,
            borderRadius: 6,
            bgcolor: 'rgba(23, 43, 48, 0.88)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            pointerEvents: 'none',
            zIndex: 1,
          }}
        >
          <PlaceIcon sx={{ fontSize: 16, color: '#FF7900' }} />
          <Typography variant="caption" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            Click map or drag pin to select seller location
          </Typography>
        </Paper>
      </Box>

      <Paper
        elevation={0}
        sx={{
          mt: 1.5,
          p: 1.5,
          bgcolor: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: 2,
        }}
      >
        <Stack spacing={0.75}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <CheckCircleIcon sx={{ fontSize: 16, color: '#10B981' }} />
            <Typography variant="caption" sx={{ fontWeight: 700, color: '#172B30' }}>
              Pinned Coordinates: {lat}, {lng}
            </Typography>
          </Box>
          {addressLabel && (
            <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
              <strong>Resolved Address:</strong> {addressLabel}
            </Typography>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
