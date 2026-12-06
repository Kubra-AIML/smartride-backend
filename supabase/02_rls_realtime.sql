-- SmartRide Row Level Security (RLS) & Realtime Configuration
-- Run 02_rls_realtime.sql after 01_schema.sql.

-- Helper function to read current user's role safely
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_messages ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.current_user_role() IN ('admin', 'driver')
  );

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.current_user_role() = 'admin')
  WITH CHECK (id = auth.uid() OR public.current_user_role() = 'admin');

-- STOPS policies (readable by all authenticated users)
DROP POLICY IF EXISTS "stops_select_all" ON public.stops;
CREATE POLICY "stops_select_all" ON public.stops
  FOR SELECT TO authenticated
  USING (TRUE);

-- BUSES policies (readable by all authenticated; writable by admin)
DROP POLICY IF EXISTS "buses_select_all" ON public.buses;
CREATE POLICY "buses_select_all" ON public.buses
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "buses_admin_write" ON public.buses;
CREATE POLICY "buses_admin_write" ON public.buses
  FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

-- PICKUP_REQUESTS policies
-- Students can view/create/cancel their own requests; drivers & admins can view all
DROP POLICY IF EXISTS "pickup_requests_select_by_role" ON public.pickup_requests;
CREATE POLICY "pickup_requests_select_by_role" ON public.pickup_requests
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR public.current_user_role() IN ('driver', 'admin')
  );

DROP POLICY IF EXISTS "pickup_requests_student_insert" ON public.pickup_requests;
CREATE POLICY "pickup_requests_student_insert" ON public.pickup_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND public.current_user_role() = 'student'
  );

DROP POLICY IF EXISTS "pickup_requests_student_cancel_or_admin" ON public.pickup_requests;
CREATE POLICY "pickup_requests_student_cancel_or_admin" ON public.pickup_requests
  FOR UPDATE TO authenticated
  USING (
    (student_id = auth.uid() AND public.current_user_role() = 'student')
    OR public.current_user_role() IN ('driver', 'admin')
  )
  WITH CHECK (
    (student_id = auth.uid() AND status = 'cancelled')
    OR public.current_user_role() IN ('driver', 'admin')
  );

-- BUS_LOCATIONS policies
-- Readable by all authenticated users; writable only by driver during an active trip (or admin)
DROP POLICY IF EXISTS "bus_locations_select_all" ON public.bus_locations;
CREATE POLICY "bus_locations_select_all" ON public.bus_locations
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "bus_locations_driver_active_trip_write" ON public.bus_locations;
CREATE POLICY "bus_locations_driver_active_trip_write" ON public.bus_locations
  FOR ALL TO authenticated
  USING (
    public.current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.bus_id = bus_locations.bus_id
        AND t.driver_id = auth.uid()
        AND t.status = 'active'
    )
  )
  WITH CHECK (
    public.current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.bus_id = bus_locations.bus_id
        AND t.driver_id = auth.uid()
        AND t.status = 'active'
    )
  );

-- TRIPS policies
DROP POLICY IF EXISTS "trips_select_all" ON public.trips;
CREATE POLICY "trips_select_all" ON public.trips
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "trips_admin_insert" ON public.trips;
CREATE POLICY "trips_admin_insert" ON public.trips
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "trips_driver_or_admin_update" ON public.trips;
CREATE POLICY "trips_driver_or_admin_update" ON public.trips
  FOR UPDATE TO authenticated
  USING (
    public.current_user_role() = 'admin'
    OR (driver_id = auth.uid() AND public.current_user_role() = 'driver')
  )
  WITH CHECK (
    public.current_user_role() = 'admin'
    OR (driver_id = auth.uid() AND public.current_user_role() = 'driver')
  );

-- STATUS_MESSAGES policies
DROP POLICY IF EXISTS "status_messages_select_all" ON public.status_messages;
CREATE POLICY "status_messages_select_all" ON public.status_messages
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "status_messages_admin_or_driver_insert" ON public.status_messages;
CREATE POLICY "status_messages_admin_or_driver_insert" ON public.status_messages
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('admin', 'driver'));

-- Enable Supabase Realtime for live demand, bus locations, trips, buses, and status messages
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.pickup_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.bus_locations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.trips;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.buses;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.status_messages;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
