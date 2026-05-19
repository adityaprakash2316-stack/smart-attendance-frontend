ALTER TABLE public.students ADD COLUMN device_fingerprint text DEFAULT NULL;
ALTER TABLE public.students ADD COLUMN device_bound_at timestamp with time zone DEFAULT NULL;