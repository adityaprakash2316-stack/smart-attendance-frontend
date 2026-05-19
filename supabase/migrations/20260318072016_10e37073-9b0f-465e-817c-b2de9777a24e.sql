
-- Teachers table
CREATE TABLE public.teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_code text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  department text NOT NULL DEFAULT '',
  phone text DEFAULT '',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to teachers" ON public.teachers FOR ALL TO public USING (true) WITH CHECK (true);

-- Students table
CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_code text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  department text NOT NULL DEFAULT '',
  semester integer DEFAULT 1,
  phone text DEFAULT '',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all access to students" ON public.students FOR ALL TO public USING (true) WITH CHECK (true);
