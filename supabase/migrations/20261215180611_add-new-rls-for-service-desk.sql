-- Enable RLS (idempotent)
ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineer_payouts ENABLE ROW LEVEL SECURITY;

-- 6. public.estimates (Sales Quotes)
DROP POLICY IF EXISTS "Account Managers can manage estimates" ON public.estimates;
CREATE POLICY "Account Managers can manage estimates"
  ON public.estimates
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  );

-- 7. public.wallets
DROP POLICY IF EXISTS "Account Managers can manage wallets" ON public.wallets;
CREATE POLICY "Account Managers can manage wallets"
  ON public.wallets
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  );

-- 8. public.wallet_transactions
DROP POLICY IF EXISTS "Account Managers can manage wallet transactions" ON public.wallet_transactions;
CREATE POLICY "Account Managers can manage wallet transactions"
  ON public.wallet_transactions
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  );

-- 9. public.engineer_payouts (used in WalletPayments.tsx Payouts tab)
DROP POLICY IF EXISTS "Account Managers can manage engineer payouts" ON public.engineer_payouts;
CREATE POLICY "Account Managers can manage engineer payouts"
  ON public.engineer_payouts
  FOR ALL
  TO authenticated
  USING (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  )
  WITH CHECK (
    public.has_any_role(
      auth.uid(),
      ARRAY['account_manager']::public.app_role[]
    )
  );

NOTIFY pgrst, 'reload schema';