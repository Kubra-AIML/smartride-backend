const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const { haversineDistanceKm, estimateEtaMinutes, getGpsFreshness } = require('../utils/haversine');
const dispatchConfig = require('../config/dispatchConfig');

/**
 * Computes approximate straight-line Haversine distance and ETA from buses to stops.
 * Explicitly flags stale GPS coordinates so old locations are never presented as live.
 */
async function getApproximateEtas({ busId = null, stopId = null, now = new Date() } = {}) {
  const supabase = getSupabaseAdmin();

  let locQuery = supabase
    .from('bus_locations')
    .select('*, buses(id, bus_number, capacity, status)');
  if (busId) locQuery = locQuery.eq('bus_id', busId);

  let stopQuery = supabase.from('stops').select('id, stop_name, latitude, longitude');
  if (stopId) stopQuery = stopQuery.eq('id', stopId);

  const [locResult, stopResult] = await Promise.all([locQuery, stopQuery]);
  const locations = unwrap(locResult, 'Failed to load bus locations');
  const stops = unwrap(stopResult, 'Failed to load stops');

  const estimates = [];

  for (const loc of locations) {
    const freshness = getGpsFreshness(
      loc.updated_at,
      dispatchConfig.staleGpsThresholdSeconds,
      now
    );

    for (const stop of stops) {
      const distanceKm = haversineDistanceKm(
        loc.latitude,
        loc.longitude,
        stop.latitude,
        stop.longitude
      );
      const etaMinutes = estimateEtaMinutes(distanceKm, dispatchConfig.estimatedSpeedKmh);

      estimates.push({
        busId: loc.bus_id,
        busNumber: loc.buses?.bus_number || null,
        busStatus: loc.buses?.status || null,
        stopId: stop.id,
        stopName: stop.stop_name,
        distanceKm,
        estimatedSpeedKmh: dispatchConfig.estimatedSpeedKmh,
        etaMinutes,
        isApproximate: true,
        etaLabel: freshness.isStale
          ? `~${etaMinutes} min (approx., stale GPS)`
          : `~${etaMinutes} min (approx.)`,
        isSimulated: loc.is_simulated,
        lastUpdatedAt: loc.updated_at,
        ...freshness
      });
    }
  }

  return estimates;
}

module.exports = {
  getApproximateEtas
};
