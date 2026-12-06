const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const HttpError = require('../utils/httpError');
const { getWaitingDemandByStop } = require('./demandService');
const { getFleetOverview } = require('./fleetService');
const { evaluateDispatch } = require('./dispatchEngine');
const { createStatusMessage } = require('./messageService');
const dispatchConfig = require('../config/dispatchConfig');

async function getDispatchRecommendations(now = new Date()) {
  const [stopDemands, fleet] = await Promise.all([
    getWaitingDemandByStop(now),
    getFleetOverview()
  ]);

  return evaluateDispatch({
    stopDemands,
    buses: fleet.buses,
    drivers: fleet.drivers,
    now,
    config: dispatchConfig
  });
}

/**
 * Commits an approved dispatch recommendation or admin manual override.
 * Enforces bus/driver availability and legal capacity (never overbooks).
 */
async function commitDispatch({
  adminId,
  busId,
  driverId,
  stopId,
  reason = 'Admin approved dispatch',
  isOverride = false
}) {
  if (!busId || !driverId || !stopId) {
    throw new HttpError(400, 'busId, driverId, and stopId are required', 'VALIDATION_ERROR');
  }

  const supabase = getSupabaseAdmin();

  const [busResult, driverResult, stopResult, driverTripsResult] = await Promise.all([
    supabase.from('buses').select('*').eq('id', busId).single(),
    supabase
      .from('profiles')
      .select('id, name, role, is_available')
      .eq('id', driverId)
      .eq('role', 'driver')
      .single(),
    supabase.from('stops').select('*').eq('id', stopId).single(),
    supabase
      .from('trips')
      .select('id, status')
      .eq('driver_id', driverId)
      .in('status', ['approved', 'active'])
  ]);

  const bus = unwrap(busResult, 'Bus not found');
  const driver = unwrap(driverResult, 'Driver not found');
  const stop = unwrap(stopResult, 'Stop not found');
  const activeDriverTrips = unwrap(driverTripsResult, 'Failed to verify driver trips');

  if (bus.status !== 'available') {
    throw new HttpError(
      409,
      `Bus ${bus.bus_number} is not available (current status: ${bus.status})`,
      'BUS_UNAVAILABLE'
    );
  }

  if (!driver.is_available || activeDriverTrips.length > 0) {
    throw new HttpError(
      409,
      `Driver ${driver.name} is not eligible/available for dispatch`,
      'DRIVER_UNAVAILABLE'
    );
  }

  // Fetch waiting requests for this stop in FIFO order, capped at legal bus capacity
  const waitingRequests = unwrap(
    await supabase
      .from('pickup_requests')
      .select('id')
      .eq('stop_id', stop.id)
      .eq('status', 'waiting')
      .order('created_at', { ascending: true })
      .limit(bus.capacity),
    'Failed to fetch waiting requests for assignment'
  );

  if (waitingRequests.length === 0 && !isOverride) {
    throw new HttpError(
      400,
      `No waiting students at ${stop.stop_name}. Use manual override if dispatching an empty bus.`,
      'NO_WAITING_DEMAND'
    );
  }

  const assignedCount = waitingRequests.length;

  const trip = unwrap(
    await supabase
      .from('trips')
      .insert({
        bus_id: bus.id,
        driver_id: driver.id,
        stop_id: stop.id,
        status: 'approved',
        assigned_count: assignedCount,
        onboard_count: 0,
        dispatch_reason: reason,
        is_override: Boolean(isOverride),
        approved_by: adminId
      })
      .select('*, buses(bus_number, capacity), stops(stop_name), profiles!trips_driver_id_fkey(id, name)')
      .single(),
    'Failed to create approved trip'
  );

  unwrap(
    await supabase.from('buses').update({ status: 'assigned' }).eq('id', bus.id),
    'Failed to update bus status to assigned'
  );

  if (assignedCount > 0) {
    const requestIds = waitingRequests.map((r) => r.id);
    unwrap(
      await supabase
        .from('pickup_requests')
        .update({ status: 'assigned', trip_id: trip.id })
        .in('id', requestIds),
      'Failed to assign waiting requests to trip'
    );
  }

  await createStatusMessage({
    stopId: stop.id,
    tripId: trip.id,
    targetRole: 'all',
    level: 'success',
    message: `${bus.bus_number} (${driver.name}) dispatched to ${stop.stop_name} for ${assignedCount} student(s). ${isOverride ? '[Manual Override]' : ''}`.trim()
  });

  return trip;
}

module.exports = {
  getDispatchRecommendations,
  commitDispatch
};
