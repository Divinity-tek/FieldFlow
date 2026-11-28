ALTER TABLE public.engineer_payouts
ADD COLUMN IF NOT EXISTS description text;

NOTIFY pgrst, 'reload schema';