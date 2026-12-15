-- Enable RLS (idempotent)
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- 1. public.jobs
DROP POLICY IF EXISTS "AM and Service Desk can manage jobs" ON public.jobs;
CREATE POLICY "AM and Service Desk can manage jobs"
  ON public.jobs
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 2. public.dispatch_tickets
DROP POLICY IF EXISTS "AM and Service Desk can manage dispatch tickets" ON public.dispatch_tickets;
CREATE POLICY "AM and Service Desk can manage dispatch tickets"
  ON public.dispatch_tickets
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 3. public.projects
DROP POLICY IF EXISTS "AM and Service Desk can manage projects" ON public.projects;
CREATE POLICY "AM and Service Desk can manage projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 4. public.engineers (includes Engineer Approvals updates for Account Manager)
DROP POLICY IF EXISTS "AM and Service Desk can manage engineers" ON public.engineers;
CREATE POLICY "AM and Service Desk can manage engineers"
  ON public.engineers
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 5. public.clients (lookup access for Jobs, Projects & Quotes dropdowns)
DROP POLICY IF EXISTS "AM and Service Desk can view clients" ON public.clients;
CREATE POLICY "AM and Service Desk can view clients"
  ON public.clients
  FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );