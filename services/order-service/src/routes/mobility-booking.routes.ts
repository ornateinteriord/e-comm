import { Router } from 'express';
import {
  createMobilityBookingHandler,
  createVaygoPackersQuote,
  estimateOdoTaxiFares,
  estimateVaygoFares,
  listMobilityBookingsHandler,
  updateMobilityBookingStatusHandler,
} from '../controllers/mobility-booking.controller.js';

const router: Router = Router();

// ODOO TAXI fare estimation & bookings (migrated from odotaxi-service)
router.post('/api/odotaxi/fares/estimate', estimateOdoTaxiFares);
router.get('/api/odotaxi/bookings', listMobilityBookingsHandler('odotaxi'));
router.post('/api/odotaxi/bookings', createMobilityBookingHandler('odotaxi'));
router.patch('/api/odotaxi/bookings/:id/status', updateMobilityBookingStatusHandler('odotaxi'));

// Vaygo Carrier fare estimation, bookings & packers quotes (migrated from vaygo-carrier-service)
router.post('/api/vaygo/fares/estimate', estimateVaygoFares);
router.get('/api/vaygo/bookings', listMobilityBookingsHandler('vaygo'));
router.post('/api/vaygo/bookings', createMobilityBookingHandler('vaygo'));
router.patch('/api/vaygo/bookings/:id/status', updateMobilityBookingStatusHandler('vaygo'));
router.post('/api/vaygo/packers-quote', createVaygoPackersQuote);

export default router;
