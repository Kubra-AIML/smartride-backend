const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const requestService = require('../services/requestService');

const router = express.Router();

router.use(authenticate);

// GET /api/requests/me - Student's own pickup requests
router.get(
  '/me',
  requireRole('student', 'admin'),
  asyncHandler(async (req, res) => {
    const requests = await requestService.getStudentRequests(req.user.id);
    res.json({ requests });
  })
);

// GET /api/requests/default-stop - Student's saved default_pickup_stop
router.get(
  '/default-stop',
  requireRole('student', 'admin'),
  asyncHandler(async (req, res) => {
    res.json({ default_pickup_stop: req.user.default_pickup_stop || null });
  })
);

// PATCH /api/requests/default-stop - Save default_pickup_stop on student profile
router.patch(
  '/default-stop',
  requireRole('student'),
  asyncHandler(async (req, res) => {
    const defaultPickupStop = req.body.default_pickup_stop ?? req.body.defaultPickupStop;
    const profile = await requestService.updateStudentDefaultStop({
      studentId: req.user.id,
      defaultPickupStop
    });
    res.json({ profile });
  })
);

// POST /api/requests - Student check-in at Bus Stand or Court Stop (stores today_pickup_stop)
router.post(
  '/',
  requireRole('student'),
  asyncHandler(async (req, res) => {
    const { stopId, stopName, todayPickupStop, today_pickup_stop } = req.body;
    const request = await requestService.createPickupRequest({
      studentId: req.user.id,
      stopId,
      stopName,
      todayPickupStop: today_pickup_stop ?? todayPickupStop
    });
    res.status(201).json({ request });
  })
);

// PATCH /api/requests/:id/cancel - Student cancels their waiting/assigned request
router.patch(
  '/:id/cancel',
  requireRole('student', 'admin'),
  asyncHandler(async (req, res) => {
    const request = await requestService.cancelPickupRequest({
      requestId: req.params.id,
      studentId: req.user.id,
      isAdmin: req.user.role === 'admin'
    });
    res.json({ request });
  })
);

module.exports = router;
