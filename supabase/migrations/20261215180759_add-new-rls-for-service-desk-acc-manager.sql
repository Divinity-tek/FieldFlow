-- 1. Enable Row-Level Security on all four tables (idempotent)
ALTER TABLE public.engineer_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_reassignments ENABLE ROW LEVEL SECURITY;

-- 2. public.engineer_bank_details
-- Account Managers view and verify engineer bank details inside WalletPayments.tsx
DROP POLICY IF EXISTS "Account Managers can view engineer bank details" ON public.engineer_bank_details;
CREATE POLICY "Account Managers can view engineer bank details"
  ON public.engineer_bank_details
  FOR SELECT
  TO authenticated
  USING (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager']::public.app_role[]
    )
  );

DROP POLICY IF EXISTS "Account Managers can update engineer bank details" ON public.engineer_bank_details;
CREATE POLICY "Account Managers can update engineer bank details"
  ON public.engineer_bank_details
  FOR UPDATE
  TO authenticated
  USING (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager']::public.app_role[]
    )
  );

-- 3. public.marketplace_listings (Job Marketplace)
-- Both Account Manager and Service Desk can post, edit, and manage marketplace listings
DROP POLICY IF EXISTS "AM and Service Desk can manage marketplace jobs" ON public.marketplace_listings;
CREATE POLICY "AM and Service Desk can manage marketplace jobs"
  ON public.marketplace_listings
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 4. public.marketplace_applications (Job Marketplace applications & counter-offers)
DROP POLICY IF EXISTS "AM and Service Desk can manage job applications" ON public.marketplace_applications;
CREATE POLICY "AM and Service Desk can manage job applications"
  ON public.marketplace_applications
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

-- 5. public.job_reassignments (Dispatch Inbox)
DROP POLICY IF EXISTS "AM and Service Desk can manage reassignment requests" ON public.job_reassignments;
CREATE POLICY "AM and Service Desk can manage reassignment requests"
  ON public.job_reassignments
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      (SELECT auth.uid()),
      ARRAY['account_manager', 'service_desk']::public.app_role[]
    )
  );

NOTIFY pgrst, 'reload schema';