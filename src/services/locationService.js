const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const { getGpsFreshness } = require('../utils/haversine');
const dispatchConfig = require('../config/dispatchConfig');
const HttpError = require('../utils/httpError');

function validateCoordinates(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new HttpError(400, 'latitude must be a valid number between -90 and 90', 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new HttpError(400, 'longitude must be a valid number between -180 and 180', 'VALIDATION_ERROR');
  }
  return { lat, lon };
}

/**
 * Saves driver's GPS coordinates only during an active trip (privacy & safety safeguard).
 */
async function updateBusLocation({
  busId,
  driverId,
  latitude,
  longitude,
  isSimulated = false,
  isAdmin = false
}) {
  const { lat, lon } = validateCoordinates(latitude, longitude);
  const supabase = getSupabaseAdmin();

  if (!isAdmin) {
    if (!busId) {
      throw new HttpError(400, 'busId is required', 'VALIDATION_ERROR');
    }

    const activeTrips = unwrap(
      await supabase
        .from('trips')
        .select('id, bus_id, driver_id, status')
        .eq('bus_id', busId)
        .eq('driver_id', driverId)
        .eq('status', 'active')
        .limit(1),
      'Failed to verify active trip for GPS update'
    );

    if (activeTrips.length === 0) {
      throw new HttpError(
        403,
        'GPS location sharing is permitted only during an active trip assigned to you.',
        'ACTIVE_TRIP_REQUIRED'
      );
    }
  }

  const nowIso = new Date().toISOString();
  const saved = unwrap(
    await supabase
      .from('bus_locations')
      .upsert(
        {
          bus_id: busId,
          latitude: lat,
          longitude: lon,
          is_simulated: Boolean(isSimulated),
          updated_at: nowIso
        },
        { onConflict: 'bus_id' }
      )
      .select('*, buses(id, bus_number, capacity, status)')
      .single(),
    'Failed to save bus GPS location'
  );

  const freshness = getGpsFreshness(saved.updated_at, dispatchConfig.staleGpsThresholdSeconds);

  return {
    ...saved,
    ...freshness
  };
}

/**
 * Returns latest known locations for all buses with explicit staleness metadata.
 */
async function getLatestBusLocations(now = new Date()) {
  const supabase = getSupabaseAdmin();
  const rows = unwrap(
    await supabase
      .from('bus_locations')
      .select('*, buses(id, bus_number, capacity, status)')
      .order('updated_at', { ascending: false }),
    'Failed to fetch bus locations'
  );

  return rows.map((row) => ({
    ...row,
    ...getGpsFreshness(row.updated_at, dispatchConfig.staleGpsThresholdSeconds, now)
  }));
}

module.exports = {
  updateBusLocation,
  getLatestBusLocations
};
