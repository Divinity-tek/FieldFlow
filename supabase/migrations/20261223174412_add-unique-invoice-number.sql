-- 1. Enforce uniqueness at the database level
-- (If you already have duplicates, clean them up first or check with the query below)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'invoices_invoice_number_key'
  ) THEN
    ALTER TABLE public.invoices
      ADD CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number);
  END IF;
END $$;

-- 2. Atomic RPC to generate the next unique INV-YYYYMM-XXXX number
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

  -- Prevent race conditions when two users create an invoice simultaneously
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

REVOKE ALL ON FUNCTION public.generate_unique_invoice_number() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_unique_invoice_number() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';