BEGIN;

-- 1. Safety check: ensure the columns exist on the base table
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS svr_notes text,
  ADD COLUMN IF NOT EXISTS svr_created_at timestamptz;

-- 2. Recreate the view including svr_created_at and svr_notes
DROP VIEW IF EXISTS public.jobs_engineer_safe;

CREATE VIEW public.jobs_engineer_safe AS
SELECT
  id,
  client_id,
  engineer_id,
  assigned_by,
  region_id,
  title,
  description,
  service_type,
  location,
  latitude,
  longitude,
  status,
  priority,
  scheduled_at,
  started_at,
  completed_at,
  notes,
  required_skills,
  geofence_radius,
  is_delayed,
  delayed_at,
  delayed_reason,
  auto_reassign_enabled,
  reassign_count,
  reassign_grace_minutes,
  last_reassigned_at,
  engineer_net,
  food_allowance,
  transport_allowance,
  convenience_allowance,
  payout_status,
  payout_approved_at,
  payout_paid_amount,
  payout_paid_at,
  svr_created_at,
  svr_notes,
  created_at,
  updated_at
FROM public.jobs;

GRANT SELECT ON public.jobs_engineer_safe TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';