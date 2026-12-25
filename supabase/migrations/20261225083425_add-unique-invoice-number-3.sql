-- 1. Ensure the atomic generator exists
CREATE OR REPLACE FUNCTION public.generate_unique_invoice_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix text;
  v_max_seq integer;
  v_next_seq integer;
BEGIN
  v_prefix := 'INV-' || to_char(now(), 'YYYYMM') || '-';

  -- Prevent two simultaneous inserts from picking the same number
  PERFORM pg_advisory_xact_lock(hashtext('generate_unique_invoice_number_' || v_prefix));

  SELECT COALESCE(
    MAX(
      CASE
        WHEN split_part(invoice_number, '-', 3) ~ '^[0-9]+$'
          THEN split_part(invoice_number, '-', 3)::integer
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_seq
  FROM public.invoices
  WHERE invoice_number LIKE v_prefix || '%';

  v_next_seq := v_max_seq + 1;

  RETURN v_prefix || lpad(v_next_seq::text, 4, '0');
END;
$$;

-- 2. Trigger function: auto-assign if null, blank, or already taken
CREATE OR REPLACE FUNCTION public.ensure_unique_invoice_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.invoice_number IS NULL
     OR btrim(NEW.invoice_number) = ''
     OR EXISTS (
       SELECT 1
       FROM public.invoices
       WHERE invoice_number = NEW.invoice_number
     )
  THEN
    NEW.invoice_number := public.generate_unique_invoice_number();
  END IF;

  RETURN NEW;
END;
$$;

-- 3. Attach the trigger to public.invoices
DROP TRIGGER IF EXISTS trg_ensure_unique_invoice_number ON public.invoices;
CREATE TRIGGER trg_ensure_unique_invoice_number
  BEFORE INSERT ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_invoice_number();

NOTIFY pgrst, 'reload schema';