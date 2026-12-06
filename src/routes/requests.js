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

// POST /api/requests - Student check-in at Bus Stand or Park Stop
router.post(
  '/',
  requireRole('student'),
  asyncHandler(async (req, res) => {
    const { stopId, stopName } = req.body;
    const request = await requestService.createPickupRequest({
      studentId: req.user.id,
      stopId,
      stopName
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
