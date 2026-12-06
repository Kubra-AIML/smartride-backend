-- SmartRide Database Schema (Supabase / PostgreSQL)
-- Run 01_schema.sql first in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. profiles: Users and roles (student / driver / admin)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'driver', 'admin')),
  default_pickup_stop TEXT CHECK (default_pickup_stop IN ('Bus Stand', 'Court Stop')),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_driver_available
  ON public.profiles(role, is_available)
  WHERE role = 'driver';

-- 2. buses: Six-bus fleet with legal passenger capacity and availability status
CREATE TABLE IF NOT EXISTS public.buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'assigned', 'on_trip', 'maintenance', 'unavailable')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_buses_status ON public.buses(status);

-- 3. stops: Configured pickup points (Bus Stand and Court Stop)
CREATE TABLE IF NOT EXISTS public.stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stop_name TEXT NOT NULL UNIQUE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. trips: Trip lifecycle (recommended / approved / active / completed / cancelled)
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES public.buses(id) ON DELETE RESTRICT,
  driver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  stop_id UUID REFERENCES public.stops(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('recommended', 'approved', 'active', 'completed', 'cancelled')),
  assigned_count INTEGER NOT NULL DEFAULT 0 CHECK (assigned_count >= 0),
  onboard_count INTEGER NOT NULL DEFAULT 0 CHECK (onboard_count >= 0),
  dispatch_reason TEXT,
  is_override BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_status ON public.trips(status);
CREATE INDEX IF NOT EXISTS idx_trips_bus_status ON public.trips(bus_id, status);
CREATE INDEX IF NOT EXISTS idx_trips_driver_status ON public.trips(driver_id, status);

-- 5. pickup_requests: Student check-ins per stop
CREATE TABLE IF NOT EXISTS public.pickup_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stop_id UUID NOT NULL REFERENCES public.stops(id) ON DELETE RESTRICT,
  today_pickup_stop TEXT NOT NULL CHECK (today_pickup_stop IN ('Bus Stand', 'Court Stop')),
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'assigned', 'boarded', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pickup_requests_stop_status
  ON public.pickup_requests(stop_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_trip_id
  ON public.pickup_requests(trip_id);
CREATE INDEX IF NOT EXISTS idx_pickup_requests_student_id
  ON public.pickup_requests(student_id);

-- Prevent unintended duplicate active requests for the same student
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_pickup_per_student
  ON public.pickup_requests(student_id)
  WHERE status IN ('waiting', 'assigned', 'boarded');

-- 6. bus_locations: Latest GPS point per bus
CREATE TABLE IF NOT EXISTS public.bus_locations (
  bus_id UUID PRIMARY KEY REFERENCES public.buses(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bus_locations_updated_at
  ON public.bus_locations(updated_at DESC);

-- 7. status_messages: Simple in-app dispatch & arrival notifications
CREATE TABLE IF NOT EXISTS public.status_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stop_id UUID REFERENCES public.stops(id) ON DELETE SET NULL,
  trip_id UUID REFERENCES public.trips(id) ON DELETE SET NULL,
  target_role TEXT NOT NULL DEFAULT 'all'
    CHECK (target_role IN ('all', 'student', 'driver', 'admin')),
  message TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info'
    CHECK (level IN ('info', 'warning', 'success')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_messages_created_at
  ON public.status_messages(created_at DESC);
