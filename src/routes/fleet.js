const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const fleetService = require('../services/fleetService');

const router = express.Router();

router.use(authenticate);

// GET /api/fleet/stops - Configured pickup stops (Bus Stand & Court Stop)
router.get(
  '/stops',
  asyncHandler(async (_req, res) => {
    const stops = await fleetService.getStops();
    res.json({ stops });
  })
);

// GET /api/fleet - All six buses, capacities, availability, drivers, locations, active trips
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const overview = await fleetService.getFleetOverview();
    res.json(overview);
  })
);

// PATCH /api/fleet/buses/:id/status - Admin updates bus availability/maintenance status
router.patch(
  '/buses/:id/status',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const bus = await fleetService.updateBusStatus({
      busId: req.params.id,
      status: req.body.status
    });
    res.json({ bus });
  })
);

// PATCH /api/fleet/drivers/:id/availability - Admin updates driver availability
router.patch(
  '/drivers/:id/availability',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const driver = await fleetService.updateDriverAvailability({
      driverId: req.params.id,
      isAvailable: req.body.isAvailable
    });
    res.json({ driver });
  })
);

module.exports = router;
