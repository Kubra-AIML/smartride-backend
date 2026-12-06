const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const HttpError = require('../utils/httpError');
const { updateBusLocation } = require('./locationService');

let simulationTimer = null;
let simulationState = {
  running: false,
  busId: null,
  targetStopId: null,
  intervalMs: 3000
};

/**
 * Moves a bus one interpolated step toward a target stop (fallback when real GPS is unavailable).
 */
async function stepSimulatedBus({ busId, targetStopId = null, stepFraction = 0.25 }) {
  const supabase = getSupabaseAdmin();

  const [stops, busLocs] = await Promise.all([
    supabase.from('stops').select('*').order('stop_name', { ascending: true }),
    supabase.from('bus_locations').select('*').eq('bus_id', busId).limit(1)
  ]);

  const stopRows = unwrap(stops, 'Failed to load stops for simulation');
  if (stopRows.length === 0) {
    throw new HttpError(400, 'No stops configured for simulation', 'NO_STOPS');
  }

  const currentLoc = unwrap(busLocs, 'Failed to load current bus location')[0];
  const targetStop = targetStopId
    ? stopRows.find((s) => s.id === targetStopId) || stopRows[0]
    : stopRows[stopRows.length - 1];

  const startLat = currentLoc ? currentLoc.latitude : stopRows[0].latitude;
  const startLon = currentLoc ? currentLoc.longitude : stopRows[0].longitude;

  const fraction = Math.min(1, Math.max(0.05, Number(stepFraction) || 0.25));
  const nextLat = Number((startLat + (targetStop.latitude - startLat) * fraction).toFixed(6));
  const nextLon = Number((startLon + (targetStop.longitude - startLon) * fraction).toFixed(6));

  const updated = await updateBusLocation({
    busId,
    latitude: nextLat,
    longitude: nextLon,
    isSimulated: true,
    isAdmin: true
  });

  return {
    ...updated,
    targetStopName: targetStop.stop_name
  };
}

function startSimulation({ busId, targetStopId = null, intervalMs = 3000 }) {
  if (!busId) {
    throw new HttpError(400, 'busId is required to start simulation', 'VALIDATION_ERROR');
  }

  stopSimulation();

  const safeInterval = Math.max(1000, Number(intervalMs) || 3000);
  simulationState = {
    running: true,
    busId,
    targetStopId,
    intervalMs: safeInterval
  };

  simulationTimer = setInterval(() => {
    stepSimulatedBus({ busId, targetStopId, stepFraction: 0.2 }).catch((err) => {
      console.error('[Simulation Step Error]', err.message);
    });
  }, safeInterval);

  return simulationState;
}

function stopSimulation() {
  if (simulationTimer) {
    clearInterval(simulationTimer);
    simulationTimer = null;
  }
  simulationState = {
    ...simulationState,
    running: false
  };
  return simulationState;
}

function getSimulationStatus() {
  return simulationState;
}

module.exports = {
  stepSimulatedBus,
  startSimulation,
  stopSimulation,
  getSimulationStatus
};
