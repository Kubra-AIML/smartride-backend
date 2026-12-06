const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const simulationService = require('../services/simulationService');

const router = express.Router();

router.use(authenticate);

// GET /api/simulation/status - Check whether simulated bus movement is running
router.get('/status', (_req, res) => {
  res.json({ simulation: simulationService.getSimulationStatus() });
});

// POST /api/simulation/step - Advance simulated bus one step toward a stop
router.post(
  '/step',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const { busId, targetStopId, stepFraction } = req.body;
    const location = await simulationService.stepSimulatedBus({
      busId,
      targetStopId,
      stepFraction
    });
    res.json({ location });
  })
);

// POST /api/simulation/start - Start periodic simulated movement fallback
router.post(
  '/start',
  requireRole('driver', 'admin'),
  asyncHandler(async (req, res) => {
    const { busId, targetStopId, intervalMs } = req.body;
    const simulation = simulationService.startSimulation({
      busId,
      targetStopId,
      intervalMs
    });
    res.json({ simulation });
  })
);

// POST /api/simulation/stop - Stop periodic simulated movement
router.post(
  '/stop',
  requireRole('driver', 'admin'),
  (_req, res) => {
    const simulation = simulationService.stopSimulation();
    res.json({ simulation });
  }
);

module.exports = router;
