const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');
const etaService = require('../services/etaService');

const router = express.Router();

// GET /api/eta - Approximate Haversine ETA for bus(es) to stop(s)
router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const estimates = await etaService.getApproximateEtas({
      busId: req.query.busId || null,
      stopId: req.query.stopId || null
    });
    res.json({
      isApproximate: true,
      note: 'ETAs are approximate straight-line Haversine estimates, not guaranteed road arrival times.',
      estimates
    });
  })
);

module.exports = router;
