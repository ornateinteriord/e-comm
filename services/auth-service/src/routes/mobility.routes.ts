import { Router } from 'express';
import {
  createMobilityContactHandler,
  createMobilityRequestOtpHandler,
  createMobilitySupportHandler,
  createMobilityVerifyOtpHandler,
  submitVaygoEnterpriseLead,
} from '../controllers/mobility.controller.js';

const router: Router = Router();

// ODOO TAXI auth, contact, support routes (migrated from odotaxi-service)
router.post('/api/odotaxi/auth/request-otp', createMobilityRequestOtpHandler('odotaxi'));
router.post('/api/odotaxi/auth/verify-otp', createMobilityVerifyOtpHandler('odotaxi'));
router.post('/api/odotaxi/contact', createMobilityContactHandler('odotaxi'));
router.post('/api/odotaxi/support', createMobilitySupportHandler('odotaxi'));

// Vaygo Carrier auth, contact, support, enterprise routes (migrated from vaygo-carrier-service)
router.post('/api/vaygo/auth/request-otp', createMobilityRequestOtpHandler('vaygo'));
router.post('/api/vaygo/auth/verify-otp', createMobilityVerifyOtpHandler('vaygo'));
router.post('/api/vaygo/contact', createMobilityContactHandler('vaygo'));
router.post('/api/vaygo/support', createMobilitySupportHandler('vaygo'));
router.post('/api/vaygo/enterprise', submitVaygoEnterpriseLead);

export default router;
