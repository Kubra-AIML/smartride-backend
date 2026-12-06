const HttpError = require('./httpError');

/**
 * Unwraps a Supabase query response and throws a structured HttpError on failure.
 */
function unwrap(result, context = 'Database operation failed') {
  if (result.error) {
    const code = result.error.code || 'DB_ERROR';
    const status = code === '23505' ? 409 : code === 'PGRST116' ? 404 : 500;
    throw new HttpError(status, `${context}: ${result.error.message}`, code, result.error.details);
  }
  return result.data;
}

module.exports = {
  unwrap
};
