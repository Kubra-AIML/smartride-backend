-- SmartRide Database Functions & Triggers
-- Run 03_functions.sql after 02_rls_realtime.sql.

-- 1. Automatic updated_at timestamp trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_buses_updated_at ON public.buses;
CREATE TRIGGER trg_buses_updated_at
  BEFORE UPDATE ON public.buses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_pickup_requests_updated_at ON public.pickup_requests;
CREATE TRIGGER trg_pickup_requests_updated_at
  BEFORE UPDATE ON public.pickup_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_trips_updated_at ON public.trips;
CREATE TRIGGER trg_trips_updated_at
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Auto-create profile when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_name TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data ->> 'role', 'student');
  IF v_role NOT IN ('student', 'driver', 'admin') THEN
    v_role := 'student';
  END IF;

  v_name := COALESCE(NEW.raw_user_meta_data ->> 'name', split_part(NEW.email, '@', 1));

  INSERT INTO public.profiles (id, name, role)
  VALUES (NEW.id, v_name, v_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Active waiting counts per stop (excludes cancelled/completed/assigned requests)
CREATE OR REPLACE FUNCTION public.get_active_waiting_counts()
RETURNS TABLE (
  stop_id UUID,
  stop_name TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  waiting_count BIGINT,
  oldest_waiting_at TIMESTAMPTZ
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id AS stop_id,
    s.stop_name,
    s.latitude,
    s.longitude,
    COUNT(pr.id) FILTER (WHERE pr.status = 'waiting') AS waiting_count,
    MIN(pr.created_at) FILTER (WHERE pr.status = 'waiting') AS oldest_waiting_at
  FROM public.stops s
  LEFT JOIN public.pickup_requests pr ON pr.stop_id = s.id
  GROUP BY s.id, s.stop_name, s.latitude, s.longitude
  ORDER BY s.stop_name ASC;
$$;
