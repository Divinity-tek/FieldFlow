ALTER TABLE public.engineer_payouts
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'GBP',
  ADD COLUMN IF NOT EXISTS partner_id uuid REFERENCES public.partners(id);

NOTIFY pgrst, 'reload schema';