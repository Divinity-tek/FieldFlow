ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS svr_notes text,
  ADD COLUMN IF NOT EXISTS svr_created_at timestamptz;