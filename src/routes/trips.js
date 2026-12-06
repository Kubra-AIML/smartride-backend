const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const tripService = require('../services/tripService');

const router = express.Router();

router.use(authenticate);

// GET /api/trips - List trips (filterable by ?status=)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const trips = await tripService.listTrips({
      status: req.query.status || null,
      driverId: req.query.driverId || null
    });
    res.json({ trips });
  })
);

// GET /api/trips/driver/active - Driver's currently assigned/active trip
router.get(
  '/driver/active',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const trip = await tripService.getDriverActiveTrip(req.user.id);
    res.json({ trip });
  })
);

// PATCH /api/trips/:id/start - Driver starts an approved trip
router.patch(
  '/:id/start',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const trip = await tripService.startTrip({
      tripId: req.params.id,
      driverId: req.user.id,
      isAdmin: req.user.role === 'admin'
    });
    res.json({ trip });
  })
);

// PATCH /api/trips/:id/board - Driver updates onboard passenger count (enforces legal capacity)
router.patch(
  '/:id/board',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const trip = await tripService.updateBoardingCount({
      tripId: req.params.id,
      driverId: req.user.id,
      onboardCount: req.body.onboardCount,
      isAdmin: req.user.role === 'admin'
    });
    res.json({ trip });
  })
);

// PATCH /api/trips/:id/end - Driver ends an active trip
router.patch(
  '/:id/end',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const trip = await tripService.endTrip({
      tripId: req.params.id,
      driverId: req.user.id,
      isAdmin: req.user.role === 'admin'
    });
    res.json({ trip });
  })
);

module.exports = router;
