-- 1. Ensure Row-Level Security is enabled on all four tables (idempotent)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheets ENABLE ROW LEVEL SECURITY;

-- 2. SELECT policies for lookup & operational tables
DROP POLICY IF EXISTS "Employees can view clients" ON public.clients;
CREATE POLICY "Employees can view clients"
  ON public.clients
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Employees can view engineers" ON public.engineers;
CREATE POLICY "Employees can view engineers"
  ON public.engineers
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Employees can view projects" ON public.projects;
CREATE POLICY "Employees can view projects"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

-- 3. SELECT / INSERT / UPDATE policies for `public.timesheets`
DROP POLICY IF EXISTS "Employees can view timesheets" ON public.timesheets;
CREATE POLICY "Employees can view timesheets"
  ON public.timesheets
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Employees can insert timesheets" ON public.timesheets;
CREATE POLICY "Employees can insert timesheets"
  ON public.timesheets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

DROP POLICY IF EXISTS "Employees can update timesheets" ON public.timesheets;
CREATE POLICY "Employees can update timesheets"
  ON public.timesheets
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'employee'::public.app_role
    )
  );

NOTIFY pgrst, 'reload schema';