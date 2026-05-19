
-- Heartbeats table for continuous presence tracking
CREATE TABLE public.heartbeats (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  student_id text NOT NULL,
  student_name text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  network_type text,
  network_ssid text,
  device_fingerprint text,
  gps_valid boolean DEFAULT false,
  network_valid boolean DEFAULT false,
  device_valid boolean DEFAULT false,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.heartbeats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to heartbeats" ON public.heartbeats FOR ALL TO public USING (true) WITH CHECK (true);

-- Enable realtime for heartbeats
ALTER PUBLICATION supabase_realtime ADD TABLE public.heartbeats;

-- Timetable entries table
CREATE TABLE public.timetable_entries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id text NOT NULL,
  subject text NOT NULL,
  class_name text NOT NULL,
  room text NOT NULL,
  day_of_week text NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  latitude double precision DEFAULT 0,
  longitude double precision DEFAULT 0,
  radius_meters integer DEFAULT 50,
  is_active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.timetable_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to timetable_entries" ON public.timetable_entries FOR ALL TO public USING (true) WITH CHECK (true);

-- Add heartbeat_status column to attendance_records for tracking live presence
ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS heartbeat_status text DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS last_heartbeat_at timestamptz,
  ADD COLUMN IF NOT EXISTS heartbeat_count integer DEFAULT 0;
