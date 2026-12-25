-- 1. Trigger function for public.estimates
CREATE OR REPLACE FUNCTION public.ensure_unique_estimate_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.estimate_number IS NULL
     OR btrim(NEW.estimate_number) = ''
     OR EXISTS (
       SELECT 1
       FROM public.estimates
       WHERE estimate_number = NEW.estimate_number
     )
  THEN
    NEW.estimate_number := public.generate_unique_estimate_number();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_unique_estimate_number ON public.estimates;
CREATE TRIGGER trg_ensure_unique_estimate_number
  BEFORE INSERT ON public.estimates
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_estimate_number();

-- 2. Trigger function for public.receipts
CREATE OR REPLACE FUNCTION public.ensure_unique_receipt_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.receipt_number IS NULL
     OR btrim(NEW.receipt_number) = ''
     OR EXISTS (
       SELECT 1
       FROM public.receipts
       WHERE receipt_number = NEW.receipt_number
     )
  THEN
    NEW.receipt_number := public.generate_unique_receipt_number();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_unique_receipt_number ON public.receipts;
CREATE TRIGGER trg_ensure_unique_receipt_number
  BEFORE INSERT ON public.receipts
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_unique_receipt_number();

NOTIFY pgrst, 'reload schema';