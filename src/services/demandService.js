const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');
const { minutesSince } = require('../utils/time');

/**
 * Returns active waiting demand separately for Bus Stand and Court Stop.
 * Cancelled, assigned, boarded, and completed requests are excluded from waiting counts.
 */
async function getWaitingDemandByStop(now = new Date()) {
  const supabase = getSupabaseAdmin();

  const stops = unwrap(
    await supabase
      .from('stops')
      .select('id, stop_name, latitude, longitude')
      .order('stop_name', { ascending: true }),
    'Failed to load stops'
  );

  const waitingRequests = unwrap(
    await supabase
      .from('pickup_requests')
      .select('id, student_id, stop_id, status, created_at')
      .eq('status', 'waiting')
      .order('created_at', { ascending: true }),
    'Failed to load waiting pickup requests'
  );

  return stops.map((stop) => {
    const requests = waitingRequests.filter((req) => req.stop_id === stop.id);
    const oldestRequest = requests[0] || null;
    const oldestWaitMinutes = oldestRequest
      ? Number(minutesSince(oldestRequest.created_at, now).toFixed(2))
      : 0;

    return {
      stopId: stop.id,
      stopName: stop.stop_name,
      latitude: stop.latitude,
      longitude: stop.longitude,
      waitingCount: requests.length,
      oldestWaitingAt: oldestRequest ? oldestRequest.created_at : null,
      oldestWaitMinutes,
      waitingRequestIds: requests.map((r) => r.id)
    };
  });
}

module.exports = {
  getWaitingDemandByStop
};
