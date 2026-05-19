
-- Mesh peer verifications table
CREATE TABLE public.mesh_peer_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  verifier_student_id text NOT NULL,
  verified_student_id text NOT NULL,
  verifier_name text NOT NULL,
  signal_strength integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(session_id, verifier_student_id, verified_student_id)
);

ALTER TABLE public.mesh_peer_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all access to mesh_peer_verifications"
  ON public.mesh_peer_verifications FOR ALL
  TO public USING (true) WITH CHECK (true);

-- Add mesh columns to attendance_records
ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS mesh_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mesh_peer_count integer DEFAULT 0;

-- Enable realtime for mesh table
ALTER PUBLICATION supabase_realtime ADD TABLE public.mesh_peer_verifications;
