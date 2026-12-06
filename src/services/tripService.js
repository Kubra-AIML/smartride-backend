const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const HttpError = require('../utils/httpError');
const { createStatusMessage } = require('./messageService');

async function listTrips({ status = null, driverId = null } = {}) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('trips')
    .select('*, buses(id, bus_number, capacity, status), stops(id, stop_name, latitude, longitude), profiles!trips_driver_id_fkey(id, name)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (status) query = query.eq('status', status);
  if (driverId) query = query.eq('driver_id', driverId);

  return unwrap(await query, 'Failed to list trips');
}

async function getDriverActiveTrip(driverId) {
  const supabase = getSupabaseAdmin();
  const trips = unwrap(
    await supabase
      .from('trips')
      .select('*, buses(id, bus_number, capacity, status), stops(id, stop_name, latitude, longitude)')
      .eq('driver_id', driverId)
      .in('status', ['approved', 'active'])
      .order('created_at', { ascending: false })
      .limit(1),
    'Failed to load driver active trip'
  );

  return trips[0] || null;
}

async function startTrip({ tripId, driverId, isAdmin = false }) {
  const supabase = getSupabaseAdmin();

  const trip = unwrap(
    await supabase
      .from('trips')
      .select('*, buses(id, bus_number, capacity), stops(id, stop_name)')
      .eq('id', tripId)
      .single(),
    'Trip not found'
  );

  if (!isAdmin && trip.driver_id !== driverId) {
    throw new HttpError(403, 'You are not assigned to this trip', 'FORBIDDEN');
  }

  if (trip.status !== 'approved') {
    throw new HttpError(
      400,
      `Only approved trips can be started (current status: ${trip.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const updated = unwrap(
    await supabase
      .from('trips')
      .update({
        status: 'active',
        start_time: new Date().toISOString()
      })
      .eq('id', tripId)
      .select('*, buses(id, bus_number, capacity), stops(id, stop_name)')
      .single(),
    'Failed to start trip'
  );

  unwrap(
    await supabase.from('buses').update({ status: 'on_trip' }).eq('id', trip.bus_id),
    'Failed to mark bus on_trip'
  );

  await createStatusMessage({
    stopId: trip.stop_id,
    tripId: trip.id,
    targetRole: 'all',
    level: 'info',
    message: `${trip.buses.bus_number} has started its trip to ${trip.stops?.stop_name || 'pickup stop'}. Live GPS tracking is active.`
  });

  return updated;
}

async function updateBoardingCount({ tripId, driverId, onboardCount, isAdmin = false }) {
  const count = Number.parseInt(onboardCount, 10);
  if (!Number.isFinite(count) || count < 0) {
    throw new HttpError(400, 'onboardCount must be a non-negative integer', 'VALIDATION_ERROR');
  }

  const supabase = getSupabaseAdmin();
  const trip = unwrap(
    await supabase
      .from('trips')
      .select('*, buses(id, bus_number, capacity)')
      .eq('id', tripId)
      .single(),
    'Trip not found'
  );

  if (!isAdmin && trip.driver_id !== driverId) {
    throw new HttpError(403, 'You are not assigned to this trip', 'FORBIDDEN');
  }

  if (!['approved', 'active'].includes(trip.status)) {
    throw new HttpError(400, 'Can only update boarding on approved or active trips', 'INVALID_STATUS');
  }

  if (count > trip.buses.capacity) {
    throw new HttpError(
      400,
      `Onboard count (${count}) exceeds legal capacity (${trip.buses.capacity}) of ${trip.buses.bus_number}`,
      'CAPACITY_EXCEEDED'
    );
  }

  return unwrap(
    await supabase
      .from('trips')
      .update({ onboard_count: count })
      .eq('id', tripId)
      .select('*')
      .single(),
    'Failed to update onboard count'
  );
}

async function endTrip({ tripId, driverId, isAdmin = false }) {
  const supabase = getSupabaseAdmin();

  const trip = unwrap(
    await supabase
      .from('trips')
      .select('*, buses(id, bus_number), stops(id, stop_name)')
      .eq('id', tripId)
      .single(),
    'Trip not found'
  );

  if (!isAdmin && trip.driver_id !== driverId) {
    throw new HttpError(403, 'You are not assigned to this trip', 'FORBIDDEN');
  }

  if (trip.status !== 'active') {
    throw new HttpError(
      400,
      `Only active trips can be ended (current status: ${trip.status})`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const updated = unwrap(
    await supabase
      .from('trips')
      .update({
        status: 'completed',
        end_time: new Date().toISOString()
      })
      .eq('id', tripId)
      .select('*, buses(id, bus_number), stops(id, stop_name)')
      .single(),
    'Failed to complete trip'
  );

  unwrap(
    await supabase.from('buses').update({ status: 'available' }).eq('id', trip.bus_id),
    'Failed to mark bus available'
  );

  unwrap(
    await supabase
      .from('pickup_requests')
      .update({ status: 'completed' })
      .eq('trip_id', trip.id)
      .in('status', ['assigned', 'boarded']),
    'Failed to complete assigned pickup requests'
  );

  await createStatusMessage({
    stopId: trip.stop_id,
    tripId: trip.id,
    targetRole: 'all',
    level: 'success',
    message: `${trip.buses.bus_number} completed its trip${trip.stops?.stop_name ? ` for ${trip.stops.stop_name}` : ''}.`
  });

  return updated;
}

module.exports = {
  listTrips,
  getDriverActiveTrip,
  startTrip,
  updateBoardingCount,
  endTrip
};
