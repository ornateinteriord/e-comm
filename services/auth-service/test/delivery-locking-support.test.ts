import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

const mockPartnerSave = vi.fn();
const mockFindPartnerById = vi.fn();
const mockUploadToImageKit = vi.fn();

const mockTicketSave = vi.fn();
const mockTicketCreate = vi.fn();
const mockTicketFindOne = vi.fn();
const mockTicketFindById = vi.fn();
const mockGenerateTicketNumber = vi.fn();
const mockAdminFindById = vi.fn();

vi.mock('../src/models/delivery-partner.model.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/models/delivery-partner.model.js')>();
  return {
    ...actual,
    DeliveryPartner: {
      findById: (...args: unknown[]) => mockFindPartnerById(...args),
      findOne: vi.fn(),
    },
  };
});

vi.mock('../src/utils/imagekit.js', () => ({
  uploadToImageKit: (...args: unknown[]) => mockUploadToImageKit(...args),
  uploadAvatarMiddleware: { any: () => (_req: unknown, _res: unknown, next: () => void) => next() },
}));

vi.mock('../src/models/rider-support-ticket.model.js', () => ({
  RiderSupportTicket: {
    create: (...args: unknown[]) => mockTicketCreate(...args),
    findOne: (...args: unknown[]) => mockTicketFindOne(...args),
    findById: (...args: unknown[]) => mockTicketFindById(...args),
    find: vi.fn(),
    countDocuments: vi.fn(),
  },
  generateNextSupportTicketNumber: (...args: unknown[]) => mockGenerateTicketNumber(...args),
}));

vi.mock('../src/models/admin.model.js', () => ({
  Admin: {
    findById: (...args: unknown[]) => mockAdminFindById(...args),
  },
}));

import {
  updateDeliveryPartnerMe,
  uploadDeliveryPartnerDocument,
  resubmitDeliveryPartnerKyc,
} from '../src/controllers/delivery-partner.controller.js';
import {
  replyToMyRiderSupportTicket,
  adminReplyRiderSupportTicket,
} from '../src/controllers/rider-support.controller.js';

function createMockRes() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  return {
    res: { status, json } as unknown as Response,
    status,
    json,
  };
}

describe('Delivery Partner Strict Locking & KYC Transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPartnerSave.mockResolvedValue(undefined);
    mockTicketSave.mockResolvedValue(undefined);
    mockUploadToImageKit.mockResolvedValue({
      url: 'https://ik.imagekit.io/test/uploaded.jpg',
      fileId: 'file_1',
    });
    mockGenerateTicketNumber.mockResolvedValue('SUP-1001');
  });

  it('rejects editing pre-filled locked fields with 403 FIELD_LOCKED', async () => {
    const partnerDoc = {
      _id: 'p1',
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      vehicleType: 'bike',
      vehicleNumber: 'KA01AB1234',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560040',
      servicePincodes: ['560040'],
      kycStatus: 'submitted',
      kycDocuments: { drivingLicenseNumber: 'KA01202011111' },
      bankDetails: { upiId: 'ravi@ybl' },
      save: mockPartnerSave,
      toJSON: () => ({ id: 'p1', name: 'Ravi Kumar' }),
    };
    mockFindPartnerById.mockResolvedValue(partnerDoc);

    const req = {
      user: { userId: 'p1', role: 'delivery_partner', email: 'ravi@example.com' },
      body: {
        name: 'Different Name',
        bankDetails: { upiId: 'hacked@ybl' },
      },
    } as unknown as Request;
    const { res, status, json } = createMockRes();

    await updateDeliveryPartnerMe(req, res);

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'FIELD_LOCKED',
          fields: expect.arrayContaining(['Full Name', 'UPI ID']),
        }),
      }),
    );
    expect(mockPartnerSave).not.toHaveBeenCalled();
  });

  it('rejects incomplete bank details and allows filling empty bank/UPI fields once', async () => {
    const partnerDoc: Record<string, unknown> = {
      _id: 'p1',
      name: 'Ravi Kumar',
      email: '',
      vehicleType: 'bike',
      vehicleNumber: 'KA01AB1234',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560040',
      servicePincodes: ['560040'],
      kycStatus: 'verified',
      kycDocuments: { drivingLicenseNumber: 'KA01202011111' },
      bankDetails: {},
      save: mockPartnerSave,
      toJSON: () => partnerDoc,
    };
    mockFindPartnerById.mockResolvedValue(partnerDoc);

    // Partial bank details -> 422
    const badReq = {
      user: { userId: 'p1', role: 'delivery_partner', email: '' },
      body: {
        bankDetails: { accountNumber: '1234567890' },
      },
    } as unknown as Request;
    const badMock = createMockRes();
    await updateDeliveryPartnerMe(badReq, badMock.res);
    expect(badMock.status).toHaveBeenCalledWith(422);

    // Valid empty fill -> succeeds once
    const goodReq = {
      user: { userId: 'p1', role: 'delivery_partner', email: '' },
      body: {
        email: 'ravi@eshopy.biz',
        bankDetails: {
          accountHolderName: 'Ravi Kumar',
          accountNumber: '1234567890',
          ifscCode: 'SBIN0001234',
          upiId: 'ravi@okaxis',
        },
      },
    } as unknown as Request;
    const goodMock = createMockRes();
    await updateDeliveryPartnerMe(goodReq, goodMock.res);
    expect(goodMock.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(mockPartnerSave).toHaveBeenCalledTimes(1);
    expect((partnerDoc.bankDetails as { ifscCode?: string }).ifscCode).toBe('SBIN0001234');
  });

  it('locks uploaded/verified KYC docs but allows re-uploading when rejected before resubmit', async () => {
    const basePartner = {
      _id: 'p1',
      vehicleType: 'bike',
      kycStatus: 'verified',
      kycDocuments: {
        drivingLicenseNumber: 'DL123',
        drivingLicenseUrl: 'https://ik.imagekit.io/test/dl.jpg',
        vehicleRcUrl: 'https://ik.imagekit.io/test/rc.jpg',
        idProofUrl: 'https://ik.imagekit.io/test/id.jpg',
      },
      save: mockPartnerSave,
      toJSON: function () {
        return this;
      },
    };
    mockFindPartnerById.mockResolvedValue(basePartner);

    const fileReq = {
      user: { userId: 'p1', role: 'delivery_partner' },
      body: { docType: 'drivingLicenseUrl' },
      file: { buffer: Buffer.from('img'), originalname: 'dl2.jpg', mimetype: 'image/jpeg' },
    } as unknown as Request;

    // 1. Verified -> blocked
    const r1 = createMockRes();
    await uploadDeliveryPartnerDocument(fileReq, r1.res);
    expect(r1.status).toHaveBeenCalledWith(403);

    // 2. Submitted -> blocked
    basePartner.kycStatus = 'submitted';
    const r2 = createMockRes();
    await uploadDeliveryPartnerDocument(fileReq, r2.res);
    expect(r2.status).toHaveBeenCalledWith(403);

    // 3. Rejected -> allowed, stays rejected until resubmit
    basePartner.kycStatus = 'rejected';
    const r3 = createMockRes();
    await uploadDeliveryPartnerDocument(fileReq, r3.res);
    expect(r3.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(basePartner.kycStatus).toBe('rejected');

    // 4. Explicit resubmit -> moves rejected -> submitted
    const r4 = createMockRes();
    await resubmitDeliveryPartnerKyc(
      { user: { userId: 'p1', role: 'delivery_partner' } } as unknown as Request,
      r4.res,
    );
    expect(basePartner.kycStatus).toBe('submitted');
  });
});

describe('Rider Support Ticket State Machine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTicketSave.mockResolvedValue(undefined);
    mockAdminFindById.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve({ name: 'Support Agent' }) }),
    });
  });

  it('transitions waiting_on_rider -> open on rider reply and blocks closed tickets', async () => {
    const ticket: Record<string, unknown> = {
      _id: 't1',
      partnerId: 'p1',
      partnerName: 'Ravi',
      status: 'waiting_on_rider',
      hasUnreadRiderMessage: false,
      hasUnreadAdminReply: true,
      messages: [],
      save: mockTicketSave,
      toJSON: () => ticket,
    };
    mockTicketFindOne.mockResolvedValue(ticket);
    mockFindPartnerById.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve({ name: 'Ravi' }) }),
    });

    const req = {
      params: { id: 't1' },
      user: { userId: 'p1', role: 'delivery_partner' },
      body: { message: 'Here is the screenshot' },
    } as unknown as Request;
    const { res, json } = createMockRes();

    await replyToMyRiderSupportTicket(req, res);
    expect(ticket.status).toBe('open');
    expect(ticket.hasUnreadRiderMessage).toBe(true);
    expect(ticket.hasUnreadAdminReply).toBe(false);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

    // Closed ticket rejects replies with 422
    ticket.status = 'closed';
    const closedRes = createMockRes();
    await replyToMyRiderSupportTicket(req, closedRes.res);
    expect(closedRes.status).toHaveBeenCalledWith(422);
  });

  it('transitions open -> resolved and notifies rider when admin resolves', async () => {
    const ticket: Record<string, unknown> = {
      _id: 't2',
      partnerId: 'p1',
      status: 'open',
      hasUnreadAdminReply: false,
      hasUnreadRiderMessage: true,
      messages: [],
      save: mockTicketSave,
      toJSON: () => ticket,
    };
    mockTicketFindById.mockResolvedValue(ticket);
    mockFindPartnerById.mockResolvedValue({ toJSON: () => ({ id: 'p1' }) });

    const req = {
      params: { id: 't2' },
      user: { userId: 'a1', role: 'support', email: 'support@eshopy.biz' },
      body: { message: 'Bank account updated!', status: 'resolved' },
    } as unknown as Request;
    const { res, json } = createMockRes();

    await adminReplyRiderSupportTicket(req, res);
    expect(ticket.status).toBe('resolved');
    expect(ticket.hasUnreadAdminReply).toBe(true);
    expect(ticket.hasUnreadRiderMessage).toBe(false);
    expect(ticket.resolutionNote).toBe('Bank account updated!');
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });
});
