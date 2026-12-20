import 'dotenv/config';
import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import {
  bookingsDb,
  contactDb,
  SERVER_DRIVERS,
  SERVER_LOCATIONS,
  SERVER_VEHICLES,
  ServerLocation,
  supportDb,
  usersDb,
} from './data/store.js';

const app: Express = express();
const PORT = Number(process.env.ODOTAXI_SERVICE_PORT ?? 4011);

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ?? 'http://localhost:5180,http://127.0.0.1:5180'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());

function computeDistanceKm(a: ServerLocation, b: ServerLocation): number {
  const dx = (a.mapX - b.mapX) / 38;
  const dy = (a.mapY - b.mapY) / 38;
  const raw = Math.sqrt(dx * dx + dy * dy) * 1.35;
  return Math.max(2.2, Math.round(raw * 10) / 10);
}

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'odotaxi-service', mode: 'simulated-demo' });
});

app.get('/api/odotaxi/locations', (req: Request, res: Response) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const data = q
    ? SERVER_LOCATIONS.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.area.toLowerCase().includes(q) ||
          l.address.toLowerCase().includes(q),
      )
    : SERVER_LOCATIONS;
  res.json({ locations: data });
});

app.post('/api/odotaxi/fares/estimate', (req: Request, res: Response) => {
  const { tripType, pickup, drop, rentalPackage, outstationRoundTrip, promoCode } = req.body ?? {};
  if (!pickup || !drop) {
    res.status(400).json({ error: 'pickup and drop are required' });
    return;
  }

  const baseDist = computeDistanceKm(pickup, drop);
  const promoValid = String(promoCode ?? '').trim().toUpperCase() === 'ODOLIME';

  const estimates = SERVER_VEHICLES.map((v) => {
    let distanceKm = baseDist;
    let durationMins = Math.max(9, Math.round(baseDist * 3.1));
    let distanceFare = Math.round(distanceKm * v.perKmRate + durationMins * v.perMinRate);
    let baseFare = v.baseFare;

    if (tripType === 'rental' && rentalPackage) {
      distanceKm = Number(rentalPackage.includedKm ?? 20);
      durationMins = Number(rentalPackage.hours ?? 2) * 60;
      baseFare = Math.round(v.baseFare * 2.4 * Number(rentalPackage.multiplier ?? 1));
      distanceFare = Math.round(distanceKm * v.perKmRate * 0.75);
    } else if (tripType === 'outstation') {
      const multiplier = outstationRoundTrip ? 1.85 : 1.05;
      distanceKm = Math.round(Math.max(baseDist * 4.5, 65) * (outstationRoundTrip ? 2 : 1));
      durationMins = Math.round(distanceKm * 1.35);
      baseFare = Math.round(v.baseFare * 3.2);
      distanceFare = Math.round(distanceKm * v.perKmRate * multiplier * 0.85);
    }

    const platformFee = Math.round((baseFare + distanceFare) * 0.06);
    const rawTotal = baseFare + distanceFare + platformFee;
    const discount = promoValid ? Math.min(75, Math.round(rawTotal * 0.15)) : 0;

    return {
      vehicleId: v.id,
      distanceKm,
      durationMins,
      etaMins: v.etaMins,
      baseFare,
      distanceFare,
      platformFee,
      discount,
      totalFare: Math.max(v.baseFare, rawTotal - discount),
    };
  });

  res.json({ estimates });
});

app.get('/api/odotaxi/bookings', (_req: Request, res: Response) => {
  res.json({ bookings: bookingsDb });
});

app.post('/api/odotaxi/bookings', (req: Request, res: Response) => {
  const input = req.body ?? {};
  if (!input.pickup || !input.drop || !input.vehicle || !input.fare) {
    res.status(400).json({ error: 'Invalid booking payload' });
    return;
  }

  const driver = SERVER_DRIVERS[Math.floor(Math.random() * SERVER_DRIVERS.length)] ?? SERVER_DRIVERS[0];
  const booking = {
    id: `ODO-${Math.floor(10000 + Math.random() * 89999)}`,
    ...input,
    status: input.scheduleMode === 'later' ? 'driver_assigned' : 'searching',
    ridePin: String(Math.floor(1000 + Math.random() * 9000)),
    driver,
    createdAt: new Date().toISOString(),
    isSimulated: true,
  };

  bookingsDb.unshift(booking);
  res.status(201).json({ booking });
});

app.patch('/api/odotaxi/bookings/:id/status', (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body ?? {};
  const found = bookingsDb.find((b) => b.id === id);
  if (!found) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  found.status = status;
  res.json({ booking: found });
});

app.post('/api/odotaxi/auth/request-otp', (req: Request, res: Response) => {
  const {
    phone,
    role,
    mode,
    name,
    email,
    password,
    vehicleType,
    vehicleModel,
    plateNumber,
    drivingLicenseNumber,
    city,
    state,
    pincode,
  } = req.body ?? {};

  const digits = String(phone ?? '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
    return;
  }

  const normalizedRole = role === 'partner' ? 'partner' : 'user';
  if (mode === 'register') {
    if (!name?.trim() || name.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (normalizedRole === 'partner') {
      if (!password || String(password).length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      if (!vehicleType || !vehicleModel?.trim() || vehicleModel.trim().length < 2) {
        res.status(400).json({ error: 'Enter vehicle make & model (e.g., Swift Dzire, Bajaj RE).' });
        return;
      }
      if (!plateNumber?.trim() || plateNumber.trim().length < 3) {
        res.status(400).json({ error: 'Vehicle registration number is required.' });
        return;
      }
      if (!drivingLicenseNumber?.trim() || drivingLicenseNumber.trim().length < 4) {
        res.status(400).json({ error: 'Driving license number is required.' });
        return;
      }
      if (!city?.trim() || !state?.trim() || String(pincode ?? '').trim().length !== 6) {
        res.status(400).json({ error: 'City, state, and a 6-digit pincode are required.' });
        return;
      }
    } else if (!email?.trim()) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }
  }

  res.json({ sent: true, demoHint: '1234', role: normalizedRole });
});

app.post('/api/odotaxi/auth/verify-otp', (req: Request, res: Response) => {
  const {
    phone,
    otp,
    role,
    name,
    email,
    vehicleType,
    vehicleModel,
    plateNumber,
    drivingLicenseNumber,
    commercialPermitNumber,
    city,
    state,
    pincode,
    serviceAreas,
  } = req.body ?? {};
  if (!phone || !/^\d{4}$/.test(String(otp ?? '').trim())) {
    res.status(400).json({ error: 'Please enter a valid 4-digit simulated OTP (e.g. 1234).' });
    return;
  }

  const normalizedRole = role === 'partner' ? 'partner' : 'user';
  const accountKey = `${normalizedRole}:${phone}`;
  const existing = usersDb.get(accountKey);
  const profile = existing ?? {
    id: `usr-${normalizedRole}-${Date.now()}`,
    role: normalizedRole,
    name:
      String(name ?? '').trim() ||
      (normalizedRole === 'partner' ? 'Raghavendra K. (Partner)' : 'Aarav Sharma'),
    phone,
    email:
      String(email ?? '').trim() ||
      (normalizedRole === 'partner' ? 'partner.demo@odotaxi.demo' : 'aarav.sharma@odotaxi.demo'),
    memberSince: new Date().toISOString().slice(0, 10),
    preferredPayment: 'upi',
    savedPlaces: [
      { id: 'sp-home', label: 'Home', locationId: 'loc-indiranagar', address: '100 Feet Road, Indiranagar, Bengaluru' },
      { id: 'sp-work', label: 'Work', locationId: 'loc-mgroad', address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru' },
    ],
    ...(normalizedRole === 'partner'
      ? {
          partnerDetails: {
            vehicleType: String(vehicleType ?? '').trim() || 'sedan',
            vehicleModel: String(vehicleModel ?? '').trim() || 'White Suzuki Swift Dzire',
            plateNumber: String(plateNumber ?? '').trim().toUpperCase() || 'KA-03-MZ-4821',
            drivingLicenseNumber:
              String(drivingLicenseNumber ?? '').trim().toUpperCase() || 'KA03-2020-0099112',
            commercialPermitNumber: String(commercialPermitNumber ?? '').trim().toUpperCase() || undefined,
            city: String(city ?? '').trim() || 'Bengaluru',
            state: String(state ?? '').trim() || 'Karnataka',
            pincode: String(pincode ?? '').trim() || '560001',
            serviceAreas: String(serviceAreas ?? '').trim() || 'Airport, MG Road, Indiranagar',
            licenseStatus: 'Pending KYC Review (Demo)',
          },
        }
      : {}),
  };

  usersDb.set(accountKey, profile);
  res.json({ user: profile });
});

app.post('/api/odotaxi/contact', (req: Request, res: Response) => {
  const { name, email, phone, message } = req.body ?? {};
  if (!name?.trim() || !email?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Name, email, and message are required.' });
    return;
  }

  const entry = {
    inquiryId: `INQ-${Math.floor(100000 + Math.random() * 899999)}`,
    name,
    email,
    phone: phone ?? '',
    message,
    submittedAt: new Date().toISOString(),
  };
  contactDb.unshift(entry);
  res.status(201).json({
    ...entry,
    confirmation: 'Your inquiry was received by the ODOO TAXI backend server (simulated demo).',
  });
});

app.post('/api/odotaxi/support', (req: Request, res: Response) => {
  const { category, rideId, subject, description } = req.body ?? {};
  if (!subject?.trim() || !description?.trim()) {
    res.status(400).json({ error: 'Subject and description are required.' });
    return;
  }

  const ticket = {
    ticketId: `SUP-${Math.floor(100000 + Math.random() * 899999)}`,
    category: category ?? 'Bookings',
    rideId,
    subject,
    description,
    submittedAt: new Date().toISOString(),
    status: 'open' as const,
    message: 'Support ticket saved on ODOO TAXI server (simulated demo).',
  };
  supportDb.unshift(ticket);
  res.status(201).json(ticket);
});

app.listen(PORT, () => {
  console.log(`[odotaxi-service] listening on http://localhost:${PORT}`);
});
