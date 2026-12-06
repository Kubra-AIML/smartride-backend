const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const HttpError = require('../utils/httpError');

/**
 * Resolves a stop by ID or stop_name ('Bus Stand' / 'Court Stop').
 */
async function resolveStop({ stopId, stopName }) {
  const supabase = getSupabaseAdmin();

  if (stopId) {
    const { data, error } = await supabase
      .from('stops')
      .select('id, stop_name, latitude, longitude')
      .eq('id', stopId)
      .single();
    if (error || !data) {
      throw new HttpError(404, 'Selected pickup stop not found', 'STOP_NOT_FOUND');
    }
    return data;
  }

  if (stopName) {
    const { data, error } = await supabase
      .from('stops')
      .select('id, stop_name, latitude, longitude')
      .ilike('stop_name', stopName.trim())
      .single();
    if (error || !data) {
      throw new HttpError(404, `Pickup stop "${stopName}" not found`, 'STOP_NOT_FOUND');
    }
    return data;
  }

  throw new HttpError(400, 'Either stopId or stopName is required', 'VALIDATION_ERROR');
}

/**
 * Student check-in: creates a waiting pickup request while preventing duplicate active requests.
 * Stores `today_pickup_stop` on the daily check-in record, falling back to `default_pickup_stop`
 * on the student's profile if no stop is explicitly provided.
 */
async function createPickupRequest({ studentId, stopId, stopName, todayPickupStop }) {
  const supabase = getSupabaseAdmin();

  let requestedStopName = todayPickupStop || stopName;
  if (!stopId && !requestedStopName) {
    const profile = unwrap(
      await supabase
        .from('profiles')
        .select('default_pickup_stop')
        .eq('id', studentId)
        .single(),
      'Failed to load student profile'
    );
    requestedStopName = profile?.default_pickup_stop || null;
  }

  const stop = await resolveStop({ stopId, stopName: requestedStopName });

  // Prevent unintended duplicate active requests for the same student
  const existingActive = unwrap(
    await supabase
      .from('pickup_requests')
      .select('id, stop_id, today_pickup_stop, status, created_at')
      .eq('student_id', studentId)
      .in('status', ['waiting', 'assigned', 'boarded'])
      .limit(1),
    'Failed to check existing active requests'
  );

  if (existingActive.length > 0) {
    throw new HttpError(
      409,
      'You already have an active pickup request. Cancel it before checking in again.',
      'DUPLICATE_ACTIVE_REQUEST',
      { existingRequest: existingActive[0] }
    );
  }

  const created = unwrap(
    await supabase
      .from('pickup_requests')
      .insert({
        student_id: studentId,
        stop_id: stop.id,
        today_pickup_stop: stop.stop_name,
        status: 'waiting'
      })
      .select('*, stops(id, stop_name, latitude, longitude)')
      .single(),
    'Failed to create pickup request'
  );

  return created;
}

/**
 * Updates the student's saved `default_pickup_stop` in their profile.
 */
async function updateStudentDefaultStop({ studentId, defaultPickupStop }) {
  const stop = await resolveStop({ stopName: defaultPickupStop });
  const supabase = getSupabaseAdmin();

  return unwrap(
    await supabase
      .from('profiles')
      .update({ default_pickup_stop: stop.stop_name })
      .eq('id', studentId)
      .select('id, name, role, default_pickup_stop')
      .single(),
    'Failed to update default_pickup_stop'
  );
}

/**
 * Cancels a student's waiting or assigned pickup request.
 */
async function cancelPickupRequest({ requestId, studentId, isAdmin = false }) {
  const supabase = getSupabaseAdmin();

  const existing = unwrap(
    await supabase
      .from('pickup_requests')
      .select('id, student_id, stop_id, trip_id, status')
      .eq('id', requestId)
      .single(),
    'Pickup request not found'
  );

  if (!isAdmin && existing.student_id !== studentId) {
    throw new HttpError(403, 'You can only cancel your own pickup request', 'FORBIDDEN');
  }

  if (!['waiting', 'assigned'].includes(existing.status)) {
    throw new HttpError(
      400,
      `Cannot cancel request with status "${existing.status}"`,
      'INVALID_STATUS_TRANSITION'
    );
  }

  const updated = unwrap(
    await supabase
      .from('pickup_requests')
      .update({
        status: 'cancelled',
        trip_id: null
      })
      .eq('id', requestId)
      .select('*, stops(id, stop_name, latitude, longitude)')
      .single(),
    'Failed to cancel pickup request'
  );

  return updated;
}

/**
 * Returns pickup requests for a specific student.
 */
async function getStudentRequests(studentId) {
  const supabase = getSupabaseAdmin();
  return unwrap(
    await supabase
      .from('pickup_requests')
      .select('*, stops(id, stop_name, latitude, longitude), trips(id, status, bus_id)')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false })
      .limit(20),
    'Failed to fetch student pickup requests'
  );
}

module.exports = {
  resolveStop,
  createPickupRequest,
  updateStudentDefaultStop,
  cancelPickupRequest,
  getStudentRequests
};
