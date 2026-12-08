import { Request, Response } from 'express';
import { DeliveryPartner } from '../models/delivery-partner.model.js';
import { Admin } from '../models/admin.model.js';
import {
  RiderSupportTicket,
  generateNextSupportTicketNumber,
} from '../models/rider-support-ticket.model.js';
import { uploadImageWithFallback } from './delivery-partner.controller.js';
import { buildDateRangeCondition } from '../utils/date-filter.js';
import type {
  RiderSupportAttachment,
  RiderSupportCategory,
  RiderSupportFieldChange,
  RiderSupportPriority,
  RiderSupportStatus,
} from '@ornate/types';

const VALID_CATEGORIES: RiderSupportCategory[] = [
  'order_delivery',
  'payout_cod',
  'profile_kyc_change',
  'app_technical',
  'safety_incident',
  'general',
];

const VALID_PRIORITIES: RiderSupportPriority[] = ['low', 'normal', 'high', 'urgent'];

const VALID_STATUSES: RiderSupportStatus[] = [
  'open',
  'in_progress',
  'waiting_on_rider',
  'resolved',
  'closed',
];

function sanitizePreview(text: string): string {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  return cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned;
}

async function extractUploadedAttachments(req: Request): Promise<RiderSupportAttachment[]> {
  const rawFiles = (req as unknown as { files?: Express.Multer.File[] }).files;
  const files = Array.isArray(rawFiles) ? rawFiles.slice(0, 3) : req.file ? [req.file] : [];
  if (files.length === 0) return [];

  return Promise.all(
    files.map(async (file) => {
      const uploaded = await uploadImageWithFallback(file, '/ornate/rider-support');
      return {
        url: uploaded.url,
        fileId: uploaded.fileId,
        name: file.originalname || 'attachment.jpg',
      };
    }),
  );
}

async function resolveAdminDisplayName(req: Request): Promise<string> {
  if (!req.user?.userId) return 'Support Team';
  try {
    const admin = await Admin.findById(req.user.userId).select('name fullName email').lean();
    if (admin) {
      return admin.name || admin.fullName || admin.email || 'Support Team';
    }
  } catch {
    // fallback to JWT email
  }
  return req.user.email || 'Support Team';
}

function parseFieldChange(raw: unknown): RiderSupportFieldChange | undefined {
  if (!raw) return undefined;
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      return undefined;
    }
  } else if (typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return undefined;
  const fieldGroup = String(obj.fieldGroup || '').trim();
  const currentValue = String(obj.currentValue || '').trim();
  const requestedValue = String(obj.requestedValue || '').trim();
  if (!fieldGroup && !currentValue && !requestedValue) return undefined;
  return {
    ...(fieldGroup ? { fieldGroup } : {}),
    ...(currentValue ? { currentValue } : {}),
    ...(requestedValue ? { requestedValue } : {}),
  };
}

// ==========================================
// RIDER SUPPORT ENDPOINTS
// ==========================================

/**
 * GET /api/v1/delivery/support
 */
export async function listMyRiderSupportTickets(req: Request, res: Response): Promise<void> {
  try {
    if (req.user?.role !== 'delivery_partner') {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Delivery partner access required.' },
      });
      return;
    }

    const status = String(req.query.status || '').trim();
    const filter: Record<string, unknown> = { partnerId: req.user.userId };
    if (status === 'active') {
      filter.status = { $in: ['open', 'in_progress', 'waiting_on_rider'] };
    } else if (status === 'completed') {
      filter.status = { $in: ['resolved', 'closed'] };
    } else if (status && VALID_STATUSES.includes(status as RiderSupportStatus)) {
      filter.status = status;
    }

    const [items, unreadCount, activeCount] = await Promise.all([
      RiderSupportTicket.find(filter)
        .select('-__v')
        .sort({ lastMessageAt: -1 })
        .limit(100)
        .lean(),
      RiderSupportTicket.countDocuments({
        partnerId: req.user.userId,
        hasUnreadAdminReply: true,
      }),
      RiderSupportTicket.countDocuments({
        partnerId: req.user.userId,
        status: { $in: ['open', 'in_progress', 'waiting_on_rider'] },
      }),
    ]);

    res.json({
      success: true,
      data: {
        items: items.map((t: any) => ({
          ...t,
          id: String(t._id),
          partnerId: t.partnerId ? String(t.partnerId) : t.partnerId,
          messages: Array.isArray(t.messages)
            ? t.messages.map((m: any) => ({ ...m, id: m._id ? String(m._id) : undefined }))
            : [],
        })),
        total: items.length,
        unreadCount,
        activeCount,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load support tickets.';
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message } });
  }
}

/**
 * POST /api/v1/delivery/support
 */
export async function createRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    if (req.user?.role !== 'delivery_partner') {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Delivery partner access required.' },
      });
      return;
    }

    const partner = await DeliveryPartner.findById(req.user.userId);
    if (!partner) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Delivery partner not found.' },
      });
      return;
    }

    const rawCategory = String(req.body?.category || 'general').trim() as RiderSupportCategory;
    const category: RiderSupportCategory = VALID_CATEGORIES.includes(rawCategory)
      ? rawCategory
      : 'general';

    const rawPriority = String(req.body?.priority || '').trim() as RiderSupportPriority;
    const priority: RiderSupportPriority = VALID_PRIORITIES.includes(rawPriority)
      ? rawPriority
      : category === 'safety_incident'
        ? 'urgent'
        : category === 'order_delivery'
          ? 'high'
          : 'normal';

    const subject = String(req.body?.subject || '').trim();
    const messageText = String(req.body?.message || req.body?.description || '').trim();
    const relatedOrderNumber = String(req.body?.relatedOrderNumber || '').trim() || undefined;
    const relatedAssignmentId = String(req.body?.relatedAssignmentId || '').trim() || undefined;
    const requestedFieldChange = parseFieldChange(req.body?.requestedFieldChange);

    if (subject.length < 4) {
      res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Please enter a short subject (at least 4 characters).' },
      });
      return;
    }

    if (messageText.length < 5) {
      res.status(422).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please describe your issue or request clearly (at least 5 characters).',
        },
      });
      return;
    }

    const [attachments, ticketNumber] = await Promise.all([
      extractUploadedAttachments(req),
      generateNextSupportTicketNumber(),
    ]);
    const now = new Date();

    const ticket = await RiderSupportTicket.create({
      ticketNumber,
      partnerId: partner._id,
      partnerCode: partner.partnerId,
      partnerName: partner.name,
      partnerMobile: partner.mobileNumber,
      category,
      priority,
      status: 'open',
      subject: subject.slice(0, 200),
      relatedOrderNumber,
      relatedAssignmentId,
      requestedFieldChange,
      messages: [
        {
          senderRole: 'rider',
          senderId: String(partner._id),
          senderName: partner.name,
          message: messageText,
          attachments,
          createdAt: now,
        },
      ],
      lastMessagePreview: sanitizePreview(messageText),
      lastMessageBy: 'rider',
      lastMessageAt: now,
      hasUnreadAdminReply: false,
      hasUnreadRiderMessage: true,
    });

    res.status(201).json({
      success: true,
      data: ticket.toJSON(),
      message: `Support query ${ticketNumber} raised. Our team will respond shortly.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create support query.';
    res.status(500).json({ success: false, error: { code: 'CREATE_FAILED', message } });
  }
}

/**
 * GET /api/v1/delivery/support/:id
 */
export async function getMyRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    if (req.user?.role !== 'delivery_partner') {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Delivery partner access required.' },
      });
      return;
    }

    const ticket = await RiderSupportTicket.findOne({
      _id: req.params.id,
      partnerId: req.user.userId,
    });
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support query not found.' },
      });
      return;
    }

    if (ticket.hasUnreadAdminReply) {
      ticket.hasUnreadAdminReply = false;
      await ticket.save();
    }

    res.json({ success: true, data: ticket.toJSON() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch support query.';
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message } });
  }
}

/**
 * POST /api/v1/delivery/support/:id/messages
 */
export async function replyToMyRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    if (req.user?.role !== 'delivery_partner') {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Delivery partner access required.' },
      });
      return;
    }

    const ticket = await RiderSupportTicket.findOne({
      _id: req.params.id,
      partnerId: req.user.userId,
    });
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support query not found.' },
      });
      return;
    }

    if (ticket.status === 'closed') {
      res.status(422).json({
        success: false,
        error: {
          code: 'TICKET_CLOSED',
          message: 'This support query is closed. Please raise a new query if you need further assistance.',
        },
      });
      return;
    }

    const messageText = String(req.body?.message || '').trim();
    const attachments = await extractUploadedAttachments(req);

    if (!messageText && attachments.length === 0) {
      res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Enter a message or attach a photo.' },
      });
      return;
    }

    const partner = await DeliveryPartner.findById(req.user.userId).select('name').lean();
    const now = new Date();
    const bodyText = messageText || `Attached ${attachments.length} photo(s)`;

    if (ticket.status === 'waiting_on_rider' || ticket.status === 'resolved') {
      const previous = ticket.status;
      ticket.status = 'open';
      if (previous === 'resolved') {
        ticket.resolvedAt = undefined;
      }
      ticket.messages.push({
        senderRole: 'system',
        senderName: 'System',
        message:
          previous === 'resolved'
            ? 'Rider reopened this query with a follow-up message.'
            : 'Rider replied — moved back to Open queue.',
        attachments: [],
        createdAt: now,
      });
    }

    ticket.messages.push({
      senderRole: 'rider',
      senderId: req.user.userId,
      senderName: partner?.name || ticket.partnerName,
      message: bodyText,
      attachments,
      createdAt: now,
    });
    ticket.lastMessagePreview = sanitizePreview(bodyText);
    ticket.lastMessageBy = 'rider';
    ticket.lastMessageAt = now;
    ticket.hasUnreadRiderMessage = true;
    ticket.hasUnreadAdminReply = false;

    await ticket.save();
    res.json({ success: true, data: ticket.toJSON() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send reply.';
    res.status(500).json({ success: false, error: { code: 'REPLY_FAILED', message } });
  }
}

/**
 * PATCH /api/v1/delivery/support/:id/close
 */
export async function closeMyRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    if (req.user?.role !== 'delivery_partner') {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Delivery partner access required.' },
      });
      return;
    }

    const ticket = await RiderSupportTicket.findOne({
      _id: req.params.id,
      partnerId: req.user.userId,
    });
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support query not found.' },
      });
      return;
    }

    if (ticket.status !== 'closed') {
      const now = new Date();
      ticket.status = 'closed';
      ticket.closedAt = now;
      ticket.hasUnreadAdminReply = false;
      ticket.messages.push({
        senderRole: 'system',
        senderName: 'System',
        message: 'Ticket marked closed by rider.',
        attachments: [],
        createdAt: now,
      });
      ticket.lastMessagePreview = 'Ticket closed by rider';
      ticket.lastMessageBy = 'system';
      ticket.lastMessageAt = now;
      await ticket.save();
    }

    res.json({ success: true, data: ticket.toJSON() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to close query.';
    res.status(500).json({ success: false, error: { code: 'UPDATE_FAILED', message } });
  }
}

// ==========================================
// ADMIN RIDER SUPPORT DESK ENDPOINTS
// ==========================================

/**
 * GET /api/v1/admin/delivery-support
 */
export async function adminListRiderSupportTickets(req: Request, res: Response): Promise<void> {
  try {
    const status = String(req.query.status || '').trim();
    const category = String(req.query.category || '').trim();
    const priority = String(req.query.priority || '').trim();
    const partnerId = String(req.query.partnerId || '').trim();
    const unreadOnly = String(req.query.unreadOnly || '').trim() === 'true';
    const search = String(req.query.search || '').trim();
    const dateRange = buildDateRangeCondition(req.query.dateFrom, req.query.dateTo);

    const filter: Record<string, unknown> = {};
    if (dateRange) {
      filter.lastMessageAt = dateRange;
    }
    if (status && status !== 'all' && VALID_STATUSES.includes(status as RiderSupportStatus)) {
      filter.status = status;
    }
    if (category && category !== 'all' && VALID_CATEGORIES.includes(category as RiderSupportCategory)) {
      filter.category = category;
    }
    if (priority && priority !== 'all' && VALID_PRIORITIES.includes(priority as RiderSupportPriority)) {
      filter.priority = priority;
    }
    if (partnerId) {
      filter.partnerId = partnerId;
    }
    if (unreadOnly) {
      filter.hasUnreadRiderMessage = true;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { ticketNumber: regex },
        { partnerName: regex },
        { partnerCode: regex },
        { partnerMobile: regex },
        { subject: regex },
        { relatedOrderNumber: regex },
      ];
    }

    const [items, totalAll, openCount, inProgressCount, waitingCount, resolvedCount, closedCount, unreadCount] =
      await Promise.all([
        RiderSupportTicket.find(filter)
          .select('-__v')
          .sort({ hasUnreadRiderMessage: -1, lastMessageAt: -1 })
          .limit(150)
          .lean(),
        RiderSupportTicket.countDocuments({}),
        RiderSupportTicket.countDocuments({ status: 'open' }),
        RiderSupportTicket.countDocuments({ status: 'in_progress' }),
        RiderSupportTicket.countDocuments({ status: 'waiting_on_rider' }),
        RiderSupportTicket.countDocuments({ status: 'resolved' }),
        RiderSupportTicket.countDocuments({ status: 'closed' }),
        RiderSupportTicket.countDocuments({ hasUnreadRiderMessage: true }),
      ]);

    res.json({
      success: true,
      data: {
        items: items.map((t: any) => ({
          ...t,
          id: String(t._id),
          partnerId: t.partnerId ? String(t.partnerId) : t.partnerId,
          messages: Array.isArray(t.messages)
            ? t.messages.map((m: any) => ({ ...m, id: m._id ? String(m._id) : undefined }))
            : [],
        })),
        counts: {
          total: totalAll,
          open: openCount,
          in_progress: inProgressCount,
          waiting_on_rider: waitingCount,
          resolved: resolvedCount,
          closed: closedCount,
          unread: unreadCount,
        },
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to list rider support queries.';
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message } });
  }
}

/**
 * GET /api/v1/admin/delivery-support/:id
 */
export async function adminGetRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    const ticket = await RiderSupportTicket.findById(req.params.id);
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support ticket not found.' },
      });
      return;
    }

    if (ticket.hasUnreadRiderMessage) {
      ticket.hasUnreadRiderMessage = false;
      await ticket.save();
    }

    const partner = await DeliveryPartner.findById(ticket.partnerId);
    res.json({
      success: true,
      data: {
        ...ticket.toJSON(),
        partnerSnapshot: partner ? partner.toJSON() : null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load support ticket.';
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message } });
  }
}

/**
 * POST /api/v1/admin/delivery-support/:id/messages
 */
export async function adminReplyRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    const ticket = await RiderSupportTicket.findById(req.params.id);
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support ticket not found.' },
      });
      return;
    }

    const messageText = String(req.body?.message || '').trim();
    const targetStatus = String(req.body?.status || '').trim() as RiderSupportStatus;
    const resolutionNote = String(req.body?.resolutionNote || '').trim();
    const [attachments, adminName] = await Promise.all([
      extractUploadedAttachments(req),
      resolveAdminDisplayName(req),
    ]);

    if (!messageText && attachments.length === 0) {
      res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Reply message or attachment is required.' },
      });
      return;
    }

    const now = new Date();
    const bodyText = messageText || `Attached ${attachments.length} file(s)`;

    ticket.assignedAdminId = req.user?.userId;
    ticket.assignedAdminName = adminName;

    ticket.messages.push({
      senderRole: 'admin',
      senderId: req.user?.userId,
      senderName: adminName,
      message: bodyText,
      attachments,
      createdAt: now,
    });

    if (targetStatus && VALID_STATUSES.includes(targetStatus) && targetStatus !== ticket.status) {
      ticket.status = targetStatus;
      if (targetStatus === 'resolved') {
        ticket.resolvedAt = now;
        ticket.closedAt = undefined;
        ticket.resolutionNote = resolutionNote || ticket.resolutionNote || bodyText;
      } else if (targetStatus === 'closed') {
        ticket.closedAt = now;
      } else {
        ticket.resolvedAt = undefined;
        ticket.closedAt = undefined;
      }
    } else if (ticket.status === 'open') {
      ticket.status = 'in_progress';
    }

    ticket.lastMessagePreview = sanitizePreview(bodyText);
    ticket.lastMessageBy = 'admin';
    ticket.lastMessageAt = now;
    ticket.hasUnreadAdminReply = true;
    ticket.hasUnreadRiderMessage = false;

    await ticket.save();
    const partner = await DeliveryPartner.findById(ticket.partnerId);

    res.json({
      success: true,
      data: {
        ...ticket.toJSON(),
        partnerSnapshot: partner ? partner.toJSON() : null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to post admin reply.';
    res.status(500).json({ success: false, error: { code: 'REPLY_FAILED', message } });
  }
}

/**
 * PATCH /api/v1/admin/delivery-support/:id
 */
export async function adminUpdateRiderSupportTicket(req: Request, res: Response): Promise<void> {
  try {
    const ticket = await RiderSupportTicket.findById(req.params.id);
    if (!ticket) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Support ticket not found.' },
      });
      return;
    }

    const { status, priority, resolutionNote } = req.body || {};
    const adminName = await resolveAdminDisplayName(req);
    const now = new Date();
    const auditParts: string[] = [];

    if (status && VALID_STATUSES.includes(status) && status !== ticket.status) {
      auditParts.push(`Status changed ${ticket.status} → ${status}`);
      ticket.status = status;
      if (status === 'resolved') {
        ticket.resolvedAt = now;
        ticket.closedAt = undefined;
      } else if (status === 'closed') {
        ticket.closedAt = now;
      } else {
        ticket.resolvedAt = undefined;
        ticket.closedAt = undefined;
      }
      if (status === 'waiting_on_rider' || status === 'resolved') {
        ticket.hasUnreadAdminReply = true;
      }
    }

    if (priority && VALID_PRIORITIES.includes(priority) && priority !== ticket.priority) {
      auditParts.push(`Priority changed ${ticket.priority} → ${priority}`);
      ticket.priority = priority;
    }

    if (typeof resolutionNote === 'string') {
      ticket.resolutionNote = resolutionNote.trim() || undefined;
    }

    if (auditParts.length > 0) {
      ticket.assignedAdminId = req.user?.userId;
      ticket.assignedAdminName = adminName;
      const sysMsg = `${auditParts.join(' • ')} (${adminName})`;
      ticket.messages.push({
        senderRole: 'system',
        senderId: req.user?.userId,
        senderName: 'System',
        message: sysMsg,
        attachments: [],
        createdAt: now,
      });
      ticket.lastMessagePreview = sanitizePreview(sysMsg);
      ticket.lastMessageBy = 'system';
      ticket.lastMessageAt = now;
    }

    ticket.hasUnreadRiderMessage = false;
    await ticket.save();
    const partner = await DeliveryPartner.findById(ticket.partnerId);

    res.json({
      success: true,
      data: {
        ...ticket.toJSON(),
        partnerSnapshot: partner ? partner.toJSON() : null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update support ticket.';
    res.status(500).json({ success: false, error: { code: 'UPDATE_FAILED', message } });
  }
}
