const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const { getGpsFreshness } = require('../utils/haversine');
const dispatchConfig = require('../config/dispatchConfig');
const HttpError = require('../utils/httpError');

async function getStops() {
  const supabase = getSupabaseAdmin();
  return unwrap(
    await supabase
      .from('stops')
      .select('id, stop_name, latitude, longitude')
      .order('stop_name', { ascending: true }),
    'Failed to load stops'
  );
}

async function getFleetOverview() {
  const supabase = getSupabaseAdmin();

  const [buses, locations, drivers, activeTrips] = await Promise.all([
    supabase.from('buses').select('*').order('bus_number', { ascending: true }),
    supabase.from('bus_locations').select('*'),
    supabase
      .from('profiles')
      .select('id, name, role, is_available')
      .eq('role', 'driver')
      .order('name', { ascending: true }),
    supabase
      .from('trips')
      .select('*, stops(id, stop_name), profiles!trips_driver_id_fkey(id, name)')
      .in('status', ['approved', 'active'])
      .order('created_at', { ascending: false })
  ]);

  const busRows = unwrap(buses, 'Failed to load buses');
  const locationRows = unwrap(locations, 'Failed to load bus locations');
  const driverRows = unwrap(drivers, 'Failed to load drivers');
  const tripRows = unwrap(activeTrips, 'Failed to load active trips');

  const locationMap = new Map(locationRows.map((loc) => [loc.bus_id, loc]));
  const busyDriverIds = new Set(tripRows.map((t) => t.driver_id));

  const enrichedBuses = busRows.map((bus) => {
    const loc = locationMap.get(bus.id) || null;
    const currentTrip = tripRows.find((t) => t.bus_id === bus.id) || null;
    const freshness = loc
      ? getGpsFreshness(loc.updated_at, dispatchConfig.staleGpsThresholdSeconds)
      : getGpsFreshness(null, dispatchConfig.staleGpsThresholdSeconds);

    const onboardCount = currentTrip ? currentTrip.onboard_count : 0;
    const remainingLegalCapacity = Math.max(0, bus.capacity - onboardCount);

    return {
      ...bus,
      remainingLegalCapacity,
      currentTrip,
      location: loc
        ? {
            ...loc,
            ...freshness
          }
        : null
    };
  });

  const enrichedDrivers = driverRows.map((driver) => ({
    ...driver,
    isBusyOnTrip: busyDriverIds.has(driver.id),
    isEligibleForDispatch: Boolean(driver.is_available) && !busyDriverIds.has(driver.id)
  }));

  return {
    buses: enrichedBuses,
    drivers: enrichedDrivers,
    activeTrips: tripRows
  };
}

async function updateBusStatus({ busId, status }) {
  const allowed = ['available', 'assigned', 'on_trip', 'maintenance', 'unavailable'];
  if (!allowed.includes(status)) {
    throw new HttpError(400, `Invalid bus status "${status}"`, 'VALIDATION_ERROR');
  }

  const supabase = getSupabaseAdmin();
  return unwrap(
    await supabase
      .from('buses')
      .update({ status })
      .eq('id', busId)
      .select('*')
      .single(),
    'Failed to update bus status'
  );
}

async function updateDriverAvailability({ driverId, isAvailable }) {
  const supabase = getSupabaseAdmin();
  return unwrap(
    await supabase
      .from('profiles')
      .update({ is_available: Boolean(isAvailable) })
      .eq('id', driverId)
      .eq('role', 'driver')
      .select('id, name, role, is_available')
      .single(),
    'Failed to update driver availability'
  );
}

module.exports = {
  getStops,
  getFleetOverview,
  updateBusStatus,
  updateDriverAvailability
};
