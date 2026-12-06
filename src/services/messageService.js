const { getSupabaseAdmin } = require('../config/supabase');
const { unwrap } = require('../utils/db');

async function createStatusMessage({ message, stopId = null, tripId = null, targetRole = 'all', level = 'info' }) {
  const supabase = getSupabaseAdmin();
  const data = unwrap(
    await supabase
      .from('status_messages')
      .insert({
        message,
        stop_id: stopId,
        trip_id: tripId,
        target_role: targetRole,
        level
      })
      .select('*')
      .single(),
    'Failed to create status message'
  );
  return data;
}

async function listRecentMessages({ limit = 20, role = null } = {}) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('status_messages')
    .select('*, stops(stop_name)')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (role && role !== 'admin') {
    query = query.in('target_role', ['all', role]);
  }

  return unwrap(await query, 'Failed to fetch status messages');
}

module.exports = {
  createStatusMessage,
  listRecentMessages
};
