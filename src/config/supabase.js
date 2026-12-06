const { createClient } = require('@supabase/supabase-js');
const { env, validateSupabaseEnv } = require('./env');

let adminClient = null;
let anonClient = null;

function getSupabaseAdmin() {
  if (!adminClient) {
    validateSupabaseEnv();
    // Service role key is strictly server-side only; never expose to frontend
    adminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return adminClient;
}

function getSupabaseAnon() {
  if (!anonClient) {
    validateSupabaseEnv();
    anonClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return anonClient;
}

function createUserClient(accessToken) {
  validateSupabaseEnv();
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    global: {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
}

module.exports = {
  getSupabaseAdmin,
  getSupabaseAnon,
  createUserClient
};
