import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import AppLayout from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  Wallet, ArrowUpRight, ArrowDownLeft, DollarSign, Users, UserCheck,
  Search, Plus, CheckCircle, Clock, AlertCircle, TrendingUp, CreditCard,
  Building2, Eye, Landmark, ShieldCheck, FileDown, FileText, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { formatEngineerInvoiceNumber, generateEngineerInvoicePdfBlob } from "../lib/engineerInvoicePdf.ts";
import { generateSvrPdfBlob } from "@/lib/svrPdf";

const txTypeConfig: Record<string, { icon: any; color: string; label: string }> = {
  deposit: { icon: ArrowDownLeft, color: "text-emerald-500", label: "Deposit" },
  withdrawal: { icon: ArrowUpRight, color: "text-destructive", label: "Withdrawal" },
  payment: { icon: CreditCard, color: "text-blue-500", label: "Payment" },
  payout: { icon: ArrowUpRight, color: "text-violet-500", label: "Payout" },
  refund: { icon: ArrowDownLeft, color: "text-amber-500", label: "Refund" },
  adjustment: { icon: DollarSign, color: "text-muted-foreground", label: "Adjustment" },
};

const payoutStatusConfig: Record<string, { color: string; label: string }> = {
  estimated: { color: "bg-slate-500/10 text-slate-600 border-slate-200", label: "Estimated" },
  pending: { color: "bg-amber-500/10 text-amber-600 border-amber-200", label: "Pending" },
  processing: { color: "bg-blue-500/10 text-blue-600 border-blue-200", label: "Processing" },
  released: { color: "bg-violet-500/10 text-violet-600 border-violet-200", label: "Released" },
  completed: { color: "bg-emerald-500/10 text-emerald-600 border-emerald-200", label: "Completed" },
  failed: { color: "bg-destructive/10 text-destructive border-destructive/20", label: "Failed" },
  rejected: { color: "bg-destructive/10 text-destructive border-destructive/20", label: "Rejected" },
};

const fmtMoney = (amt: number, currency = "GBP") => {
  const code = (currency || "GBP").toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
    }).format(Number(amt) || 0);
  } catch {
    return `${code} ${(Number(amt) || 0).toFixed(2)}`;
  }
};

const WalletPayments = () => {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [showAddTx, setShowAddTx] = useState(false);
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [txForm, setTxForm] = useState({ type: "deposit", amount: "", description: "" });
  const [showCreateWallet, setShowCreateWallet] = useState(false);
  const [newWallet, setNewWallet] = useState({ owner_type: "client", owner_id: "" });
  const [payoutFilter, setPayoutFilter] = useState("all");
  const [rejectPayout, setRejectPayout] = useState<any>(null);
  const [rejectNotes, setRejectNotes] = useState("");

  const { user } = useAuth();

  const verifyBankDetailsMutation = useMutation({
    mutationFn: async (bankDetailId: string) => {
      const { error } = await (supabase as any)
        .from("engineer_bank_details")
        .update({
          verified: true,
          verified_by: user?.id ?? null,
          verified_at: new Date().toISOString(),
        })
        .eq("id", bankDetailId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Engineer bank details verified");
      qc.invalidateQueries({
        queryKey: ["payout-bank-details", selectedPayout?.engineer_id],
      });
      qc.invalidateQueries({
        queryKey: ["my-bank-details", selectedPayout?.engineer_id],
      });
    },
    onError: (e: any) =>
      toast.error(e?.message || "Failed to verify bank details"),
  });

  const [downloadingInvId, setDownloadingInvId] = useState<string | null>(null);
  const [downloadingSvrId, setDownloadingSvrId] = useState<string | null>(null);

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleAdminDownloadEngineerInvoice = async (payout: any) => {
    setDownloadingInvId(payout.id);
    try {
      const [{ data: eng }, { data: bank }] = await Promise.all([
        supabase
          .from("engineers")
          .select("*")
          .eq("id", payout.engineer_id)
          .maybeSingle(),
        (supabase as any)
          .from("engineer_bank_details")
          .select("*")
          .eq("engineer_id", payout.engineer_id)
          .maybeSingle(),
      ]);

      let profileEmail = "";
      let profileName = "";
      if (eng?.user_id) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("full_name, email")
          .eq("user_id", eng.user_id)
          .maybeSingle();
        profileName = prof?.full_name ?? "";
        profileEmail = prof?.email ?? "";
      }

      const jobId = payout.job_id ?? payout.ticket_id ?? null;
      const { data: job } = jobId
        ? await supabase
            .from("jobs")
            .select("id, title, service_type, location, completed_at, currency")
            .eq("id", jobId)
            .maybeSingle()
        : { data: null };

      let billedPartner = payout.partners ?? null;
      if (!billedPartner && payout.partner_id) {
        const { data: pRow } = await supabase
          .from("partners")
          .select("id, company_name, contact_name, email, phone, address_line1, city, region, postcode, country, tax_number")
          .eq("id", payout.partner_id)
          .maybeSingle();
        billedPartner = pRow ?? null;
      }

      const invoiceCurrency = (payout.currency || job?.currency || payout.jobs?.currency || "GBP").toUpperCase();

      const blob = await generateEngineerInvoicePdfBlob({
        payout: {
          ...payout,
          currency: invoiceCurrency,
        },
        engineer: {
          ...(eng || {}),
          full_name: (eng as any)?.full_name || profileName || engineerMap.get(payout.engineer_id) || "Field Engineer",
          email: (eng as any)?.email || profileEmail || undefined,
          bank_account_name: bank?.account_holder_name ?? (eng as any)?.bank_account_name,
          bank_iban: bank?.iban ?? bank?.account_number ?? (eng as any)?.bank_iban,
          bank_swift_bic: bank?.swift_bic ?? (eng as any)?.bank_swift_bic,
          bank_name: bank?.bank_name ?? (eng as any)?.bank_name,
        },
        job,
        partner: billedPartner,
      });

      triggerBlobDownload(blob, `${formatEngineerInvoiceNumber(payout)}.pdf`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate Engineer Invoice PDF");
    } finally {
      setDownloadingInvId(null);
    }
  };

  const handleAdminDownloadSvr = async (payout: any) => {
    const jobId = payout.job_id ?? payout.ticket_id ?? null;
    if (!jobId) {
      toast.error("No linked job found for this payout");
      return;
    }

    setDownloadingSvrId(payout.id);
    try {
      const { data: fullJob, error: jobErr } = await supabase
        .from("jobs")
        .select("*, clients(company_name, contact_name)")
        .eq("id", jobId)
        .single();

      if (jobErr || !fullJob) {
        throw new Error(jobErr?.message || "Could not load job details for SVR");
      }

      const engineerName = engineerMap.get(payout.engineer_id) ?? "Engineer";
      const pdfBlob = generateSvrPdfBlob({
        job: fullJob,
        clientName: (fullJob as any).clients?.company_name ?? "—",
        customerContactName: (fullJob as any).clients?.contact_name ?? undefined,
        engineerName,
        engineerNotes: payout.notes ?? undefined,
      });

      const safeJobSlug = (fullJob.title || "Job")
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .slice(0, 40);

      triggerBlobDownload(
        pdfBlob,
        `SVR_${safeJobSlug}_${fullJob.id.slice(0, 8)}.pdf`
      );
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate SVR PDF");
    } finally {
      setDownloadingSvrId(null);
    }
  };

  // Inside WalletPayments component state:
  const [selectedPayout, setSelectedPayout] = useState<any>(null);

  // ── Data ──
  const { data: wallets = [] } = useQuery({
    queryKey: ["wallets"],
    queryFn: async () => {
      const { data } = await supabase.from("wallets").select("*").order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  // Fetch engineer bank details for the opened payout
  const { data: payoutBankDetails, isLoading: bankLoading } = useQuery({
    queryKey: ["payout-bank-details", selectedPayout?.engineer_id],
    queryFn: async () => {
      if (!selectedPayout?.engineer_id) return null;
      const { data, error } = await (supabase as any)
        .from("engineer_bank_details")
        .select("*")
        .eq("engineer_id", selectedPayout.engineer_id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!selectedPayout?.engineer_id,
  });

  // Fetch linked job (and its timestamps) for the opened payout
  const linkedJobId = selectedPayout?.job_id ?? selectedPayout?.ticket_id ?? null;

  const { data: payoutJob, isLoading: jobLoading } = useQuery({
    queryKey: ["payout-job-details", linkedJobId],
    queryFn: async () => {
      if (!linkedJobId) return null;
      const { data, error } = await supabase
        .from("jobs")
        .select("*")
        .eq("id", linkedJobId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!linkedJobId,
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ["wallet-transactions"],
    queryFn: async () => {
      const { data } = await supabase.from("wallet_transactions").select("*").order("created_at", { ascending: false }).limit(200);
      return data ?? [];
    },
  });

  const { data: payouts = [] } = useQuery({
    queryKey: ["engineer-payouts"],
    queryFn: async () => {
      const { data } = await supabase
        .from("engineer_payouts")
        .select(`
          *,
          jobs(title, currency),
          partners(id, company_name, contact_name, email, phone, address_line1, city, region, postcode, country, tax_number)
        `)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["wallet-clients"],
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, company_name");
      return data ?? [];
    },
  });

  const { data: engineers = [] } = useQuery({
    queryKey: ["wallet-engineers"],
    queryFn: async () => {
      const { data: engs } = await supabase.from("engineers").select("id, user_id");
      if (!engs?.length) return [];
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", engs.map(e => e.user_id));
      const pm = Object.fromEntries((profiles ?? []).map(p => [p.user_id, p.full_name]));
      return engs.map(e => ({ id: e.id, name: pm[e.user_id] ?? "Unknown" }));
    },
  });

  const clientMap = useMemo(() => new Map(clients.map(c => [c.id, c.company_name])), [clients]);
  const engineerMap = useMemo(() => new Map(engineers.map(e => [e.id, e.name])), [engineers]);

  const getOwnerName = (type: string, id: string) =>
    type === "client" ? (clientMap.get(id) ?? "Unknown Client") : (engineerMap.get(id) ?? "Unknown Engineer");

  // Filtered wallets
  const filteredWallets = useMemo(() => {
    return wallets.filter((w: any) => {
      const name = getOwnerName(w.owner_type, w.owner_id).toLowerCase();
      const matchesSearch = !search || name.includes(search.toLowerCase());
      const matchesType = ownerFilter === "all" || w.owner_type === ownerFilter;
      return matchesSearch && matchesType;
    });
  }, [wallets, search, ownerFilter, clientMap, engineerMap]);

  const formatByCurrency = (rows: any[]) => {
    const totals = rows.reduce<Record<string, number>>((acc, p: any) => {
      const cur = (p.currency || p.jobs?.currency || "GBP").toUpperCase();
      acc[cur] = (acc[cur] || 0) + Number(p.amount || 0);
      return acc;
    }, {});
    const entries = Object.entries(totals);
    if (!entries.length) return fmtMoney(0, "GBP");
    return entries.map(([cur, total]) => fmtMoney(total, cur)).join(" · ");
  };

  const stats = useMemo(() => {
    const clientWallets = wallets.filter((w: any) => w.owner_type === "client");
    const engineerWallets = wallets.filter((w: any) => w.owner_type === "engineer");
    return {
      totalBalance: fmtMoney(wallets.reduce((sum: number, w: any) => sum + Number(w.balance), 0), "GBP"),
      clientBalance: fmtMoney(clientWallets.reduce((sum: number, w: any) => sum + Number(w.balance), 0), "GBP"),
      engineerBalance: fmtMoney(engineerWallets.reduce((sum: number, w: any) => sum + Number(w.balance), 0), "GBP"),
      pendingPayouts: formatByCurrency(payouts.filter((p: any) => p.status === "pending")),
      releasedPayouts: formatByCurrency(payouts.filter((p: any) => p.status === "released")),
      estimatedPayouts: formatByCurrency(payouts.filter((p: any) => p.status === "estimated")),
    };
  }, [wallets, payouts]);

  // Filtered payouts
  const filteredPayouts = useMemo(() => {
    return payouts.filter((p: any) => payoutFilter === "all" || p.status === payoutFilter);
  }, [payouts, payoutFilter]);

  // ── Mutations ──
  const addTransactionMutation = useMutation({
    mutationFn: async () => {
      if (!selectedWalletId) return;
      const wallet = wallets.find((w: any) => w.id === selectedWalletId);
      if (!wallet) return;
      const amount = Number(txForm.amount);
      if (!amount || amount <= 0) throw new Error("Invalid amount");

      const isCredit = ["deposit", "refund"].includes(txForm.type);
      const newBalance = Number(wallet.balance) + (isCredit ? amount : -amount);

      const { error: txError } = await supabase.from("wallet_transactions").insert({
        wallet_id: selectedWalletId,
        type: txForm.type as any,
        amount: isCredit ? amount : -amount,
        balance_after: newBalance,
        description: txForm.description.trim() || null,
      });
      if (txError) throw txError;

      const { error: walletError } = await supabase.from("wallets").update({ balance: newBalance }).eq("id", selectedWalletId);
      if (walletError) throw walletError;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wallets"] });
      qc.invalidateQueries({ queryKey: ["wallet-transactions"] });
      toast.success("Transaction recorded");
      setShowAddTx(false);
      setTxForm({ type: "deposit", amount: "", description: "" });
    },
    onError: (e: any) => toast.error(e.message || "Failed to record transaction"),
  });

  const createWalletMutation = useMutation({
    mutationFn: async () => {
      if (!newWallet.owner_id) throw new Error("Select an owner");
      const { error } = await supabase.from("wallets").insert({
        owner_type: newWallet.owner_type as any,
        owner_id: newWallet.owner_id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wallets"] });
      toast.success("Wallet created");
      setShowCreateWallet(false);
      setNewWallet({ owner_type: "client", owner_id: "" });
    },
    onError: (e: any) => toast.error(e.message?.includes("duplicate") ? "Wallet already exists for this owner" : "Failed to create wallet"),
  });

  const updatePayoutMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const payload: any = { status };
      if (status === "completed") payload.processed_at = new Date().toISOString();
      const { error } = await supabase.from("engineer_payouts").update(payload).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["engineer-payouts"] });
      toast.success("Payout status updated");
    },
    onError: () => toast.error("Failed to update payout"),
  });

  const rejectPayoutMutation = useMutation({
    mutationFn: async () => {
      if (!rejectPayout) return;
      const { error } = await supabase.from("engineer_payouts").update({
        status: "rejected",
        notes: rejectNotes.trim() || null,
      }).eq("id", rejectPayout.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["engineer-payouts"] });
      toast.success("Invoice rejected");
      setRejectPayout(null);
      setRejectNotes("");
    },
    onError: () => toast.error("Failed to reject invoice"),
  });

  const ownerOptions = newWallet.owner_type === "client"
    ? clients.map(c => ({ id: c.id, label: c.company_name }))
    : engineers.map(e => ({ id: e.id, label: e.name }));

  return (
    <AppLayout title="Wallet & Payments" subtitle="Manage client balances, engineer payouts, and transaction history">
      <div className="space-y-5">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            { label: "Total Balance", value: stats.totalBalance, icon: Wallet, color: "text-primary" },
            { label: "Client Funds", value: stats.clientBalance, icon: Building2, color: "text-blue-500" },
            { label: "Engineer Balances", value: stats.engineerBalance, icon: UserCheck, color: "text-emerald-500" },
            { label: "Estimated", value: stats.estimatedPayouts, icon: Clock, color: "text-slate-500" },
            { label: "Pending Payouts", value: stats.pendingPayouts, icon: Clock, color: "text-amber-500" },
            { label: "Released", value: stats.releasedPayouts, icon: ArrowUpRight, color: "text-violet-500" },
          ].map(s => (
            <Card key={s.label} className="border-border/50">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="text-xl font-bold text-foreground mt-1">{s.value}</p>
                  </div>
                  <div className={cn("p-2.5 rounded-lg bg-muted/50", s.color)}>
                    <s.icon className="w-5 h-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs defaultValue="wallets">
          <TabsList>
            <TabsTrigger value="wallets">Wallets</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
            <TabsTrigger value="payouts">Engineer Payouts</TabsTrigger>
          </TabsList>

          {/* ── Wallets Tab ── */}
          <TabsContent value="wallets" className="space-y-4 mt-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Search wallets..." value={search} onChange={e => setSearch(e.target.value)} className="pl-8 h-9 text-sm w-full sm:w-64" />
                </div>
                <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                  <SelectTrigger className="w-32 h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="client">Clients</SelectItem>
                    <SelectItem value="engineer">Engineers</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button size="sm" onClick={() => setShowCreateWallet(true)}>
                <Plus className="w-4 h-4 mr-1" /> New Wallet
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredWallets.map((w: any) => {
                const name = getOwnerName(w.owner_type, w.owner_id);
                const walletTxs = transactions.filter((t: any) => t.wallet_id === w.id).slice(0, 3);
                return (
                  <Card key={w.id} className="border-border/50 hover:shadow-md transition-shadow">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-sm font-medium text-foreground">{name}</p>
                          <Badge variant="outline" className="text-[9px] mt-1 capitalize">{w.owner_type}</Badge>
                        </div>
                        <p className={cn("text-lg font-bold", Number(w.balance) >= 0 ? "text-foreground" : "text-destructive")}>
                          £{Number(w.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </p>
                      </div>

                      {walletTxs.length > 0 && (
                        <div className="space-y-1.5 mb-3">
                          {walletTxs.map((tx: any) => {
                            const cfg = txTypeConfig[tx.type] || txTypeConfig.adjustment;
                            const TxIcon = cfg.icon;
                            return (
                              <div key={tx.id} className="flex items-center justify-between text-[10px]">
                                <div className="flex items-center gap-1.5">
                                  <TxIcon className={cn("w-3 h-3", cfg.color)} />
                                  <span className="text-muted-foreground">{cfg.label}</span>
                                </div>
                                <span className={cn("font-medium", Number(tx.amount) >= 0 ? "text-emerald-600" : "text-destructive")}>
                                  {Number(tx.amount) >= 0 ? "+" : ""}£{Math.abs(Number(tx.amount)).toFixed(2)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <Button variant="outline" size="sm" className="w-full text-xs h-8" onClick={() => { setSelectedWalletId(w.id); setShowAddTx(true); }}>
                        <Plus className="w-3 h-3 mr-1" /> Add Transaction
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
              {filteredWallets.length === 0 && (
                <p className="text-sm text-muted-foreground col-span-full text-center py-8">No wallets found.</p>
              )}
            </div>
          </TabsContent>

          {/* ── Transactions Tab ── */}
          <TabsContent value="transactions" className="mt-4">
            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm">Recent Transactions</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Type</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Wallet</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Description</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Amount</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Balance After</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx: any) => {
                        const cfg = txTypeConfig[tx.type] || txTypeConfig.adjustment;
                        const TxIcon = cfg.icon;
                        const wallet = wallets.find((w: any) => w.id === tx.wallet_id);
                        const ownerName = wallet ? getOwnerName(wallet.owner_type, wallet.owner_id) : "—";
                        return (
                          <tr key={tx.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <TxIcon className={cn("w-3.5 h-3.5", cfg.color)} />
                                <span className="text-xs font-medium">{cfg.label}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-foreground">{ownerName}</td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{tx.description || "—"}</td>
                            <td className={cn("px-4 py-3 text-xs font-semibold text-right", Number(tx.amount) >= 0 ? "text-emerald-600" : "text-destructive")}>
                              {Number(tx.amount) >= 0 ? "+" : ""}£{Math.abs(Number(tx.amount)).toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-xs text-right text-muted-foreground">£{Number(tx.balance_after).toFixed(2)}</td>
                            <td className="px-4 py-3 text-xs text-right text-muted-foreground">{format(new Date(tx.created_at), "dd MMM yyyy HH:mm")}</td>
                          </tr>
                        );
                      })}
                      {transactions.length === 0 && (
                        <tr><td colSpan={6} className="text-center py-8 text-sm text-muted-foreground">No transactions yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Payouts Tab ── */}
          <TabsContent value="payouts" className="space-y-4 mt-4">
            <div className="flex items-center gap-2">
              <Select value={payoutFilter} onValueChange={setPayoutFilter}>
                <SelectTrigger className="w-36 h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="estimated">Estimated</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="released">Released</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px]">
                    <thead>
                      <tr className="border-b border-border bg-muted/30">
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Engineer</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Bill To (Partner)</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Amount</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Method</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Status</th>
                        <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Notes</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Date</th>
                        <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPayouts.map((p: any) => {
                        const cfg = payoutStatusConfig[p.status] || payoutStatusConfig.pending;
                        return (
                          <tr
                            key={p.id}
                            onClick={() => setSelectedPayout(p)}
                            className="border-b border-border/50 last:border-0 hover:bg-muted/30 cursor-pointer"
                          >
                            <td className="px-4 py-3 text-xs font-medium text-foreground">
                              {engineerMap.get(p.engineer_id) ?? "Unknown"}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {p.partners?.company_name ?? "—"}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-right text-foreground">
                              {fmtMoney(Number(p.amount), p.currency || p.jobs?.currency || "GBP")}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground capitalize">
                              {(p.payout_method ?? "bank_transfer").replace(/_/g, " ")}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant="outline" className={cn("text-[10px]", cfg.color)}>
                                {cfg.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{p.notes || "—"}</td>
                            <td className="px-4 py-3 text-xs text-right text-muted-foreground">
                              {format(new Date(p.created_at), "dd MMM yyyy")}
                            </td>
                            <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex gap-1 justify-end items-center">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  title="View payout, bank & job details"
                                  onClick={() => setSelectedPayout(p)}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-6 text-[10px] gap-1 px-2"
                                  title="Download Engineer Invoice PDF"
                                  disabled={downloadingInvId === p.id}
                                  onClick={() => handleAdminDownloadEngineerInvoice(p)}
                                >
                                  {downloadingInvId === p.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <FileText className="w-3 h-3" />
                                  )}
                                  Invoice
                                </Button>
                                {(p.job_id || p.ticket_id) && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-6 text-[10px] gap-1 px-2"
                                    title="Download Site Visit Report (SVR) PDF"
                                    disabled={downloadingSvrId === p.id}
                                    onClick={() => handleAdminDownloadSvr(p)}
                                  >
                                    {downloadingSvrId === p.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <FileDown className="w-3 h-3" />
                                    )}
                                    SVR
                                  </Button>
                                )}
                                {p.status === "estimated" && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-6 text-[10px]"
                                    onClick={() => updatePayoutMutation.mutate({ id: p.id, status: "pending" })}
                                  >
                                    Confirm
                                  </Button>
                                )}
                                {p.status === "pending" && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-6 text-[10px]"
                                      onClick={() => updatePayoutMutation.mutate({ id: p.id, status: "processing" })}
                                    >
                                      Process
                                    </Button>
                                    <Button
                                      variant="default"
                                      size="sm"
                                      className="h-6 text-[10px]"
                                      onClick={() => updatePayoutMutation.mutate({ id: p.id, status: "released" })}
                                    >
                                      Release
                                    </Button>
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      className="h-6 text-[10px]"
                                      onClick={() => setRejectPayout(p)}
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                                {p.status === "processing" && (
                                  <Button
                                    variant="default"
                                    size="sm"
                                    className="h-6 text-[10px]"
                                    onClick={() => updatePayoutMutation.mutate({ id: p.id, status: "released" })}
                                  >
                                    Release
                                  </Button>
                                )}
                                {p.status === "released" && (
                                  <Button
                                    variant="default"
                                    size="sm"
                                    className="h-6 text-[10px]"
                                    onClick={() => updatePayoutMutation.mutate({ id: p.id, status: "completed" })}
                                  >
                                    Mark Complete
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredPayouts.length === 0 && (
                        <tr><td colSpan={8} className="text-center py-8 text-sm text-muted-foreground">No payouts found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Add Transaction Dialog */}
      <Dialog open={showAddTx} onOpenChange={o => { if (!o) setShowAddTx(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Transaction</DialogTitle>
            <DialogDescription>Add a financial transaction to this wallet.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-sm">Type</Label>
              <Select value={txForm.type} onValueChange={v => setTxForm(f => ({ ...f, type: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="deposit">Deposit</SelectItem>
                  <SelectItem value="withdrawal">Withdrawal</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="payout">Payout</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                  <SelectItem value="adjustment">Adjustment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm">Amount (£) <span className="text-destructive">*</span></Label>
              <Input type="number" min="0.01" step="0.01" value={txForm.amount} onChange={e => setTxForm(f => ({ ...f, amount: e.target.value }))} className="mt-1" placeholder="0.00" />
            </div>
            <div>
              <Label className="text-sm">Description</Label>
              <Textarea value={txForm.description} onChange={e => setTxForm(f => ({ ...f, description: e.target.value }))} className="mt-1" placeholder="Optional note..." rows={2} maxLength={500} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddTx(false)}>Cancel</Button>
            <Button onClick={() => addTransactionMutation.mutate()} disabled={!txForm.amount || addTransactionMutation.isPending}>
              {addTransactionMutation.isPending ? "Saving..." : "Record"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Wallet Dialog */}
      <Dialog open={showCreateWallet} onOpenChange={o => { if (!o) setShowCreateWallet(false); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Wallet</DialogTitle>
            <DialogDescription>Create a new wallet for a client or engineer.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-sm">Owner Type</Label>
              <Select value={newWallet.owner_type} onValueChange={v => setNewWallet({ owner_type: v, owner_id: "" })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="client">Client</SelectItem>
                  <SelectItem value="engineer">Engineer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm">Owner <span className="text-destructive">*</span></Label>
              <Select value={newWallet.owner_id} onValueChange={v => setNewWallet(f => ({ ...f, owner_id: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {ownerOptions.map(o => (
                    <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateWallet(false)}>Cancel</Button>
            <Button onClick={() => createWalletMutation.mutate()} disabled={!newWallet.owner_id || createWalletMutation.isPending}>
              {createWalletMutation.isPending ? "Creating..." : "Create Wallet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectPayout} onOpenChange={(o) => { if (!o) { setRejectPayout(null); setRejectNotes(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Invoice</DialogTitle>
            <DialogDescription>
              {rejectPayout && `${fmtMoney(Number(rejectPayout.amount), rejectPayout.currency || rejectPayout.jobs?.currency || "GBP")} from ${engineerMap.get(rejectPayout.engineer_id) ?? "engineer"}`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-sm">Reason (shown to engineer)</Label>
            <Textarea value={rejectNotes} onChange={(e) => setRejectNotes(e.target.value)} rows={3} placeholder="Optional reason…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectPayout(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => rejectPayoutMutation.mutate()} disabled={rejectPayoutMutation.isPending}>
              {rejectPayoutMutation.isPending ? "Rejecting…" : "Reject Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payout Details Dialog (Bank Details + Job Timestamps) */}
      <Dialog open={!!selectedPayout} onOpenChange={(o) => { if (!o) setSelectedPayout(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 pr-6">
              <span>Payout Request Details</span>
              {selectedPayout && (
                <Badge
                  variant="outline"
                  className={cn(
                    "text-xs",
                    (payoutStatusConfig[selectedPayout.status] || payoutStatusConfig.pending).color
                  )}
                >
                  {(payoutStatusConfig[selectedPayout.status] || payoutStatusConfig.pending).label}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {selectedPayout &&
                `${engineerMap.get(selectedPayout.engineer_id) ?? "Engineer"} · ${fmtMoney(Number(selectedPayout.amount), selectedPayout.currency || selectedPayout.jobs?.currency || "GBP")}${selectedPayout.partners?.company_name ? ` · Bill to: ${selectedPayout.partners.company_name}` : ""}`}
            </DialogDescription>
          </DialogHeader>

          {selectedPayout && (
            <div className="space-y-4 text-sm">
              {/* 1. Payout Summary */}
              <div className="rounded-lg border border-border bg-muted/25 p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <p className="text-[11px] text-muted-foreground">Amount</p>
                  <p className="font-bold text-base">
                    {fmtMoney(Number(selectedPayout.amount), selectedPayout.currency || selectedPayout.jobs?.currency || "GBP")}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Bill To (Partner)</p>
                  <p className="font-medium">
                    {selectedPayout.partners?.company_name ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted-foreground">Requested At</p>
                  <p className="font-medium">
                    {selectedPayout.created_at
                      ? format(new Date(selectedPayout.created_at), "dd MMM yyyy, HH:mm")
                      : "—"}
                  </p>
                </div>
                {selectedPayout.processed_at && (
                  <div>
                    <p className="text-[11px] text-muted-foreground">Processed / Completed At</p>
                    <p className="font-medium">
                      {format(new Date(selectedPayout.processed_at), "dd MMM yyyy, HH:mm")}
                    </p>
                  </div>
                )}
                {selectedPayout.notes && (
                  <div className="col-span-2 sm:col-span-3">
                    <p className="text-[11px] text-muted-foreground">Notes</p>
                    <p className="text-xs mt-0.5">{selectedPayout.notes}</p>
                  </div>
                )}
              </div>

              {/* 2. Engineer Bank Details */}
              <div className="rounded-lg border border-border p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 text-primary" /> Engineer Bank Details
                  </h4>

                  {payoutBankDetails && (
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] gap-1",
                          payoutBankDetails.verified
                            ? "text-emerald-600 border-emerald-500/30 bg-emerald-500/10"
                            : "text-amber-600 border-amber-500/30 bg-amber-500/10"
                        )}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {payoutBankDetails.verified ? "Verified" : "Unverified"}
                      </Badge>

                      {!payoutBankDetails.verified && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 text-[11px] gap-1 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                          disabled={verifyBankDetailsMutation.isPending}
                          onClick={() => verifyBankDetailsMutation.mutate(payoutBankDetails.id)}
                        >
                          <CheckCircle className="w-3 h-3" />
                          {verifyBankDetailsMutation.isPending ? "Verifying…" : "Verify Bank Details"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {bankLoading ? (
                  <p className="text-xs text-muted-foreground py-2">Loading bank details…</p>
                ) : !payoutBankDetails ? (
                  <p className="text-xs text-destructive py-2">
                    This engineer has not submitted their bank details yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Account Holder</span>
                      <span className="font-medium">{payoutBankDetails.account_holder_name}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Bank Name</span>
                      <span className="font-medium">{payoutBankDetails.bank_name}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Country / Currency</span>
                      <span className="font-medium">
                        {payoutBankDetails.country_code} · {payoutBankDetails.currency}
                      </span>
                    </div>
                    {payoutBankDetails.iban && (
                      <div>
                        <span className="text-muted-foreground block">IBAN</span>
                        <span className="font-mono font-medium">{payoutBankDetails.iban}</span>
                      </div>
                    )}
                    {payoutBankDetails.account_number && (
                      <div>
                        <span className="text-muted-foreground block">Account Number</span>
                        <span className="font-mono font-medium">{payoutBankDetails.account_number}</span>
                      </div>
                    )}
                    {payoutBankDetails.local_bank_code && (
                      <div>
                        <span className="text-muted-foreground block">
                          {payoutBankDetails.local_bank_code_type
                            ? payoutBankDetails.local_bank_code_type.replace(/_/g, " ").toUpperCase()
                            : "Local Bank Code"}
                        </span>
                        <span className="font-mono font-medium">{payoutBankDetails.local_bank_code}</span>
                      </div>
                    )}
                    {payoutBankDetails.swift_bic && (
                      <div>
                        <span className="text-muted-foreground block">SWIFT / BIC</span>
                        <span className="font-mono font-medium">{payoutBankDetails.swift_bic}</span>
                      </div>
                    )}
                    {payoutBankDetails.additional_notes && (
                      <div className="sm:col-span-2">
                        <span className="text-muted-foreground block">Additional Notes</span>
                        <span>{payoutBankDetails.additional_notes}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 3. Job Details & All Timestamps */}
              <div className="rounded-lg border border-border p-3.5 space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-primary" /> Job &amp; Activity Timestamps
                </h4>

                {!linkedJobId ? (
                  <p className="text-xs text-muted-foreground py-1">No specific job linked to this payout.</p>
                ) : jobLoading ? (
                  <p className="text-xs text-muted-foreground py-2">Loading job timestamps…</p>
                ) : !payoutJob ? (
                  <p className="text-xs text-muted-foreground py-1">Linked job record not found.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <div>
                        <p className="font-semibold text-foreground">{payoutJob.title}</p>
                        <p className="text-muted-foreground">{payoutJob.location}</p>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {String(payoutJob.status || "").replace(/_/g, " ")}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        { label: "Created At", value: payoutJob.created_at },
                        { label: "Scheduled At", value: payoutJob.scheduled_at },
                        { label: "Assigned At", value: (payoutJob as any).assigned_at },
                        { label: "Accepted At", value: (payoutJob as any).accepted_at },
                        { label: "En Route / Arrived At", value: (payoutJob as any).arrived_at },
                        { label: "Started At", value: payoutJob.started_at },
                        { label: "Completed At", value: payoutJob.completed_at },
                        { label: "Last Updated At", value: payoutJob.updated_at },
                      ]
                        .filter((ts) => Boolean(ts.value))
                        .map((ts) => (
                          <div
                            key={ts.label}
                            className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5"
                          >
                            <span className="text-muted-foreground">{ts.label}</span>
                            <span className="font-mono font-medium text-foreground">
                              {format(new Date(ts.value), "dd MMM yyyy, HH:mm:ss")}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {selectedPayout && (
                <Button
                  type="button"
                  variant="secondary"
                  className="gap-1.5"
                  disabled={downloadingInvId === selectedPayout.id}
                  onClick={() => handleAdminDownloadEngineerInvoice(selectedPayout)}
                >
                  {downloadingInvId === selectedPayout.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  Download Invoice PDF
                </Button>
              )}
              {selectedPayout && (selectedPayout.job_id || selectedPayout.ticket_id) && (
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  disabled={downloadingSvrId === selectedPayout.id}
                  onClick={() => handleAdminDownloadSvr(selectedPayout)}
                >
                  {downloadingSvrId === selectedPayout.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4" />
                  )}
                  Download SVR PDF
                </Button>
              )}
            </div>
            <Button variant="outline" onClick={() => setSelectedPayout(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
};

export default WalletPayments;
