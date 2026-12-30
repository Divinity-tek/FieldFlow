import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import AppLayout from "@/components/layout/AppLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { format } from "date-fns";
import { Receipt, Send, Briefcase, FileDown, FileText, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { generateSvrPdfBlob } from "@/lib/svrPdf";
import {
  generateEngineerInvoicePdfBlob,
  formatEngineerInvoiceNumber,
} from "@/lib/engineerInvoicePdf";

// ── Status display config — mirrors WalletPayments.tsx ─────────────
const payoutStatusConfig: Record<string, { color: string; label: string }> = {
  estimated: { color: "bg-slate-500/10 text-slate-600 border-slate-200", label: "Estimated" },
  pending: { color: "bg-amber-500/10 text-amber-600 border-amber-200", label: "Pending Review" },
  processing: { color: "bg-blue-500/10 text-blue-600 border-blue-200", label: "Processing" },
  released: { color: "bg-violet-500/10 text-violet-600 border-violet-200", label: "Released" },
  completed: { color: "bg-emerald-500/10 text-emerald-600 border-emerald-200", label: "Paid" },
  rejected: { color: "bg-destructive/10 text-destructive border-destructive/20", label: "Rejected" },
  failed: { color: "bg-destructive/10 text-destructive border-destructive/20", label: "Failed" },
};

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

const fmtMoney = (amt: number, currency = "GBP") =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: currency || "GBP",
  }).format(Number(amt) || 0);

const EngineerInvoices = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [currency, setCurrency] = useState("GBP");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [downloadingInvId, setDownloadingInvId] = useState<string | null>(null);
  const [resendingPayoutId, setResendingPayoutId] = useState<string | null>(null);
  
  const { data: partners = [], isLoading: partnersLoading } = useQuery({
    queryKey: ["engineer-invoice-partners"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("partners")
        .select("id, company_name, contact_name, email, phone, address_line1, city, region, postcode, country, tax_number")
        .eq("is_active", true)
        .order("company_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  // This engineer's `engineers` row + profile + bank details for PDF generation
  const { data: engineerRow } = useQuery({
    queryKey: ["my-engineer-row", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data: eng, error } = await supabase
        .from("engineers")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!eng) return null;

      const [{ data: profile }, { data: bank }] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name, email")
          .eq("user_id", user.id)
          .maybeSingle(),
        (supabase as any)
          .from("engineer_bank_details")
          .select("*")
          .eq("engineer_id", eng.id)
          .maybeSingle(),
      ]);

      return {
        ...(eng as any),
        id: eng.id,
        full_name: eng.full_name ?? profile?.full_name ?? user.email ?? "Engineer",
        email: profile?.email ?? (eng as any).email ?? user.email ?? "",
        bank_account_name: bank?.account_holder_name ?? (eng as any).bank_account_name ?? null,
        bank_iban: bank?.iban ?? bank?.account_number ?? (eng as any).bank_iban ?? null,
        bank_swift_bic: bank?.swift_bic ?? (eng as any).bank_swift_bic ?? null,
        bank_name: bank?.bank_name ?? (eng as any).bank_name ?? null,
      };
    },
    enabled: !!user,
  });

  // Completed jobs assigned to this engineer without a non-rejected payout
  const { data: eligibleJobs = [], isLoading: jobsLoading } = useQuery({
    queryKey: ["engineer-completed-jobs", engineerRow?.id],
    queryFn: async () => {
      if (!engineerRow) return [];
      const { data: jobs, error } = await supabase
        .from("jobs")
        .select("id, title, completed_at, status, total_price, currency")
        .eq("engineer_id", engineerRow.id)
        .eq("status", "completed")
        .order("completed_at", { ascending: false });
      if (error) throw error;

      const { data: existingPayouts } = await supabase
        .from("engineer_payouts")
        .select("job_id, status")
        .eq("engineer_id", engineerRow.id);

      const blockedJobIds = new Set(
        (existingPayouts ?? [])
          .filter((p: any) => p.status !== "rejected")
          .map((p: any) => p.job_id)
      );

      return (jobs ?? []).filter((j: any) => !blockedJobIds.has(j.id));
    },
    enabled: !!engineerRow,
  });

  // Past & present invoices
  const { data: myPayouts = [], isLoading: payoutsLoading } = useQuery({
    queryKey: ["my-payouts", engineerRow?.id],
    queryFn: async () => {
      if (!engineerRow) return [];
      const { data, error } = await supabase
        .from("engineer_payouts")
        .select(
          "id, amount, currency, partner_id, status, notes, created_at, processed_at, job_id, jobs(title, currency), partners(company_name, email)"
        )
        .eq("engineer_id", engineerRow.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!engineerRow,
  });

  /** Builds the SVR PDF Blob for a given job. */
  const buildJobSvrBlob = async (jobId: string, engineerNotes?: string) => {
    const { data: fullJob, error: jobErr } = await supabase
      .from("jobs")
      .select("*, clients(company_name, contact_name)")
      .eq("id", jobId)
      .single();

    if (jobErr || !fullJob) {
      throw new Error(jobErr?.message || "Could not load job details for SVR");
    }

    const pdfBlob = generateSvrPdfBlob({
      job: fullJob,
      clientName: (fullJob as any).clients?.company_name ?? "—",
      customerContactName: (fullJob as any).clients?.contact_name ?? undefined,
      engineerName: engineerRow?.full_name ?? "Engineer",
      engineerNotes,
    });

    return { fullJob, pdfBlob };
  };

  const buildEngineerInvoiceBlob = async (payout: any, preloadedJob?: any) => {
    let jobDetails = preloadedJob ?? payout.jobs ?? null;
    if (!preloadedJob && payout.job_id) {
      const { data: fullJob } = await supabase
        .from("jobs")
        .select("id, title, service_type, location, completed_at, currency, svr_notes")
        .eq("id", payout.job_id)
        .maybeSingle();
      if (fullJob) jobDetails = fullJob;
    }

    const billedPartner =
      partners.find((p: any) => p.id === (payout.partner_id || partnerId)) ??
      payout.partners ??
      null;

    const invoiceCurrency = payout.currency || jobDetails?.currency || currency || "GBP";

    const invoiceBlob = await generateEngineerInvoicePdfBlob({
      payout: {
        ...payout,
        currency: invoiceCurrency,
        paid_at: payout.processed_at ?? payout.paid_at ?? null,
      },
      engineer: engineerRow || {},
      job: jobDetails,
      partner: billedPartner, // pass billed partner into your PDF generator
    } as any);

    return {
      invoiceNumber: formatEngineerInvoiceNumber(payout),
      invoiceBlob,
      invoiceCurrency,
      billedPartner,
      jobDetails,
    };
  };

  const sendAdminInvoiceEmail = async (payout: any) => {
    if (!engineerRow) throw new Error("Engineer profile not found");
    if (!payout?.job_id) throw new Error("No linked job found for this invoice");

    const { invoiceNumber, invoiceBlob, invoiceCurrency, billedPartner, jobDetails } =
      await buildEngineerInvoiceBlob(payout);

    const invoiceBase64 = await blobToBase64(invoiceBlob);
    const invoiceFileName = `${invoiceNumber}.pdf`;

    const { data: mailRes, error: mailErr } = await supabase.functions.invoke(
      "send-svr", // keep existing Edge Function name unless you rename it
      {
        body: {
          engineerName: engineerRow.full_name,
          engineerEmail: engineerRow.email,
          jobTitle: jobDetails?.title ?? "Job",
          jobId: payout.job_id,
          invoiceNumber,
          amount: Number(payout.amount),
          currency: invoiceCurrency,
          partnerId: billedPartner?.id ?? payout.partner_id ?? null,
          partnerName: billedPartner?.company_name ?? null,
          partnerEmail: billedPartner?.email ?? null,
          fileName: invoiceFileName,
          pdfBase64: invoiceBase64,
          attachments: [{ filename: invoiceFileName, content: invoiceBase64 }],
        },
      }
    );

    if (mailErr || !mailRes?.success) {
      throw new Error(mailErr?.message || mailRes?.error || "Email dispatch failed");
    }

    return { invoiceNumber };
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!engineerRow) throw new Error("Engineer profile not found");
      if (!selectedJobId) throw new Error("Select a completed job");
      if (!partnerId) throw new Error("Select a partner to bill");
      const amt = Number(amount);
      if (!amt || amt <= 0) throw new Error("Enter a valid amount");

      const trimmedNotes = description.trim() || null;

      const { data: createdPayout, error: insertError } = await supabase
        .from("engineer_payouts")
        .insert({
          engineer_id: engineerRow.id,
          job_id: selectedJobId,
          partner_id: partnerId,
          currency,
          amount: amt,
          notes: trimmedNotes,
          status: "pending",
        } as any)
        .select("*")
        .single();

      if (insertError || !createdPayout) {
        throw insertError || new Error("Failed to create payout record");
      }

      try {
        const { invoiceNumber } = await sendAdminInvoiceEmail(createdPayout);
        return { emailSent: true, invoiceNumber };
      } catch (emailErr) {
        console.error("Admin notification email failed:", emailErr);
        return {
          emailSent: false,
          emailError:
            emailErr instanceof Error ? emailErr.message : "Email dispatch failed",
        };
      }
    },
    onSuccess: (result) => {
      if (result?.emailSent) {
        toast.success(`Invoice ${result.invoiceNumber} emailed to admin`);
      } else {
        toast.warning(
          `Invoice saved, but admin email failed to send: ${result?.emailError ?? "Unknown error"}`
        );
      }
      setSelectedJobId("");
      setPartnerId("");
      setCurrency("GBP");
      setAmount("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["my-payouts", engineerRow?.id] });
      qc.invalidateQueries({ queryKey: ["engineer-completed-jobs", engineerRow?.id] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to submit invoice"),
  });

  const resendEmailMutation = useMutation({
    mutationFn: async (payout: any) => {
      setResendingPayoutId(payout.id);
      return sendAdminInvoiceEmail(payout);
    },
    onSuccess: (result) => {
      toast.success(
        `Resent Invoice ${result.invoiceNumber} & SVR report to admin`
      );
    },
    onError: (e: any) => {
      toast.error(e?.message || "Failed to resend email to admin");
    },
    onSettled: () => {
      setResendingPayoutId(null);
    },
  });

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadInvoicePdf = async (payout: any) => {
    if (!engineerRow) return;
    setDownloadingInvId(payout.id);
    try {
      const { invoiceNumber, invoiceBlob } = await buildEngineerInvoiceBlob(payout);
      triggerDownload(invoiceBlob, `${invoiceNumber}.pdf`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate Invoice PDF");
    } finally {
      setDownloadingInvId(null);
    }
  };

  // const handleDownloadSvr = async (payout: any) => {
  //   if (!payout?.job_id) {
  //     toast.error("No linked job found for this invoice");
  //     return;
  //   }
  //   setDownloadingSvrId(payout.id);
  //   try {
  //     const { fullJob, pdfBlob } = await buildJobSvrBlob(
  //       payout.job_id,
  //       payout.notes ?? undefined
  //     );
  //     const safeJobSlug = (fullJob.title || "Job")
  //       .replace(/[^a-zA-Z0-9_-]+/g, "_")
  //       .slice(0, 40);
  //     triggerDownload(pdfBlob, `SVR_${safeJobSlug}_${fullJob.id.slice(0, 8)}.pdf`);
  //   } catch (e: any) {
  //     toast.error(e?.message || "Failed to generate SVR PDF");
  //   } finally {
  //     setDownloadingSvrId(null);
  //   }
  // };

  const selectedJob = useMemo(
    () => eligibleJobs.find((j: any) => j.id === selectedJobId),
    [eligibleJobs, selectedJobId]
  );

  return (
    <AppLayout title="My Invoices" subtitle="Submit payout requests for completed jobs">
      <div className="space-y-6">
        {/* ── Submit form ──────────────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/50 bg-card/95 backdrop-blur-sm shadow-card">
          <div className="flex flex-col space-y-1.5 p-6 pb-4">
            <h3 className="text-xl font-semibold leading-none tracking-tight flex items-center gap-2">
              <Receipt className="w-5 h-5 text-primary" />
              Submit an Invoice
            </h3>
            <p className="text-sm text-muted-foreground">
              Pick a completed job to request payment. Submitting automatically generates both your Invoice PDF and Site Visit Report (SVR) PDF and emails them to the admin.
            </p>
          </div>
          <div className="px-6 pb-6 space-y-4">
            <div>
              <Label htmlFor="eng-job">
                Completed Job <span className="text-destructive">*</span>
              </Label>
              <Select
                value={selectedJobId}
                onValueChange={(val) => {
                  setSelectedJobId(val);
                  const job = eligibleJobs.find((j: any) => j.id === val);
                  if (job) {
                    setCurrency((job as any).currency || "GBP");
                    if (!amount && (job as any).total_price) {
                      setAmount(String((job as any).total_price));
                    }
                  }
                }}
                disabled={jobsLoading}
              >
                <SelectTrigger id="eng-job">
                  <SelectValue
                    placeholder={
                      jobsLoading
                        ? "Loading jobs…"
                        : eligibleJobs.length
                        ? "Select a job"
                        : "No eligible jobs"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {eligibleJobs.map((job: any) => (
                    <SelectItem key={job.id} value={job.id}>
                      {job.title ?? "Untitled job"}{" "}
                      {job.completed_at
                        ? `· ${format(new Date(job.completed_at), "dd MMM yyyy")}`
                        : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!jobsLoading && eligibleJobs.length === 0 && (
                <p className="text-xs text-muted-foreground mt-1.5">
                  No completed jobs available to invoice — either none are completed yet, or you've already submitted for all of them.
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="eng-partner">
                Bill To (Partner) <span className="text-destructive">*</span>
              </Label>
              <Select
                value={partnerId}
                onValueChange={setPartnerId}
                disabled={partnersLoading}
              >
                <SelectTrigger id="eng-partner">
                  <SelectValue
                    placeholder={partnersLoading ? "Loading partners…" : "Select a partner"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {partners.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.company_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Label htmlFor="eng-amount">
                  Amount <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="eng-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="eng-currency">Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger id="eng-currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["GBP", "USD", "EUR", "INR", "AED", "AUD", "CAD"].map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="eng-desc">Site Visit &amp; Invoice Notes</Label>
              <Textarea
                id="eng-desc"
                placeholder="e.g. Work completed on site, hours worked, parts used (included in your Invoice & SVR PDFs)…"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <Button
              className="gap-2"
              disabled={!selectedJobId || !amount || submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
            >
              {submitMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting &amp; Emailing PDFs…
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Submit Invoice &amp; Send SVR
                </>
              )}
            </Button>
          </div>
        </div>

        {/* ── History ──────────────────────────────────────────────────────── */}
        <div className="rounded-xl border border-border/50 bg-card/95 backdrop-blur-sm shadow-card">
          <div className="flex flex-col space-y-1.5 p-6 pb-3">
            <h3 className="text-xl font-semibold leading-none tracking-tight">Your Invoices</h3>
          </div>
          <div className="p-0">
            {payoutsLoading ? (
              <p className="text-sm text-muted-foreground text-center py-10">Loading…</p>
            ) : myPayouts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">
                You haven't submitted any invoices yet.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {myPayouts.map((p: any) => {
                  const cfg = payoutStatusConfig[p.status] || payoutStatusConfig.pending;
                  return (
                    <div key={p.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-medium flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{p.jobs?.title ?? "Job"}</span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            ({formatEngineerInvoiceNumber(p)})
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Submitted {format(new Date(p.created_at), "dd MMM yyyy, HH:mm")}
                        </p>
                        {p.notes && (
                          <p className="text-xs text-muted-foreground mt-1">
                            {p.status === "rejected"
                              ? `Rejection reason: ${p.notes}`
                              : `Notes: ${p.notes}`}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                        {p.status === "pending" && p.job_id && (
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            className="h-7 text-xs gap-1"
                            disabled={resendingPayoutId === p.id}
                            onClick={() => resendEmailMutation.mutate(p)}
                            title="Resend Invoice & SVR PDFs to Admin"
                          >
                            {resendingPayoutId === p.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            {resendingPayoutId === p.id ? "Sending…" : "Resend Email"}
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          disabled={downloadingInvId === p.id}
                          onClick={() => handleDownloadInvoicePdf(p)}
                          title="Download Commercial Invoice PDF"
                        >
                          {downloadingInvId === p.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileText className="w-3 h-3" />
                          )}
                          Invoice PDF
                        </Button>

                        {/* {p.job_id && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs gap-1"
                            disabled={downloadingSvrId === p.id}
                            onClick={() => handleDownloadSvr(p)}
                            title="Download Site Visit Report PDF"
                          >
                            {downloadingSvrId === p.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <FileDown className="w-3 h-3" />
                            )}
                            SVR PDF
                          </Button>
                        )} */}

                        <div className="text-right space-y-1 ml-1">
                          <p className="text-sm font-semibold">
                            {fmtMoney(Number(p.amount), p.currency || p.jobs?.currency || "GBP")}
                          </p>
                          <Badge variant="outline" className={cn("text-[10px]", cfg.color)}>
                            {cfg.label}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default EngineerInvoices;