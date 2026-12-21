import { Router } from 'express';
import { attachUser, requireAuth, requireRole } from '../middleware/auth.middleware.js';
import {
  acceptPartnerTaxiRide,
  adminAssignTaxiDriver,
  adminGetTaxiSettings,
  adminListTaxiDrivers,
  adminListTaxiRides,
  adminUpdateTaxiSettings,
  cancelTaxiRide,
  confirmTaxiRidePayment,
  createTaxiRide,
  getTaxiQuote,
  getTaxiRideById,
  listMyTaxiRides,
  listPartnerTaxiRides,
  rejectPartnerTaxiRide,
  updatePartnerTaxiLocation,
  updatePartnerTaxiRideStatus,
} from '../controllers/taxi.controller.js';

const router: Router = Router();
router.use(attachUser);

const adminRoles = requireRole('order_manager', 'admin', 'super_admin', 'support');

// Public / Customer Taxi routes
router.post('/taxi/quote', getTaxiQuote);
router.post('/taxi/rides', requireAuth, createTaxiRide);
router.post('/taxi/rides/:id/confirm-payment', requireAuth, confirmTaxiRidePayment);
router.get('/taxi/rides', requireAuth, listMyTaxiRides);
router.get('/taxi/rides/:id', requireAuth, getTaxiRideById);
router.post('/taxi/rides/:id/cancel', requireAuth, cancelTaxiRide);

// Taxi Partner routes
router.get('/taxi/partner/rides', requireAuth, listPartnerTaxiRides);
router.post('/taxi/partner/rides/:id/accept', requireAuth, acceptPartnerTaxiRide);
router.post('/taxi/partner/rides/:id/reject', requireAuth, rejectPartnerTaxiRide);
router.patch('/taxi/partner/rides/:id/status', requireAuth, updatePartnerTaxiRideStatus);
router.post('/taxi/partner/rides/:id/location', requireAuth, updatePartnerTaxiLocation);

// Admin Taxi routes
router.get('/admin/taxi/rides', requireAuth, adminRoles, adminListTaxiRides);
router.get('/admin/taxi/drivers', requireAuth, adminRoles, adminListTaxiDrivers);
router.post('/admin/taxi/rides/:id/assign', requireAuth, adminRoles, adminAssignTaxiDriver);
router.get('/admin/taxi/settings', requireAuth, adminRoles, adminGetTaxiSettings);
router.patch('/admin/taxi/settings', requireAuth, adminRoles, adminUpdateTaxiSettings);

export default router;
