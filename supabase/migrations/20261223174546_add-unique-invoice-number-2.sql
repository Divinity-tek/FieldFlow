-- 1. Enforce database-level uniqueness (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'estimates_estimate_number_key'
  ) THEN
    ALTER TABLE public.estimates
      ADD CONSTRAINT estimates_estimate_number_key UNIQUE (estimate_number);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'receipts_receipt_number_key'
  ) THEN
    ALTER TABLE public.receipts
      ADD CONSTRAINT receipts_receipt_number_key UNIQUE (receipt_number);
  END IF;
END $$;

-- 2. Atomic RPC for Estimates (EST-YYYYMM-XXXX)
CREATE OR REPLACE FUNCTION public.generate_unique_estimate_number()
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
  v_prefix := 'EST-' || to_char(now(), 'YYYYMM') || '-';

  PERFORM pg_advisory_xact_lock(hashtext('generate_unique_estimate_number_' || v_prefix));

  SELECT COALESCE(
    MAX(
      CASE
        WHEN split_part(estimate_number, '-', 3) ~ '^[0-9]+$'
          THEN split_part(estimate_number, '-', 3)::integer
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_seq
  FROM public.estimates
  WHERE estimate_number LIKE v_prefix || '%';

  v_next_seq := v_max_seq + 1;

  RETURN v_prefix || lpad(v_next_seq::text, 4, '0');
END;
$$;

-- 3. Atomic RPC for Receipts (REC-YYYYMM-XXXX)
CREATE OR REPLACE FUNCTION public.generate_unique_receipt_number()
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
  v_prefix := 'REC-' || to_char(now(), 'YYYYMM') || '-';

  PERFORM pg_advisory_xact_lock(hashtext('generate_unique_receipt_number_' || v_prefix));

  SELECT COALESCE(
    MAX(
      CASE
        WHEN split_part(receipt_number, '-', 3) ~ '^[0-9]+$'
          THEN split_part(receipt_number, '-', 3)::integer
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_seq
  FROM public.receipts
  WHERE receipt_number LIKE v_prefix || '%';

  v_next_seq := v_max_seq + 1;

  RETURN v_prefix || lpad(v_next_seq::text, 4, '0');
END;
$$;

-- 4. Lock down execute permissions
REVOKE ALL ON FUNCTION public.generate_unique_estimate_number() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.generate_unique_receipt_number() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.generate_unique_estimate_number() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.generate_unique_receipt_number() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';