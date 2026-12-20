import { Router, Request, Response } from 'express';
import { createLogger } from '@ornate/logger';
import {
  DEFAULT_ODOTAXI_LOCATIONS,
  DEFAULT_ODOTAXI_VEHICLES,
  DEFAULT_VAYGO_LOCATIONS,
  DEFAULT_VAYGO_VEHICLES,
  ensureMobilityCatalogSeeded,
  MobilityBrand,
  MobilityLocation,
  MobilityVehicle,
} from '../models/mobility-catalog.model.js';

const log = createLogger('mobility-catalog-routes');
const router: Router = Router();

function listLocationsHandler(brand: MobilityBrand) {
  return async (req: Request, res: Response): Promise<void> => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    try {
      await ensureMobilityCatalogSeeded();
      const docs = await MobilityLocation.find({ brand }).sort({ name: 1 });
      const items =
        docs.length > 0
          ? docs.map((d) => d.toJSON() as Record<string, unknown>)
          : brand === 'odotaxi'
            ? DEFAULT_ODOTAXI_LOCATIONS
            : DEFAULT_VAYGO_LOCATIONS;

      const locations = q
        ? items.filter(
            (l) =>
              String(l.name ?? '').toLowerCase().includes(q) ||
              String(l.area ?? '').toLowerCase().includes(q) ||
              String(l.address ?? '').toLowerCase().includes(q),
          )
        : items;

      res.json({ locations });
    } catch (err) {
      log.warn({ err, brand }, 'Falling back to default mobility locations');
      const fallback =
        brand === 'odotaxi' ? DEFAULT_ODOTAXI_LOCATIONS : DEFAULT_VAYGO_LOCATIONS;
      const locations = q
        ? fallback.filter(
            (l) =>
              l.name.toLowerCase().includes(q) ||
              l.area.toLowerCase().includes(q) ||
              l.address.toLowerCase().includes(q),
          )
        : fallback;
      res.json({ locations });
    }
  };
}

function listVehiclesHandler(brand: MobilityBrand) {
  return async (_req: Request, res: Response): Promise<void> => {
    try {
      await ensureMobilityCatalogSeeded();
      const docs = await MobilityVehicle.find({ brand }).sort({ sortOrder: 1 });
      const vehicles =
        docs.length > 0
          ? docs.map((d) => d.toJSON())
          : (brand === 'odotaxi' ? DEFAULT_ODOTAXI_VEHICLES : DEFAULT_VAYGO_VEHICLES).map(
              ({ sortOrder: _sortOrder, ...rest }) => rest,
            );
      res.json({ vehicles });
    } catch (err) {
      log.warn({ err, brand }, 'Falling back to default mobility vehicles');
      const fallback =
        brand === 'odotaxi' ? DEFAULT_ODOTAXI_VEHICLES : DEFAULT_VAYGO_VEHICLES;
      res.json({ vehicles: fallback.map(({ sortOrder: _sortOrder, ...rest }) => rest) });
    }
  };
}

// ODOO TAXI locations & vehicle catalog (migrated from odotaxi-service)
router.get('/api/odotaxi/locations', listLocationsHandler('odotaxi'));
router.get('/api/odotaxi/vehicles', listVehiclesHandler('odotaxi'));

// Vaygo Carrier locations & vehicle catalog (migrated from vaygo-carrier-service)
router.get('/api/vaygo/locations', listLocationsHandler('vaygo'));
router.get('/api/vaygo/vehicles', listVehiclesHandler('vaygo'));

export default router;
