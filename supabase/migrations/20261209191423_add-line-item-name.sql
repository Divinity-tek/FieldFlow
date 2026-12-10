ALTER TABLE public.invoice_line_items
ADD COLUMN IF NOT EXISTS name text;

NOTIFY pgrst, 'reload schema';