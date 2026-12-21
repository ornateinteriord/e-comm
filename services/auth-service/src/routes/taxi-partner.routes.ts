import { Router } from 'express';
import {
  registerTaxiPartner,
  loginTaxiPartner,
  refreshTaxiPartner,
  logoutTaxiPartner,
  getTaxiPartnerMe,
  updateTaxiPartnerAvailability,
  updateTaxiPartnerLocation,
  heartbeatTaxiPartner,
  uploadTaxiPartnerDocument,
  adminListTaxiPartners,
  adminCreateTaxiPartner,
  adminUpdateTaxiPartnerStatus,
  adminUpdateTaxiPartnerKyc,
  adminUpdateTaxiPartnerDetails,
  adminResetTaxiPartnerPassword,
  adminDeleteTaxiPartner,
} from '../controllers/taxi-partner.controller.js';
import { attachUser, requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { uploadAvatarMiddleware } from '../utils/imagekit.js';

const router: Router = Router();

router.post('/taxi-partners/register', registerTaxiPartner);
router.post('/taxi-partners/login', loginTaxiPartner);
router.post('/taxi-partners/refresh', refreshTaxiPartner);
router.post('/taxi-partners/logout', attachUser, logoutTaxiPartner);
router.get('/taxi-partners/me', attachUser, requireAuth, getTaxiPartnerMe);
router.patch('/taxi-partners/me/availability', attachUser, requireAuth, updateTaxiPartnerAvailability);
router.post('/taxi-partners/me/location', attachUser, requireAuth, updateTaxiPartnerLocation);
router.post('/taxi-partners/me/heartbeat', attachUser, requireAuth, heartbeatTaxiPartner);
router.post(
  '/taxi-partners/me/documents',
  attachUser,
  requireAuth,
  uploadAvatarMiddleware.any(),
  uploadTaxiPartnerDocument,
);

const adminRoles = requireRole('order_manager', 'admin', 'super_admin');
router.get('/admin/taxi-partners', attachUser, requireAuth, adminRoles, adminListTaxiPartners);
router.post('/admin/taxi-partners', attachUser, requireAuth, adminRoles, adminCreateTaxiPartner);
router.patch('/admin/taxi-partners/:id', attachUser, requireAuth, adminRoles, adminUpdateTaxiPartnerDetails);
router.patch('/admin/taxi-partners/:id/status', attachUser, requireAuth, adminRoles, adminUpdateTaxiPartnerStatus);
router.patch('/admin/taxi-partners/:id/kyc', attachUser, requireAuth, adminRoles, adminUpdateTaxiPartnerKyc);
router.patch('/admin/taxi-partners/:id/password', attachUser, requireAuth, adminRoles, adminResetTaxiPartnerPassword);
router.delete('/admin/taxi-partners/:id', attachUser, requireAuth, adminRoles, adminDeleteTaxiPartner);

export default router;
