import 'dotenv/config';
import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import {
  bookingsDb,
  contactDb,
  enterpriseDb,
  packersDb,
  SERVER_LOCATIONS,
  SERVER_PARTNERS,
  SERVER_VEHICLES,
  ServerLocation,
  supportDb,
  usersDb,
} from './data/store.js';

const app: Express = express();
const PORT = Number(process.env.VAYGO_SERVICE_PORT ?? 4012);

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ?? 'http://localhost:5181,http://127.0.0.1:5181'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());

function computeDistanceKm(a: ServerLocation, b: ServerLocation, stop?: ServerLocation | null): number {
  const seg = (p1: ServerLocation, p2: ServerLocation) => {
    const dx = (p1.mapX - p2.mapX) / 36;
    const dy = (p1.mapY - p2.mapY) / 36;
    return Math.sqrt(dx * dx + dy * dy) * 1.45;
  };
  const total = stop ? seg(a, stop) + seg(stop, b) : seg(a, b);
  return Math.max(2.5, Math.round(total * 10) / 10);
}

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'vaygo-carrier-service', mode: 'simulated-demo' });
});

app.get('/api/vaygo/locations', (req: Request, res: Response) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const locations = q
    ? SERVER_LOCATIONS.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.area.toLowerCase().includes(q) ||
          l.address.toLowerCase().includes(q),
      )
    : SERVER_LOCATIONS;
  res.json({ locations });
});

app.post('/api/vaygo/fares/estimate', (req: Request, res: Response) => {
  const { serviceType, pickup, drop, intermediateStop, helperRequired, protectionCover, promoCode } =
    req.body ?? {};
  if (!pickup || !drop) {
    res.status(400).json({ error: 'pickup and drop are required.' });
    return;
  }

  const baseDist = computeDistanceKm(pickup, drop, intermediateStop);
  const promoValid = String(promoCode ?? '').trim().toUpperCase() === 'VAYGO15';

  const estimates = SERVER_VEHICLES.map((v) => {
    const multiplier = serviceType === 'intercity' ? 2.6 : serviceType === 'packers' ? 1.8 : 1;
    const distanceKm = Math.round(baseDist * multiplier * 10) / 10;
    const durationMins = Math.max(12, Math.round(distanceKm * 2.8));
    const baseFare = v.baseFare;
    const distanceFare = Math.round(distanceKm * v.perKmRate);
    const helperCharge = helperRequired ? v.helperFee : 0;
    const protectionFee = protectionCover ? 35 : 0;
    const platformFee = Math.round((baseFare + distanceFare) * 0.05);
    const rawTotal = baseFare + distanceFare + helperCharge + protectionFee + platformFee;
    const discount = promoValid ? Math.min(180, Math.round(rawTotal * 0.15)) : 0;

    return {
      vehicleId: v.id,
      distanceKm,
      durationMins,
      etaMins: v.etaMins,
      baseFare,
      distanceFare,
      helperCharge,
      protectionFee,
      platformFee,
      discount,
      totalFare: Math.max(v.baseFare, rawTotal - discount),
    };
  });

  res.json({ estimates });
});

app.get('/api/vaygo/bookings', (_req: Request, res: Response) => {
  res.json({ bookings: bookingsDb });
});

app.post('/api/vaygo/bookings', (req: Request, res: Response) => {
  const input = req.body ?? {};
  if (!input.pickup || !input.drop || !input.vehicle || !input.fare) {
    res.status(400).json({ error: 'Invalid shipment booking payload.' });
    return;
  }

  const partner =
    SERVER_PARTNERS[Math.floor(Math.random() * SERVER_PARTNERS.length)] ?? SERVER_PARTNERS[0];
  const booking = {
    id: `VGO-${Math.floor(10000 + Math.random() * 89999)}`,
    ...input,
    status: input.scheduleMode === 'later' ? 'partner_assigned' : 'searching',
    pickupPin: String(Math.floor(1000 + Math.random() * 9000)),
    partner,
    createdAt: new Date().toISOString(),
    isSimulated: true,
  };

  bookingsDb.unshift(booking);
  res.status(201).json({ booking });
});

app.patch('/api/vaygo/bookings/:id/status', (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body ?? {};
  const found = bookingsDb.find((b) => b.id === id);
  if (!found) {
    res.status(404).json({ error: 'Shipment booking not found.' });
    return;
  }
  found.status = status;
  res.json({ booking: found });
});

app.post('/api/vaygo/packers-quote', (req: Request, res: Response) => {
  const { moveSize, pickupFloor, dropFloor, hasLiftPickup, hasLiftDrop, packingTier, phone } =
    req.body ?? {};
  if (!moveSize || !phone) {
    res.status(400).json({ error: 'Move size and phone number are required.' });
    return;
  }

  const baseMap: Record<string, number> = {
    '1BHK': 3400,
    '2BHK': 5800,
    '3BHK': 8900,
    Villa: 14500,
    Office: 11200,
  };
  const base = baseMap[moveSize] ?? 4500;
  const floorPenalty =
    (hasLiftPickup ? 0 : Number(pickupFloor ?? 0) * 350) +
    (hasLiftDrop ? 0 : Number(dropFloor ?? 0) * 350);
  const tierMult = packingTier === 'premium' ? 1.32 : 1;
  const estimatedMin = Math.round((base + floorPenalty) * tierMult);

  const quote = {
    quoteId: `PKR-${Math.floor(100000 + Math.random() * 899999)}`,
    estimatedMin,
    estimatedMax: Math.round(estimatedMin * 1.18),
    assignedCrewSize: moveSize === '1BHK' ? 2 : moveSize === '2BHK' ? 3 : 5,
    recommendedTruck: moveSize === '1BHK' ? 'Mini Truck / 8ft Pickup' : '14ft / 17ft Container Truck',
    message: 'Simulated Packers & Movers quote generated by Vaygo-carrier backend.',
  };

  packersDb.unshift({ ...req.body, ...quote, createdAt: new Date().toISOString() });
  res.status(201).json(quote);
});

app.post('/api/vaygo/auth/request-otp', (req: Request, res: Response) => {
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
        res.status(400).json({ error: 'Vehicle type and make/model are required.' });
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
      res.status(400).json({ error: 'Email is required for customer registration.' });
      return;
    }
  }

  res.json({ sent: true, demoHint: '1234', role: normalizedRole });
});

app.post('/api/vaygo/auth/verify-otp', (req: Request, res: Response) => {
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
    servicePincodes,
    vaygoPreferences,
  } = req.body ?? {};
  if (!phone || !/^\d{4}$/.test(String(otp ?? '').trim())) {
    res.status(400).json({ error: 'Please enter a valid 4-digit simulated OTP (e.g. 1234).' });
    return;
  }

  const normalizedRole = role === 'partner' ? 'partner' : 'user';
  const accountKey = `${normalizedRole}:${phone}`;
  const existing = usersDb.get(accountKey);

  const profile = existing ?? {
    id: `vgo-${normalizedRole}-${Date.now()}`,
    role: normalizedRole,
    name:
      String(name ?? '').trim() ||
      (normalizedRole === 'partner' ? 'Mahesh Yadav (Partner)' : 'Rohan Verma'),
    phone,
    email:
      String(email ?? '').trim() ||
      (normalizedRole === 'partner' ? 'partner.demo@vaygo.carrier' : 'rohan.verma@vaygo.carrier'),
    memberSince: new Date().toISOString().slice(0, 10),
    preferredPayment: 'upi',
    savedAddresses: [
      { id: 'va-1', label: 'Warehouse', locationId: 'vloc-peenya', address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru' },
      { id: 'va-2', label: 'Office', locationId: 'vloc-koramangala', address: '80 Feet Road, Koramangala, Bengaluru' },
    ],
    ...(normalizedRole === 'partner'
      ? {
          partnerDetails: {
            vehicleType: String(vehicleType ?? '').trim() || 'tata_ace',
            vehicleModel: String(vehicleModel ?? '').trim() || 'Tata Ace Gold Diesel',
            plateNumber: String(plateNumber ?? '').trim().toUpperCase() || 'KA-02-C-8841',
            drivingLicenseNumber:
              String(drivingLicenseNumber ?? '').trim().toUpperCase() || 'KA01-2020-0011223',
            commercialPermitNumber: String(commercialPermitNumber ?? '').trim().toUpperCase() || undefined,
            city: String(city ?? '').trim() || 'Bengaluru',
            state: String(state ?? '').trim() || 'Karnataka',
            pincode: String(pincode ?? '').trim() || '560001',
            servicePincodes: String(servicePincodes ?? '').trim() || '560001, 560034',
            vaygoPreferences: vaygoPreferences ?? {
              serviceScope: 'within_city',
              packersMoversEnabled: false,
            },
            licenseStatus: 'Pending KYC Review (Demo)',
          },
        }
      : {}),
  };

  usersDb.set(accountKey, profile);
  res.json({ user: profile });
});

app.post('/api/vaygo/contact', (req: Request, res: Response) => {
  const { name, email, phone, message } = req.body ?? {};
  if (!name?.trim() || !email?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Name, email, and message are required.' });
    return;
  }

  const entry = {
    inquiryId: `VINQ-${Math.floor(100000 + Math.random() * 899999)}`,
    name,
    email,
    phone: phone ?? '',
    message,
    submittedAt: new Date().toISOString(),
  };
  contactDb.unshift(entry);
  res.status(201).json({
    ...entry,
    confirmation: 'Inquiry received by Vaygo-carrier backend server (simulated demo).',
  });
});

app.post('/api/vaygo/support', (req: Request, res: Response) => {
  const { category, orderId, subject, description } = req.body ?? {};
  if (!subject?.trim() || !description?.trim()) {
    res.status(400).json({ error: 'Subject and description are required.' });
    return;
  }

  const ticket = {
    ticketId: `VSUP-${Math.floor(100000 + Math.random() * 899999)}`,
    category: category ?? 'Shipments',
    orderId,
    subject,
    description,
    submittedAt: new Date().toISOString(),
    status: 'open' as const,
    message: 'Support ticket saved on Vaygo-carrier server (simulated demo).',
  };
  supportDb.unshift(ticket);
  res.status(201).json(ticket);
});

app.post('/api/vaygo/enterprise', (req: Request, res: Response) => {
  const { companyName, contactPerson, email, phone } = req.body ?? {};
  if (!companyName?.trim() || !contactPerson?.trim() || !email?.trim() || !phone?.trim()) {
    res.status(400).json({ error: 'Company name, contact person, email, and phone are required.' });
    return;
  }

  const lead = {
    leadId: `ENT-${Math.floor(100000 + Math.random() * 899999)}`,
    ...req.body,
    submittedAt: new Date().toISOString(),
    message: 'Enterprise callback request saved on Vaygo-carrier server (simulated demo).',
  };
  enterpriseDb.unshift(lead);
  res.status(201).json(lead);
});

app.listen(PORT, () => {
  console.log(`[vaygo-carrier-service] listening on http://localhost:${PORT}`);
});
