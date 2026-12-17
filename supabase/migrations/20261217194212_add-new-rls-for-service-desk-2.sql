-- Ensure RLS is enabled on engineers
ALTER TABLE public.engineers ENABLE ROW LEVEL SECURITY;

-- Grant table-level privileges to authenticated users (idempotent safety check)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.engineers TO authenticated;

-- Allow Service Desk to view, create, update, and manage engineers
-- (Uses SECURITY DEFINER helper public.has_role / public.has_any_role to avoid recursion)
DROP POLICY IF EXISTS "Service Desk can manage engineers" ON public.engineers;
DROP POLICY IF EXISTS "Service Desk can view engineers" ON public.engineers;
DROP POLICY IF EXISTS "Service Desk can update engineers" ON public.engineers;

CREATE POLICY "Service Desk can view engineers"
  ON public.engineers
  FOR SELECT
  TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'service_desk'::public.app_role)
  );

CREATE POLICY "Service Desk can insert engineers"
  ON public.engineers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role((SELECT auth.uid()), 'service_desk'::public.app_role)
  );

CREATE POLICY "Service Desk can update engineers"
  ON public.engineers
  FOR UPDATE
  TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'service_desk'::public.app_role)
  )
  WITH CHECK (
    public.has_role((SELECT auth.uid()), 'service_desk'::public.app_role)
  );

-- Optional: If Engineer names/emails come from public.profiles and appear blank for Service Desk
DROP POLICY IF EXISTS "Service Desk can view profiles" ON public.profiles;
CREATE POLICY "Service Desk can view profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'service_desk'::public.app_role)
  );

NOTIFY pgrst, 'reload schema';