const dotenv = require('dotenv');

dotenv.config();

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toFloat(value, fallback) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toInt(process.env.PORT, 4000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  allowDemoAuth: process.env.ALLOW_DEMO_AUTH !== 'false',
  dispatchBatchingMinutes: toInt(process.env.DISPATCH_BATCHING_MINUTES, 5),
  dispatchNormalThreshold: toInt(process.env.DISPATCH_NORMAL_THRESHOLD, 10),
  dispatchPeakThreshold: toInt(process.env.DISPATCH_PEAK_THRESHOLD, 5),
  dispatchMaxWaitMinutes: toInt(process.env.DISPATCH_MAX_WAIT_MINUTES, 10),
  estimatedBusSpeedKmh: toFloat(process.env.ESTIMATED_BUS_SPEED_KMH, 25),
  staleGpsThresholdSeconds: toInt(process.env.STALE_GPS_THRESHOLD_SECONDS, 60)
};

function validateSupabaseEnv() {
  const missing = [];
  if (!env.supabaseUrl) missing.push('SUPABASE_URL');
  if (!env.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
  if (!env.supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing required Supabase environment variables: ${missing.join(', ')}. ` +
      'Copy .env.example to .env and fill in your Supabase credentials.'
    );
  }
}

module.exports = {
  env,
  validateSupabaseEnv
};
