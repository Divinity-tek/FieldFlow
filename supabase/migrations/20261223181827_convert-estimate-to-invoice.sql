CREATE OR REPLACE FUNCTION public.convert_estimate_to_invoice(
  _estimate_id uuid,
  _due_date date DEFAULT NULL,
  _keep_linked boolean DEFAULT true
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_est public.estimates%ROWTYPE;
  v_invoice_number text;
  v_invoice_id uuid;
  v_due_date date;
BEGIN
  -- 1. Load source estimate
  SELECT *
  INTO v_est
  FROM public.estimates
  WHERE id = _estimate_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Estimate % not found', _estimate_id;
  END IF;

  -- 2. Generate atomic unique invoice number (advisory-locked inside helper)
  v_invoice_number := public.generate_unique_invoice_number();

  -- 3. Default due date to 30 days from today when not provided
  v_due_date := COALESCE(_due_date, (CURRENT_DATE + 30));

  -- 4. Insert the new draft invoice copying totals, tax, branding, and dispatch pricing
  INSERT INTO public.invoices (
    invoice_number,
    client_id,
    partner_id,
    estimate_id,
    estimate_link_active,
    title,
    status,
    currency,
    due_date,
    subtotal,
    discount_percent,
    discount_amount,
    tax_mode,
    tax1_label,
    tax_rate,
    tax_amount,
    tax2_label,
    tax2_rate,
    tax2_amount,
    total,
    amount_paid,
    notes,
    branding_logo_url,
    branding_primary_color,
    branding_accent_color,
    branding_company_name,
    branding_footer_text,
    dispatch_nbd_tm,
    dispatch_sbd_tm,
    dispatch_hourly,
    dispatch_half_day,
    dispatch_full_day,
    dispatch_sbd_hourly,
    dispatch_sbd_half_day,
    dispatch_sbd_full_day,
    dispatch_remarks
  )
  VALUES (
    v_invoice_number,
    v_est.client_id,
    v_est.partner_id,
    CASE WHEN _keep_linked THEN v_est.id ELSE NULL END,
    COALESCE(_keep_linked, false),
    v_est.title,
    'draft',
    COALESCE(v_est.currency, 'USD'),
    v_due_date,
    COALESCE(v_est.subtotal, 0),
    COALESCE(v_est.discount_percent, 0),
    COALESCE(v_est.discount_amount, 0),
    COALESCE(v_est.tax_mode, 'single'),
    COALESCE(v_est.tax1_label, 'Tax'),
    COALESCE(v_est.tax_rate, 0),
    COALESCE(v_est.tax_amount, 0),
    v_est.tax2_label,
    COALESCE(v_est.tax2_rate, 0),
    COALESCE(v_est.tax2_amount, 0),
    COALESCE(v_est.total, 0),
    0,
    v_est.notes,
    v_est.branding_logo_url,
    v_est.branding_primary_color,
    v_est.branding_accent_color,
    v_est.branding_company_name,
    v_est.branding_footer_text,
    v_est.dispatch_nbd_tm,
    v_est.dispatch_sbd_tm,
    v_est.dispatch_hourly,
    v_est.dispatch_half_day,
    v_est.dispatch_full_day,
    v_est.dispatch_sbd_hourly,
    v_est.dispatch_sbd_half_day,
    v_est.dispatch_sbd_full_day,
    v_est.dispatch_remarks
  )
  RETURNING id INTO v_invoice_id;

  -- 5. Copy line items in order
  INSERT INTO public.invoice_line_items (
    invoice_id,
    description,
    quantity,
    unit_price,
    total,
    tax1_rate,
    tax2_rate,
    sort_order
  )
  SELECT
    v_invoice_id,
    li.description,
    li.quantity,
    li.unit_price,
    li.total,
    COALESCE(li.tax1_rate, 0),
    COALESCE(li.tax2_rate, 0),
    COALESCE(li.sort_order, 0)
  FROM public.estimate_line_items li
  WHERE li.estimate_id = v_est.id
  ORDER BY li.sort_order;

  RETURN v_invoice_id;
END;
$$;

REVOKE ALL ON FUNCTION public.convert_estimate_to_invoice(uuid, date, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.convert_estimate_to_invoice(uuid, date, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';