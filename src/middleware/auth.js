const { env } = require('../config/env');
const { getSupabaseAdmin } = require('../config/supabase');
const HttpError = require('../utils/httpError');

/**
 * Authenticates requests via:
 * 1. Supabase Bearer JWT (`Authorization: Bearer <token>`)
 * 2. Controlled demo access (`x-demo-user-id` or `x-demo-role` when ALLOW_DEMO_AUTH=true)
 */
async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    const supabaseAdmin = getSupabaseAdmin();

    if (bearerToken) {
      const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(bearerToken);
      if (authError || !authData?.user) {
        throw new HttpError(401, 'Invalid or expired authentication token', 'UNAUTHORIZED');
      }

      const { data: profile, error: profileError } = await supabaseAdmin
        .from('profiles')
        .select('id, name, role, is_available, default_pickup_stop')
        .eq('id', authData.user.id)
        .single();

      if (profileError || !profile) {
        throw new HttpError(403, 'User profile not found', 'PROFILE_NOT_FOUND');
      }

      req.user = {
        ...profile,
        email: authData.user.email,
        accessToken: bearerToken,
        isDemo: false
      };
      return next();
    }

    // Controlled demo-role access for 2-day prototype when full auth is bypassed
    if (env.allowDemoAuth) {
      const demoUserId = req.headers['x-demo-user-id'];
      const demoRole = req.headers['x-demo-role'];

      if (demoUserId) {
        const { data: profile, error } = await supabaseAdmin
          .from('profiles')
          .select('id, name, role, is_available, default_pickup_stop')
          .eq('id', demoUserId)
          .single();

        if (error || !profile) {
          throw new HttpError(401, 'Demo user profile not found', 'DEMO_USER_NOT_FOUND');
        }

        req.user = { ...profile, isDemo: true };
        return next();
      }

      if (demoRole && ['student', 'driver', 'admin'].includes(demoRole)) {
        const { data: profiles, error } = await supabaseAdmin
          .from('profiles')
          .select('id, name, role, is_available, default_pickup_stop')
          .eq('role', demoRole)
          .limit(1);

        if (error || !profiles || profiles.length === 0) {
          throw new HttpError(
            401,
            `No demo profile found for role "${demoRole}". Run npm run seed:users first.`,
            'DEMO_ROLE_NOT_FOUND'
          );
        }

        req.user = { ...profiles[0], isDemo: true };
        return next();
      }
    }

    throw new HttpError(401, 'Authentication required', 'UNAUTHORIZED');
  } catch (err) {
    next(err);
  }
}

/**
 * Restricts route access to one of the specified roles.
 */
function requireRole(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new HttpError(401, 'Authentication required', 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new HttpError(
          403,
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole
};
