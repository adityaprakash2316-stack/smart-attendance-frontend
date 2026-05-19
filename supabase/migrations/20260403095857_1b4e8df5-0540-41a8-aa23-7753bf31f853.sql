
-- Add WiFi lock columns to sessions
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS wifi_bssid text DEFAULT '';
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS wifi_name text DEFAULT '';
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS wifi_locked boolean DEFAULT false;

-- Add trust_score and final_status to attendance_records
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS trust_score integer DEFAULT 0;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS final_status text DEFAULT 'pending';
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS wifi_bssid_match boolean DEFAULT false;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS gps_score integer DEFAULT 0;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS wifi_score integer DEFAULT 0;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS device_score integer DEFAULT 0;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS mesh_score integer DEFAULT 0;
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS heartbeat_score integer DEFAULT 0;

-- Add subject to attendance_records for analytics
ALTER TABLE public.attendance_records ADD COLUMN IF NOT EXISTS subject text DEFAULT '';
