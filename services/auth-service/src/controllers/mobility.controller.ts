import { Request, Response } from 'express';
import { createLogger } from '@ornate/logger';
import { ContactMessage } from '../models/contact.model.js';
import {
  MobilityBrand,
  MobilitySupportTicket,
  MobilityUser,
  VaygoEnterpriseLead,
} from '../models/mobility.model.js';

const log = createLogger('mobility-auth-controller');

const NOTIFICATION_SERVICE_URL = (
  process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:4010'
).replace(/\/+$/, '');

function dispatchMobilityNotification(path: string, payload: Record<string, unknown>): void {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  fetch(`${NOTIFICATION_SERVICE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .catch((err) => {
      log.debug({ err: err?.message, path }, 'Mobility notification skipped (non-blocking)');
    })
    .finally(() => clearTimeout(timeout));
}

function validateRequestOtp(
  brand: MobilityBrand,
  body: Record<string, unknown>,
): { error?: string; role: 'user' | 'partner'; digits: string } {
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
  } = body;

  const digits = String(phone ?? '').replace(/\D/g, '').slice(-10);
  const normalizedRole: 'user' | 'partner' = role === 'partner' ? 'partner' : 'user';
  if (digits.length !== 10) {
    return { error: 'Enter a valid 10-digit mobile number.', role: normalizedRole, digits };
  }

  if (mode === 'register') {
    const trimmedName = String(name ?? '').trim();
    const trimmedEmail = String(email ?? '').trim();
    if (!trimmedName || trimmedName.length < 2) {
      return { error: 'Full name must be at least 2 characters.', role: normalizedRole, digits };
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return { error: 'Enter a valid email address.', role: normalizedRole, digits };
    }
    if (normalizedRole === 'partner') {
      if (!password || String(password).length < 6) {
        return { error: 'Password must be at least 6 characters.', role: normalizedRole, digits };
      }
      const trimmedVehicleModel = String(vehicleModel ?? '').trim();
      if (!vehicleType || !trimmedVehicleModel || trimmedVehicleModel.length < 2) {
        return {
          error:
            brand === 'odotaxi'
              ? 'Enter vehicle make & model (e.g., Swift Dzire, Bajaj RE).'
              : 'Vehicle type and make/model are required.',
          role: normalizedRole,
          digits,
        };
      }
      if (!String(plateNumber ?? '').trim() || String(plateNumber ?? '').trim().length < 3) {
        return { error: 'Vehicle registration number is required.', role: normalizedRole, digits };
      }
      if (
        !String(drivingLicenseNumber ?? '').trim() ||
        String(drivingLicenseNumber ?? '').trim().length < 4
      ) {
        return { error: 'Driving license number is required.', role: normalizedRole, digits };
      }
      if (
        !String(city ?? '').trim() ||
        !String(state ?? '').trim() ||
        String(pincode ?? '').trim().length !== 6
      ) {
        return {
          error: 'City, state, and a 6-digit pincode are required.',
          role: normalizedRole,
          digits,
        };
      }
    } else if (!trimmedEmail) {
      return {
        error:
          brand === 'odotaxi'
            ? 'Email address is required.'
            : 'Email is required for customer registration.',
        role: normalizedRole,
        digits,
      };
    }
  }

  return { role: normalizedRole, digits };
}

export function createMobilityRequestOtpHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateRequestOtp(brand, body);
    if (validation.error) {
      res.status(400).json({ error: validation.error });
      return;
    }

    dispatchMobilityNotification('/api/v1/notifications/mobility-event', {
      brand,
      eventType: 'otp_requested',
      phone: validation.digits,
      email: body.email ? String(body.email).trim() : undefined,
      name: body.name ? String(body.name).trim() : undefined,
      metadata: { role: validation.role, mode: body.mode || 'login' },
    });

    res.json({ sent: true, demoHint: '1234', role: validation.role });
  };
}

export function createMobilityVerifyOtpHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const phone = String(body.phone ?? '').trim();
      const otp = String(body.otp ?? '').trim();
      if (!phone || !/^\d{4}$/.test(otp)) {
        res.status(400).json({
          error: 'Please enter a valid 4-digit simulated OTP (e.g. 1234).',
        });
        return;
      }

      const normalizedRole: 'user' | 'partner' = body.role === 'partner' ? 'partner' : 'user';
      const accountKey = `${normalizedRole}:${phone}`;

      let userDoc = await MobilityUser.findOne({ brand, accountKey });

      if (!userDoc) {
        const isOdo = brand === 'odotaxi';
        const defaultName = isOdo
          ? normalizedRole === 'partner'
            ? 'Raghavendra K. (Partner)'
            : 'Aarav Sharma'
          : normalizedRole === 'partner'
            ? 'Mahesh Yadav (Partner)'
            : 'Rohan Verma';
        const defaultEmail = isOdo
          ? normalizedRole === 'partner'
            ? 'partner.demo@odotaxi.demo'
            : 'aarav.sharma@odotaxi.demo'
          : normalizedRole === 'partner'
            ? 'partner.demo@vaygo.carrier'
            : 'rohan.verma@vaygo.carrier';

        const partnerDetails =
          normalizedRole === 'partner'
            ? isOdo
              ? {
                  vehicleType: String(body.vehicleType ?? '').trim() || 'sedan',
                  vehicleModel: String(body.vehicleModel ?? '').trim() || 'White Suzuki Swift Dzire',
                  plateNumber:
                    String(body.plateNumber ?? '').trim().toUpperCase() || 'KA-03-MZ-4821',
                  drivingLicenseNumber:
                    String(body.drivingLicenseNumber ?? '').trim().toUpperCase() ||
                    'KA03-2020-0099112',
                  commercialPermitNumber:
                    String(body.commercialPermitNumber ?? '').trim().toUpperCase() || undefined,
                  city: String(body.city ?? '').trim() || 'Bengaluru',
                  state: String(body.state ?? '').trim() || 'Karnataka',
                  pincode: String(body.pincode ?? '').trim() || '560001',
                  serviceAreas:
                    String(body.serviceAreas ?? '').trim() || 'Airport, MG Road, Indiranagar',
                  licenseStatus: 'Pending KYC Review (Demo)',
                }
              : {
                  vehicleType: String(body.vehicleType ?? '').trim() || 'tata_ace',
                  vehicleModel: String(body.vehicleModel ?? '').trim() || 'Tata Ace Gold Diesel',
                  plateNumber:
                    String(body.plateNumber ?? '').trim().toUpperCase() || 'KA-02-C-8841',
                  drivingLicenseNumber:
                    String(body.drivingLicenseNumber ?? '').trim().toUpperCase() ||
                    'KA01-2020-0011223',
                  commercialPermitNumber:
                    String(body.commercialPermitNumber ?? '').trim().toUpperCase() || undefined,
                  city: String(body.city ?? '').trim() || 'Bengaluru',
                  state: String(body.state ?? '').trim() || 'Karnataka',
                  pincode: String(body.pincode ?? '').trim() || '560001',
                  servicePincodes: String(body.servicePincodes ?? '').trim() || '560001, 560034',
                  vaygoPreferences: body.vaygoPreferences ?? {
                    serviceScope: 'within_city',
                    packersMoversEnabled: false,
                  },
                  licenseStatus: 'Pending KYC Review (Demo)',
                }
            : undefined;

        userDoc = await MobilityUser.create({
          brand,
          accountKey,
          externalId: `${isOdo ? 'usr' : 'vgo'}-${normalizedRole}-${Date.now()}`,
          role: normalizedRole,
          name: String(body.name ?? '').trim() || defaultName,
          phone,
          email: String(body.email ?? '').trim() || defaultEmail,
          memberSince: new Date().toISOString().slice(0, 10),
          preferredPayment: 'upi',
          ...(isOdo
            ? {
                savedPlaces: [
                  {
                    id: 'sp-home',
                    label: 'Home',
                    locationId: 'loc-indiranagar',
                    address: '100 Feet Road, Indiranagar, Bengaluru',
                  },
                  {
                    id: 'sp-work',
                    label: 'Work',
                    locationId: 'loc-mgroad',
                    address: 'Mahatma Gandhi Road, Shivajinagar, Bengaluru',
                  },
                ],
              }
            : {
                savedAddresses: [
                  {
                    id: 'va-1',
                    label: 'Warehouse',
                    locationId: 'vloc-peenya',
                    address: 'Peenya 2nd Stage, Tumkur Road, Bengaluru',
                  },
                  {
                    id: 'va-2',
                    label: 'Office',
                    locationId: 'vloc-koramangala',
                    address: '80 Feet Road, Koramangala, Bengaluru',
                  },
                ],
              }),
          partnerDetails,
        });
      }

      res.json({ user: userDoc.toJSON() });
    } catch (err) {
      log.error({ err, brand }, 'Failed to verify mobility OTP');
      res.status(500).json({ error: 'Failed to verify OTP.' });
    }
  };
}

export function createMobilityContactHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, email, phone, message } = req.body ?? {};
      const cleanName = String(name ?? '').trim();
      const cleanEmail = String(email ?? '').trim().toLowerCase();
      const cleanPhone = String(phone ?? '').trim();
      const cleanMessage = String(message ?? '').trim();

      if (!cleanName || !cleanEmail || !cleanMessage) {
        res.status(400).json({ error: 'Name, email, and message are required.' });
        return;
      }

      const inquiryId = `${brand === 'odotaxi' ? 'INQ' : 'VINQ'}-${Math.floor(100000 + Math.random() * 899999)}`;
      const submittedAt = new Date().toISOString();

      await ContactMessage.create({
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone || undefined,
        subject:
          brand === 'odotaxi'
            ? `ODOO Taxi Inquiry (${inquiryId})`
            : `Vaygo Carrier Inquiry (${inquiryId})`,
        message: cleanMessage,
        status: 'new',
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });

      dispatchMobilityNotification('/api/v1/notifications/mobility-event', {
        brand,
        eventType: 'contact_inquiry',
        email: cleanEmail,
        phone: cleanPhone || undefined,
        name: cleanName,
        referenceId: inquiryId,
      });

      res.status(201).json({
        inquiryId,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        message: cleanMessage,
        submittedAt,
        confirmation:
          brand === 'odotaxi'
            ? 'Your inquiry was received by the ODOO TAXI backend (auth-service).'
            : 'Inquiry received by Vaygo-carrier backend (auth-service).',
      });
    } catch (err) {
      log.error({ err, brand }, 'Failed to save mobility contact inquiry');
      res.status(500).json({ error: 'Failed to submit contact inquiry.' });
    }
  };
}

export function createMobilitySupportHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const { category, rideId, orderId, subject, description } = req.body ?? {};
      const cleanSubject = String(subject ?? '').trim();
      const cleanDescription = String(description ?? '').trim();
      if (!cleanSubject || !cleanDescription) {
        res.status(400).json({ error: 'Subject and description are required.' });
        return;
      }

      const isOdo = brand === 'odotaxi';
      const ticketId = `${isOdo ? 'SUP' : 'VSUP'}-${Math.floor(100000 + Math.random() * 899999)}`;
      const submittedAt = new Date().toISOString();
      const ticketCategory = String(category ?? (isOdo ? 'Bookings' : 'Shipments'));

      await MobilitySupportTicket.create({
        brand,
        ticketId,
        category: ticketCategory,
        rideId: rideId ? String(rideId) : undefined,
        orderId: orderId ? String(orderId) : undefined,
        subject: cleanSubject,
        description: cleanDescription,
        status: 'open',
        submittedAt,
      });

      dispatchMobilityNotification('/api/v1/notifications/mobility-event', {
        brand,
        eventType: 'support_ticket',
        referenceId: ticketId,
        metadata: { category: ticketCategory, subject: cleanSubject },
      });

      res.status(201).json({
        ticketId,
        category: ticketCategory,
        ...(isOdo ? { rideId } : { orderId }),
        subject: cleanSubject,
        description: cleanDescription,
        submittedAt,
        status: 'open' as const,
        message: isOdo
          ? 'Support ticket saved on auth-service.'
          : 'Support ticket saved on auth-service.',
      });
    } catch (err) {
      log.error({ err, brand }, 'Failed to save mobility support ticket');
      res.status(500).json({ error: 'Failed to submit support ticket.' });
    }
  };
}

export async function submitVaygoEnterpriseLead(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const companyName = String(body.companyName ?? '').trim();
    const contactPerson = String(body.contactPerson ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const phone = String(body.phone ?? '').trim();

    if (!companyName || !contactPerson || !email || !phone) {
      res.status(400).json({
        error: 'Company name, contact person, email, and phone are required.',
      });
      return;
    }

    const leadId = `ENT-${Math.floor(100000 + Math.random() * 899999)}`;
    const submittedAt = new Date().toISOString();

    await VaygoEnterpriseLead.create({
      leadId,
      companyName,
      contactPerson,
      email,
      phone,
      payload: body,
      submittedAt,
    });

    dispatchMobilityNotification('/api/v1/notifications/mobility-event', {
      brand: 'vaygo',
      eventType: 'enterprise_lead',
      email,
      phone,
      name: contactPerson,
      referenceId: leadId,
      metadata: { companyName },
    });

    res.status(201).json({
      leadId,
      ...body,
      submittedAt,
      message: 'Enterprise callback request saved on auth-service.',
    });
  } catch (err) {
    log.error({ err }, 'Failed to save Vaygo enterprise lead');
    res.status(500).json({ error: 'Failed to submit enterprise lead.' });
  }
}
