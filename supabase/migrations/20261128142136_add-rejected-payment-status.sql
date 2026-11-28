ALTER TYPE public.payout_status ADD VALUE IF NOT EXISTS 'rejected';
NOTIFY pgrst, 'reload schema';