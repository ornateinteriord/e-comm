import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

const mockAssignmentFindOne = vi.fn();
const mockAssignmentExists = vi.fn();
const mockOrderFindOne = vi.fn();
const mockPartnerFindOne = vi.fn();
const mockPartnerUpdateOne = vi.fn();
const mockGeocodeStopLocation = vi.fn();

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
      exists: (...args: unknown[]) => mockAssignmentExists(...args),
    },
  };
});

vi.mock('../src/models/order.model.js', () => ({
  Order: {
    findOne: (...args: unknown[]) => mockOrderFindOne(...args),
  },
}));

vi.mock('../src/utils/geocode.js', () => ({
  geocodeStopLocation: (...args: unknown[]) => mockGeocodeStopLocation(...args),
}));

vi.mock('../src/utils/notification.client.js', () => ({
  triggerOrderDeliveredNotification: vi.fn(),
  triggerOrderDispatchedNotification: vi.fn(),
}));

import { claimAvailableOrder, updateDeliveryProgress } from '../src/controllers/delivery.controller.js';

function createMockRes() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  return {
    res: { status, json } as unknown as Response,
    status,
    json,
  };
}

function makeQueryResult<T>(value: T) {
  return {
    select: () => ({
      lean: async () => value,
    }),
    then: (resolve: (val: T) => void, reject: (err: unknown) => void) =>
      Promise.resolve(value).then(resolve, reject),
  };
}

const activePartner = {
  _id: '507f1f77bcf86cd799439011',
  partnerId: 'DLV00001',
  name: 'Ramesh',
  mobileNumber: '9876543210',
  vehicleType: 'bike',
  vehicleNumber: 'KA01AB1234',
  status: 'active',
  isActive: true,
  kycStatus: 'verified',
  availabilityStatus: 'on_delivery',
  currentLocation: { lat: 12.9716, lng: 77.5946, updatedAt: new Date().toISOString() },
};

describe('Delivery Controller: Double-Claim Guard & Fast Undelivered Transition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPartnerFindOne.mockResolvedValue(activePartner);
    mockPartnerUpdateOne.mockResolvedValue({ acknowledged: true });
    mockGeocodeStopLocation.mockResolvedValue({ lat: 12.97, lng: 77.59 });
  });

  it('rejects claimAvailableOrder with 409 ACTIVE_TRIP_IN_PROGRESS if partner already has an active delivery', async () => {
    mockAssignmentFindOne.mockReturnValue(
      makeQueryResult({ orderNumber: 'ORD-523548-7799', assignmentCode: 'DLV-ASG-1', status: 'picked_up' }),
    );
    mockOrderFindOne.mockResolvedValue({
      _id: '507f1f77bcf86cd799439022',
      orderNumber: 'ORD-875972-7042',
      sellerAcceptanceStatus: 'accepted',
      fulfilmentStatus: 'confirmed',
    });

    const req = {
      user: { userId: activePartner._id, role: 'delivery_partner', deliveryPartnerId: 'DLV00001' },
      params: { orderId: 'ORD-875972-7042' },
    } as unknown as Request;
    const { res, status, json } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await claimAvailableOrder(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'ACTIVE_TRIP_IN_PROGRESS',
        }),
      }),
    );
    expect(mockGeocodeStopLocation).not.toHaveBeenCalled();
  });

  it('marks delivery failed without external geocoding and keeps availability on_delivery when another task remains', async () => {
    const assignmentDoc = {
      _id: '507f1f77bcf86cd799439033',
      assignmentCode: 'DLV-ASG-7042',
      orderId: '507f1f77bcf86cd799439044',
      orderNumber: 'ORD-875972-7042',
      partnerId: 'DLV00001',
      status: 'accepted',
      pickupLocation: { name: 'Store', line1: 'Line 1', city: 'Bengaluru', pincode: '560040' },
      dropLocation: { name: 'Customer', line1: 'Balpa', city: 'Balpa', pincode: '574232' },
      trackingHistory: [] as unknown[],
      save: vi.fn().mockResolvedValue(undefined),
      toJSON: function () {
        return { ...this, id: String(this._id) };
      },
    };
    const orderDoc = {
      _id: '507f1f77bcf86cd799439044',
      orderNumber: 'ORD-875972-7042',
      fulfilmentStatus: 'confirmed',
      statusHistory: [] as unknown[],
      markModified: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
    };

    mockAssignmentFindOne.mockReturnValue(makeQueryResult(assignmentDoc));
    mockOrderFindOne.mockResolvedValue(orderDoc);
    mockAssignmentExists.mockResolvedValue({ _id: 'other_active_assignment' });

    const req = {
      user: { userId: activePartner._id, role: 'delivery_partner', deliveryPartnerId: 'DLV00001' },
      params: { id: '507f1f77bcf86cd799439033' },
      body: { status: 'failed', reason: 'Customer unavailable / phone unreachable' },
    } as unknown as Request;
    const { res, json } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await updateDeliveryProgress(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockGeocodeStopLocation).not.toHaveBeenCalled();
    expect(assignmentDoc.save).toHaveBeenCalledTimes(1);
    expect(assignmentDoc.status).toBe('failed');
    expect(mockPartnerUpdateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({ availabilityStatus: 'on_delivery' }),
      }),
    );
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        message: 'Delivery status updated to failed.',
      }),
    );
  });

  it('sets partner availability to online on failed delivery when no other active task remains', async () => {
    const assignmentDoc = {
      _id: '507f1f77bcf86cd799439055',
      assignmentCode: 'DLV-ASG-7799',
      orderId: '507f1f77bcf86cd799439066',
      orderNumber: 'ORD-523548-7799',
      partnerId: 'DLV00001',
      status: 'accepted',
      pickupLocation: { name: 'Store', line1: 'Line 1', city: 'Bengaluru', pincode: '560040' },
      dropLocation: { name: 'Customer', line1: 'Area', city: 'Bengaluru', pincode: '560001' },
      trackingHistory: [] as unknown[],
      save: vi.fn().mockResolvedValue(undefined),
      toJSON: function () {
        return { ...this, id: String(this._id) };
      },
    };
    mockAssignmentFindOne.mockReturnValue(makeQueryResult(assignmentDoc));
    mockOrderFindOne.mockResolvedValue(null);
    mockAssignmentExists.mockResolvedValue(null);

    const req = {
      user: { userId: activePartner._id, role: 'delivery_partner', deliveryPartnerId: 'DLV00001' },
      params: { id: '507f1f77bcf86cd799439055' },
      body: { status: 'failed', reason: 'Premises closed / gate locked' },
    } as unknown as Request;
    const { res, json } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    await updateDeliveryProgress(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(mockGeocodeStopLocation).not.toHaveBeenCalled();
    expect(mockPartnerUpdateOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({ availabilityStatus: 'online' }),
      }),
    );
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
});
