
-- Add bluetooth and network verification columns to attendance_records
ALTER TABLE public.attendance_records 
  ADD COLUMN bluetooth_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN bluetooth_rssi INTEGER,
  ADD COLUMN bluetooth_device_id TEXT,
  ADD COLUMN network_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN network_type TEXT,
  ADD COLUMN client_ip TEXT,
  ADD COLUMN network_ssid TEXT;

-- Add bluetooth_id to sessions for teacher beacon
ALTER TABLE public.sessions
  ADD COLUMN bluetooth_id TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  ADD COLUMN approved_network TEXT NOT NULL DEFAULT 'College_WiFi',
  ADD COLUMN approved_ip_prefix TEXT NOT NULL DEFAULT '10.0.';

-- Network verification logs table
CREATE TABLE public.network_verification_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  attendance_id UUID REFERENCES public.attendance_records(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  session_id UUID REFERENCES public.sessions(id) ON DELETE CASCADE NOT NULL,
  client_ip TEXT,
  network_type TEXT,
  network_ssid TEXT,
  ip_approved BOOLEAN NOT NULL DEFAULT false,
  network_approved BOOLEAN NOT NULL DEFAULT false,
  verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.network_verification_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to network_verification_logs" ON public.network_verification_logs FOR ALL USING (true) WITH CHECK (true);
