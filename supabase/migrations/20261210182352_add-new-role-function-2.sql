-- 1. Enable Row-Level Security on both tables (idempotent)
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_tickets ENABLE ROW LEVEL SECURITY;

-- 2. Policies for `public.jobs`
DROP POLICY IF EXISTS "Employees can view jobs" ON public.jobs;
CREATE POLICY "Employees can view jobs"
  ON public.jobs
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

DROP POLICY IF EXISTS "Employees can update jobs" ON public.jobs;
CREATE POLICY "Employees can update jobs"
  ON public.jobs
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

-- 3. Policies for `public.dispatch_tickets`
DROP POLICY IF EXISTS "Employees can view dispatch tickets" ON public.dispatch_tickets;
CREATE POLICY "Employees can view dispatch tickets"
  ON public.dispatch_tickets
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

DROP POLICY IF EXISTS "Employees can update dispatch tickets" ON public.dispatch_tickets;
CREATE POLICY "Employees can update dispatch tickets"
  ON public.dispatch_tickets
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