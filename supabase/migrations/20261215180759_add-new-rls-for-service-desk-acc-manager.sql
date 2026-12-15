-- 1. Enable Row-Level Security on all four tables (idempotent)
ALTER TABLE public.engineer_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reassignment_requests ENABLE ROW LEVEL SECURITY;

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

-- 3. public.marketplace_jobs (Job Marketplace)
-- Both Account Manager and Service Desk can post, edit, and manage marketplace listings
DROP POLICY IF EXISTS "AM and Service Desk can manage marketplace jobs" ON public.marketplace_jobs;
CREATE POLICY "AM and Service Desk can manage marketplace jobs"
  ON public.marketplace_jobs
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

-- 4. public.job_applications (Job Marketplace applications & counter-offers)
DROP POLICY IF EXISTS "AM and Service Desk can manage job applications" ON public.job_applications;
CREATE POLICY "AM and Service Desk can manage job applications"
  ON public.job_applications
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

-- 5. public.reassignment_requests (Dispatch Inbox)
DROP POLICY IF EXISTS "AM and Service Desk can manage reassignment requests" ON public.reassignment_requests;
CREATE POLICY "AM and Service Desk can manage reassignment requests"
  ON public.reassignment_requests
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