-- SmartRide Seed Data: Two Stops and Six Demo Buses
-- Run 04_seed.sql after 03_functions.sql.
-- Demo users (students, drivers, admin) are created via `npm run seed:users`.

-- 1. Insert the two configured pickup stops (Bus Stand and Court Stop)
INSERT INTO public.stops (stop_name, latitude, longitude)
VALUES
  ('Bus Stand', 12.971600, 77.594600),
  ('Court Stop', 12.985200, 77.605400)
ON CONFLICT (stop_name) DO UPDATE
SET latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude;

-- 2. Insert six buses with varied legal capacities and available status
INSERT INTO public.buses (bus_number, capacity, status)
VALUES
  ('BUS-01', 20, 'available'),
  ('BUS-02', 25, 'available'),
  ('BUS-03', 30, 'available'),
  ('BUS-04', 35, 'available'),
  ('BUS-05', 40, 'available'),
  ('BUS-06', 45, 'available')
ON CONFLICT (bus_number) DO UPDATE
SET capacity = EXCLUDED.capacity,
    status = EXCLUDED.status;

-- 3. Initialize starting GPS coordinates near Bus Stand for demo/simulation readiness
INSERT INTO public.bus_locations (bus_id, latitude, longitude, is_simulated, updated_at)
SELECT id, 12.971600, 77.594600, TRUE, NOW()
FROM public.buses
ON CONFLICT (bus_id) DO NOTHING;
