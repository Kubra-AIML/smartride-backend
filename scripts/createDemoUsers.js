/**
 * Creates demo Supabase Auth users and profiles for Student, Driver, and Admin roles.
 * Usage: npm run seed:users
 */
const { getSupabaseAdmin } = require('../src/config/supabase');

const DEMO_USERS = [
  {
    email: 'student1@smartride.demo',
    password: 'SmartRide123!',
    name: 'Demo Student 1',
    role: 'student'
  },
  {
    email: 'student2@smartride.demo',
    password: 'SmartRide123!',
    name: 'Demo Student 2',
    role: 'student'
  },
  {
    email: 'driver1@smartride.demo',
    password: 'SmartRide123!',
    name: 'Demo Driver 1',
    role: 'driver'
  },
  {
    email: 'driver2@smartride.demo',
    password: 'SmartRide123!',
    name: 'Demo Driver 2',
    role: 'driver'
  },
  {
    email: 'admin@smartride.demo',
    password: 'SmartRide123!',
    name: 'Demo Admin',
    role: 'admin'
  }
];

async function seedDemoUsers() {
  const supabase = getSupabaseAdmin();
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) {
    throw new Error(`Failed to list existing users: ${listError.message}`);
  }

  const existingByEmail = new Map(
    (listData?.users || []).map((u) => [u.email?.toLowerCase(), u])
  );

  for (const user of DEMO_USERS) {
    let authUser = existingByEmail.get(user.email.toLowerCase());

    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: user.email,
        password: user.password,
        email_confirm: true,
        user_metadata: {
          name: user.name,
          role: user.role
        }
      });

      if (error) {
        console.error(`Failed to create ${user.email}:`, error.message);
        continue;
      }
      authUser = data.user;
      console.log(`Created auth user: ${user.email} (${user.role})`);
    } else {
      console.log(`Auth user already exists: ${user.email}`);
    }

    const { error: profileError } = await supabase.from('profiles').upsert(
      {
        id: authUser.id,
        name: user.name,
        role: user.role,
        is_available: true
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      console.error(`Failed to upsert profile for ${user.email}:`, profileError.message);
    } else {
      console.log(`Synced profile: ${user.name} [${user.role}] -> ${authUser.id}`);
    }
  }
}

seedDemoUsers()
  .then(() => {
    console.log('Demo user seeding complete.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Demo user seeding failed:', err.message);
    process.exit(1);
  });
