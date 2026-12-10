ALTER TABLE public.invoices
ADD COLUMN IF NOT EXISTS ship_to text;

ALTER TABLE public.invoice_line_items
ADD COLUMN IF NOT EXISTS service_date date;

NOTIFY pgrst, 'reload schema';