import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";

// Update this path to match the exact route where EngineerBankDetails is mounted
const BANK_DETAILS_PATH = "/engineer/bank-details";

export function useRequireEngineerBankDetails() {
  const { user } = useAuth();
  const { isEngineer, isLoading: roleLoading } = useUserRole();
  const location = useLocation();
  const navigate = useNavigate();

  const { data: hasBankDetails, isLoading } = useQuery({
    queryKey: ["engineer-has-bank-details", user?.id],
    queryFn: async () => {
      if (!user) return true;

      const { data: eng, error: engErr } = await supabase
        .from("engineers")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (engErr || !eng) return true; // Not an engineer profile yet

      const { data: bank, error: bankErr } = await (supabase as any)
        .from("engineer_bank_details")
        .select("id")
        .eq("engineer_id", eng.id)
        .maybeSingle();

      if (bankErr) throw bankErr;
      return Boolean(bank);
    },
    enabled: !!user?.id && isEngineer && !roleLoading,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (roleLoading || isLoading || !isEngineer) return;

    if (hasBankDetails === false && location.pathname !== BANK_DETAILS_PATH) {
      navigate(BANK_DETAILS_PATH, {
        replace: true,
        state: { requireBankDetails: true },
      });
    }
  }, [roleLoading, isLoading, isEngineer, hasBankDetails, location.pathname, navigate]);

  return {
    isMissingBankDetails: isEngineer && hasBankDetails === false,
  };
}