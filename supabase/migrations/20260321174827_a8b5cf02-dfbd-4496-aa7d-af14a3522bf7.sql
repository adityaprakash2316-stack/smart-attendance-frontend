
-- Audit logs table for tracking all admin actions
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  admin_name text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  target_name text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Only admins can read audit logs
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = _user_id AND role = 'admin'
  )
$$;

CREATE POLICY "Admins can read audit logs"
ON public.audit_logs FOR SELECT TO authenticated
USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins can insert audit logs"
ON public.audit_logs FOR INSERT TO authenticated
WITH CHECK (public.is_admin(auth.uid()));

-- System configuration table
CREATE TABLE public.system_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  description text,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read config"
ON public.system_config FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Admins can update config"
ON public.system_config FOR UPDATE TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins can insert config"
ON public.system_config FOR INSERT TO authenticated
WITH CHECK (public.is_admin(auth.uid()));

-- Insert default system config values
INSERT INTO public.system_config (key, value, description) VALUES
  ('trust_score_threshold', '80', 'Minimum trust score for attendance verification'),
  ('geofence_radius', '50', 'Default geofence radius in meters'),
  ('heartbeat_interval', '30', 'Heartbeat check interval in seconds'),
  ('verification_strictness', 'medium', 'Verification strictness level: low, medium, high'),
  ('bluetooth_enabled', 'true', 'Enable Bluetooth verification layer'),
  ('network_enabled', 'true', 'Enable network verification layer'),
  ('mesh_enabled', 'true', 'Enable mesh peer verification layer'),
  ('gps_enabled', 'true', 'Enable GPS geofence verification layer');
