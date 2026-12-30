ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.partners TO authenticated;

DROP POLICY IF EXISTS "Engineers can view active partners" ON public.partners;
CREATE POLICY "Engineers can view active partners"
  ON public.partners
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND public.has_role((SELECT auth.uid()), 'engineer'::public.app_role)
  );

NOTIFY pgrst, 'reload schema';