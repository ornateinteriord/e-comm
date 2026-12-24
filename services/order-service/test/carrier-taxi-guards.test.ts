import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const mockAssignmentFindOne = vi.fn();
const mockAssignmentFind = vi.fn();
const mockCarrierOrderFindOne = vi.fn();
const mockTaxiRideFindOne = vi.fn();
const mockTaxiRideFind = vi.fn();
const mockPartnerFindOne = vi.fn();
const mockPartnerUpdateOne = vi.fn();

vi.mock('mongoose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('mongoose')>();
  return {
    ...actual,
    default: {
      ...actual.default,
      Types: actual.Types,
      connection: {
        getClient: () => ({
          db: () => ({
            collection: () => ({
              findOne: (...args: unknown[]) => mockPartnerFindOne(...args),
              updateOne: (...args: unknown[]) => mockPartnerUpdateOne(...args),
              find: () => ({ toArray: async () => [] }),
            }),
          }),
        }),
      },
    },
  };
});

vi.mock('../src/models/delivery-assignment.model.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/models/delivery-assignment.model.js')>();
  return {
    ...actual,
    DeliveryAssignment: {
      findOne: (...args: unknown[]) => mockAssignmentFindOne(...args),
      find: (...args: unknown[]) => mockAssignmentFind(...args),
    },
  };
});

vi.mock('../src/models/carrier-order.model.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/models/carrier-order.model.js')>();
  return {
    ...actual,
    CarrierOrder: {
      findOne: (...args: unknown[]) => mockCarrierOrderFindOne(...args),
    },
  };
});

vi.mock('../src/models/taxi-ride.model.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/models/taxi-ride.model.js')>();
  return {
    ...actual,
    TaxiRide: {
      findOne: (...args: unknown[]) => mockTaxiRideFindOne(...args),
      find: (...args: unknown[]) => mockTaxiRideFind(...args),
    },
  };
});

vi.mock('../src/services/carrier-dispatch.service.js', () => ({
  getAuthDbForCarrier: () => ({
    collection: () => ({
      findOne: (...args: unknown[]) => mockPartnerFindOne(...args),
      updateOne: (...args: unknown[]) => mockPartnerUpdateOne(...args),
    }),
  }),
  getCarrierOrderQuery: (id: string) => ({ bookingCode: id }),
  syncCarrierOrderFromAssignment: vi.fn().mockResolvedValue(null),
  syncCarrierOrderDeliveryDetails: vi.fn(),
  cancelActiveAssignmentForCarrierOrder: vi.fn().mockResolvedValue(false),
  createAssignmentForCarrierOrder: vi.fn(),
  fetchEligibleCarrierPartners: vi.fn().mockResolvedValue({ candidates: [], nearbyAlternatives: [] }),
  tryAutoAssignCarrierOrder: vi.fn().mockResolvedValue({ assigned: false }),
}));

vi.mock('../src/controllers/delivery.controller.js', () => ({
  triggerThrottledDispatchSweep: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../src/utils/notification.client.js', () => ({
  triggerDeliveryOtpNotification: vi.fn().mockResolvedValue({ delivered: true, emailSent: false, whatsappSent: true }),
}));

import {
  getCarrierBookingById,
  updateVayGoPartnerAssignmentStatus,
} from '../src/controllers/carrier.controller.js';
import {
  getTaxiRideById,
  listPartnerTaxiRides,
  updatePartnerTaxiRideStatus,
} from '../src/controllers/taxi.controller.js';

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: any };
}

const nextFn: NextFunction = (err) => {
  if (err) throw err;
};

describe('VayGo & ODOO Partner State, Geofence & OTP Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPartnerUpdateOne.mockResolvedValue({ modifiedCount: 1 });
  });

  const activeVayGoPartner = {
    _id: '507f1f77bcf86cd799439011',
    partnerId: 'DLV00006',
    partnerProgram: 'vaygo',
    name: 'Test VayGo Partner',
    status: 'active',
    isActive: true,
    kycStatus: 'verified',
    availabilityStatus: 'on_delivery',
  };

  const makeAssignment = (overrides: Record<string, unknown> = {}) => ({
    _id: '507f1f77bcf86cd799439022',
    assignmentCode: 'CRR-ASG-1',
    taskType: 'carrier',
    orderId: '507f1f77bcf86cd799439033',
    orderNumber: 'CRR-1001',
    partnerId: 'DLV00006',
    status: 'accepted',
    pickupOtp: '4321',
    pickupOtpVerified: false,
    deliveryOtp: '8765',
    otpVerified: false,
    pickupLocation: {
      name: 'Sender Hub',
      phone: '9999911111',
      line1: 'MG Road',
      city: 'Bengaluru',
      pincode: '560001',
      lat: 12.9716,
      lng: 77.5946,
    },
    dropLocation: {
      name: 'Receiver Drop',
      phone: '8888822222',
      line1: 'Indiranagar',
      city: 'Bengaluru',
      pincode: '560038',
      lat: 12.9784,
      lng: 77.6408,
    },
    trackingHistory: [],
    save: vi.fn().mockResolvedValue(true),
    toJSON() {
      return { ...this, id: String(this._id) };
    },
    ...overrides,
  });

  it('VayGo: blocks skipping states (accepted -> delivered)', async () => {
    mockPartnerFindOne.mockResolvedValue(activeVayGoPartner);
    mockAssignmentFindOne.mockResolvedValue(makeAssignment({ status: 'accepted' }));

    const req = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'delivered', lat: 12.9784, lng: 77.6408 },
    } as unknown as Request;
    const res = mockRes();

    await updateVayGoPartnerAssignmentStatus(req, res, nextFn);
    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('VayGo: requires live GPS and 300m pickup proximity for arrived_pickup', async () => {
    mockPartnerFindOne.mockResolvedValue(activeVayGoPartner);
    mockCarrierOrderFindOne.mockReturnValue({ select: () => ({ lean: async () => ({ status: 'rider_accepted' }) }) });
    mockAssignmentFindOne.mockResolvedValue(makeAssignment({ status: 'accepted' }));

    // 1. Missing GPS
    const reqNoGps = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'arrived_pickup' },
    } as unknown as Request;
    const resNoGps = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqNoGps, resNoGps, nextFn);
    expect(resNoGps.statusCode).toBe(422);
    expect(resNoGps.body.error.code).toBe('GPS_REQUIRED');

    // 2. Too far (~5 km away at drop point)
    mockAssignmentFindOne.mockResolvedValue(makeAssignment({ status: 'accepted' }));
    const reqFar = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'arrived_pickup', lat: 12.9784, lng: 77.6408 },
    } as unknown as Request;
    const resFar = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqFar, resFar, nextFn);
    expect(resFar.statusCode).toBe(422);
    expect(resFar.body.error.code).toBe('PICKUP_TOO_FAR');
  });

  it('VayGo: rejects picked_up if Pickup OTP is missing or wrong', async () => {
    mockPartnerFindOne.mockResolvedValue(activeVayGoPartner);
    mockCarrierOrderFindOne.mockReturnValue({ select: () => ({ lean: async () => ({ status: 'arrived_pickup' }) }) });
    mockAssignmentFindOne.mockResolvedValue(makeAssignment({ status: 'arrived_pickup' }));

    const reqEmptyOtp = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'picked_up', lat: 12.9716, lng: 77.5946 },
    } as unknown as Request;
    const resEmpty = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqEmptyOtp, resEmpty, nextFn);
    expect(resEmpty.statusCode).toBe(422);
    expect(resEmpty.body.error.code).toBe('PICKUP_OTP_REQUIRED');

    mockAssignmentFindOne.mockResolvedValue(makeAssignment({ status: 'arrived_pickup' }));
    const reqWrongOtp = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'picked_up', pickupOtp: '9999', lat: 12.9716, lng: 77.5946 },
    } as unknown as Request;
    const resWrong = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqWrongOtp, resWrong, nextFn);
    expect(resWrong.statusCode).toBe(400);
    expect(resWrong.body.error.code).toBe('INVALID_PICKUP_OTP');
  });

  it('VayGo: enforces drop 300m geofence & 4-digit delivery OTP on delivered', async () => {
    mockPartnerFindOne.mockResolvedValue(activeVayGoPartner);
    mockCarrierOrderFindOne.mockReturnValue({ select: () => ({ lean: async () => ({ status: 'arrived_drop' }) }) });
    mockAssignmentFindOne.mockResolvedValue(
      makeAssignment({ status: 'arrived_customer', pickupOtpVerified: true }),
    );

    const reqBadOtp = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'delivered', deliveryOtp: '0000', lat: 12.9784, lng: 77.6408 },
    } as unknown as Request;
    const resBadOtp = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqBadOtp, resBadOtp, nextFn);
    expect(resBadOtp.statusCode).toBe(400);
    expect(resBadOtp.body.error.code).toBe('INVALID_OTP');

    const assignment = makeAssignment({ status: 'arrived_customer', pickupOtpVerified: true });
    mockAssignmentFindOne.mockResolvedValue(assignment);
    const reqOk = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'delivered', deliveryOtp: '8765', lat: 12.9784, lng: 77.6408 },
    } as unknown as Request;
    const resOk = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqOk, resOk, nextFn);
    expect(resOk.statusCode).toBe(200);
    expect(resOk.body.data.deliveryOtp).toBeUndefined();
    expect(assignment.otpVerified).toBe(true);

    // Requires Firebase OTP token when firebaseOtpRequired is set and no legacy deliveryOtp is sent
    const fbRequiredAsg = makeAssignment({ status: 'arrived_customer', pickupOtpVerified: true, firebaseOtpRequired: true });
    mockAssignmentFindOne.mockResolvedValue(fbRequiredAsg);
    const reqMissingFb = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'delivered', lat: 12.9784, lng: 77.6408 },
    } as unknown as Request;
    const resMissingFb = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqMissingFb, resMissingFb, nextFn);
    expect(resMissingFb.statusCode).toBe(422);
    expect(resMissingFb.body.error.code).toBe('FIREBASE_OTP_REQUIRED');
  });

  it('ODOO Taxi: strips startOtp from partner rides & blocks skipping arrived_pickup / distant completion', async () => {
    mockPartnerFindOne.mockResolvedValue({ availabilityStatus: 'on_ride' });
    mockTaxiRideFind.mockReturnValue({
      sort: () => ({
        limit: () => ({
          lean: async () => [{ _id: '507f1f77bcf86cd799439055', rideCode: 'ODO-1', startOtp: '5511', status: 'arrived_pickup' }],
        }),
      }),
    });

    const listReq = {
      query: {},
      user: { userId: '1', role: 'taxi_partner', taxiPartnerId: 'ODO0001' },
    } as unknown as Request;
    const listRes = mockRes();
    await listPartnerTaxiRides(listReq, listRes, nextFn);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.items[0].startOtp).toBeUndefined();
    expect(listRes.body.data.items[0].isDropLocked).toBe(true);

    // Exposes pickupOtp to VayGo customer until picked_up
    mockCarrierOrderFindOne.mockReturnValue({
      lean: async () => ({
        _id: '507f1f77bcf86cd799439033',
        userId: 'cust-1',
        bookingCode: 'CRR-1001',
        status: 'arrived_pickup',
        pickupOtp: '4321',
        pickupOtpVerified: false,
      }),
    });
    mockAssignmentFindOne.mockReturnValue({
      select: () => ({
        lean: async () => ({
          _id: '507f1f77bcf86cd799439022',
          assignmentCode: 'CRR-ASG-1',
          pickupOtp: '4321',
          pickupOtpVerified: false,
          deliveryOtp: '8765',
          otpVerified: false,
        }),
      }),
    });
    const trackReq = {
      params: { id: 'CRR-1001' },
      user: { userId: 'cust-1', role: 'customer' },
    } as unknown as Request;
    const trackRes = mockRes();
    await getCarrierBookingById(trackReq, trackRes, nextFn);
    expect(trackRes.statusCode).toBe(200);
    expect(trackRes.body.data.pickupOtp).toBe('4321');
    expect(trackRes.body.data.deliveryOtp).toBeUndefined();

    // Skipping arrived_pickup blocked
    mockTaxiRideFindOne.mockResolvedValue({
      _id: '507f1f77bcf86cd799439055',
      rideCode: 'ODO-1',
      status: 'driver_accepted',
      startOtp: '5511',
      driverDetails: { partnerId: 'ODO0001', partnerMongoId: '1', name: 'Raju' },
      pickupLocation: { lat: 12.9716, lng: 77.5946, line1: 'MG Road' },
      dropLocation: { lat: 12.9784, lng: 77.6408, line1: 'Indiranagar' },
      pricing: { driverPayoutPaise: 15000 },
      statusHistory: [],
      markModified: vi.fn(),
      save: vi.fn(),
    });
    const reqSkip = {
      params: { id: 'ODO-1' },
      user: { userId: '1', role: 'taxi_partner', taxiPartnerId: 'ODO0001' },
      body: { status: 'in_progress', startOtp: '5511', lat: 12.9716, lng: 77.5946 },
    } as unknown as Request;
    const resSkip = mockRes();
    await updatePartnerTaxiRideStatus(reqSkip, resSkip, nextFn);
    expect(resSkip.statusCode).toBe(409);
    expect(resSkip.body.error.code).toBe('INVALID_TRANSITION');

    // Completing ride too far from drop blocked
    mockTaxiRideFindOne.mockResolvedValue({
      _id: '507f1f77bcf86cd799439055',
      rideCode: 'ODO-1',
      status: 'in_progress',
      startOtp: '5511',
      driverDetails: { partnerId: 'ODO0001', partnerMongoId: '1', name: 'Raju' },
      pickupLocation: { lat: 12.9716, lng: 77.5946, line1: 'MG Road' },
      dropLocation: { lat: 12.9784, lng: 77.6408, line1: 'Indiranagar' },
      pricing: { driverPayoutPaise: 15000 },
      statusHistory: [],
      markModified: vi.fn(),
      save: vi.fn(),
    });
    const reqFarComplete = {
      params: { id: 'ODO-1' },
      user: { userId: '1', role: 'taxi_partner', taxiPartnerId: 'ODO0001' },
      body: { status: 'completed', lat: 12.9716, lng: 77.5946 },
    } as unknown as Request;
    const resFarComplete = mockRes();
    await updatePartnerTaxiRideStatus(reqFarComplete, resFarComplete, nextFn);
    expect(resFarComplete.statusCode).toBe(422);
    expect(resFarComplete.body.error.code).toBe('CUSTOMER_TOO_FAR');

    // Hydrates customer live tracking pin from delivery_partners.currentLocation when ride lastKnownLocation is unset
    mockTaxiRideFindOne.mockReturnValue({
      lean: async () => ({
        _id: '507f1f77bcf86cd799439055',
        rideCode: 'ODO-LIVE',
        userId: 'cust-1',
        status: 'driver_accepted',
        paymentStatus: 'paid',
        driverDetails: { partnerId: 'ODO0001', name: 'Raju' },
      }),
    });
    mockPartnerFindOne.mockResolvedValueOnce({
      partnerId: 'ODO0001',
      currentLocation: { lat: 12.972, lng: 77.595, updatedAt: new Date().toISOString() },
    });
    const reqTrackRide = {
      params: { id: 'ODO-LIVE' },
      user: { userId: 'cust-1', role: 'customer' },
    } as unknown as Request;
    const resTrackRide = mockRes();
    await getTaxiRideById(reqTrackRide, resTrackRide, nextFn);
    expect(resTrackRide.statusCode).toBe(200);
    expect(resTrackRide.body.data.driverDetails.lastKnownLocation.lat).toBe(12.972);
    expect(resTrackRide.body.data.driverDetails.currentLocation.lng).toBe(77.595);

    // Fails closed if VayGo pickup coordinates cannot be verified
    mockPartnerFindOne.mockResolvedValue(activeVayGoPartner);
    mockCarrierOrderFindOne.mockReturnValue({ select: () => ({ lean: async () => ({ status: 'rider_accepted' }) }) });
    mockAssignmentFindOne.mockResolvedValue(
      makeAssignment({
        status: 'accepted',
        pickupLocation: { name: 'Unknown', phone: '9999911111', line1: '', city: '', pincode: '' },
      }),
    );
    const reqNoPickupCoords = {
      params: { id: 'CRR-ASG-1' },
      user: { userId: '507f1f77bcf86cd799439011', deliveryPartnerId: 'DLV00006', role: 'delivery_partner' },
      body: { status: 'arrived_pickup', lat: 12.9716, lng: 77.5946 },
    } as unknown as Request;
    const resNoPickupCoords = mockRes();
    await updateVayGoPartnerAssignmentStatus(reqNoPickupCoords, resNoPickupCoords, nextFn);
    expect(resNoPickupCoords.statusCode).toBe(422);
    expect(resNoPickupCoords.body.error.code).toBe('PICKUP_COORDS_MISSING');
  });
});
