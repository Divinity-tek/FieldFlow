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
import { Receipt, Send, Briefcase, FileDown, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { generateSvrPdfBlob } from "@/lib/svrPdf";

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

const EngineerInvoices = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selectedJobId, setSelectedJobId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [downloadingSvrId, setDownloadingSvrId] = useState<string | null>(null);

  // This engineer's `engineers` row + profile details for the SVR header
  const { data: engineerRow } = useQuery({
    queryKey: ["my-engineer-row", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data: eng, error } = await supabase
        .from("engineers")
        .select("id, full_name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!eng) return null;

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, email")
        .eq("user_id", user.id)
        .maybeSingle();

      return {
        id: eng.id,
        full_name: eng.full_name ?? profile?.full_name ?? user.email ?? "Engineer",
        email: profile?.email ?? user.email ?? "",
      };
    },
    enabled: !!user,
  });

  // Completed jobs assigned to this engineer that don't already have a
  // non-rejected payout request submitted against them.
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

  // Past & present invoices (using `notes` column—no `description` column on engineer_payouts)
  const { data: myPayouts = [], isLoading: payoutsLoading } = useQuery({
    queryKey: ["my-payouts", engineerRow?.id],
    queryFn: async () => {
      if (!engineerRow) return [];
      const { data, error } = await supabase
        .from("engineer_payouts")
        .select("id, amount, status, notes, created_at, job_id, jobs(title)")
        .eq("engineer_id", engineerRow.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!engineerRow,
  });

  /** Builds the SVR PDF Blob for a given job and invoice amount. */
  const buildJobSvrBlob = async (
    jobId: string,
    invoiceAmount: number,
    engineerNotes?: string
  ) => {
    const { data: fullJob, error: jobErr } = await supabase
      .from("jobs")
      .select("*, clients(company_name)")
      .eq("id", jobId)
      .single();

    if (jobErr || !fullJob) {
      throw new Error(jobErr?.message || "Could not load job details for SVR");
    }

    const pdfBlob = generateSvrPdfBlob({
      job: fullJob,
      clientName: (fullJob as any).clients?.company_name ?? "—",
      engineerName: engineerRow?.full_name ?? "Engineer",
      engineerEmail: engineerRow?.email ?? "",
      invoiceAmount,
      currency: (fullJob as any).currency || "GBP",
      engineerNotes,
    });

    return { fullJob, pdfBlob };
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!engineerRow) throw new Error("Engineer profile not found");
      if (!selectedJobId) throw new Error("Select a completed job");
      const amt = Number(amount);
      if (!amt || amt <= 0) throw new Error("Enter a valid amount");

      const trimmedNotes = description.trim() || null;

      // 1. Insert the payout request into the database
      const { error: insertError } = await supabase
        .from("engineer_payouts")
        .insert({
          engineer_id: engineerRow.id,
          job_id: selectedJobId,
          amount: amt,
          notes: trimmedNotes,
          status: "pending",
        } as any);

      if (insertError) throw insertError;

      // 2. Generate the SVR PDF with all job details & timestamps and email Admin
      try {
        const { fullJob, pdfBlob } = await buildJobSvrBlob(
          selectedJobId,
          amt,
          trimmedNotes ?? undefined
        );
        const pdfBase64 = await blobToBase64(pdfBlob);
        const safeJobSlug = (fullJob.title || "Job")
          .replace(/[^a-zA-Z0-9_-]+/g, "_")
          .slice(0, 40);

        const { data: mailRes, error: mailErr } = await supabase.functions.invoke(
          "send-svr",
          {
            body: {
              engineerName: engineerRow.full_name,
              engineerEmail: engineerRow.email,
              jobTitle: fullJob.title,
              jobId: fullJob.id,
              amount: amt,
              currency: (fullJob as any).currency || "GBP",
              fileName: `SVR_${safeJobSlug}_${fullJob.id.slice(0, 8)}.pdf`,
              pdfBase64,
            },
          }
        );

        if (mailErr || !mailRes?.success) {
          throw new Error(mailErr?.message || mailRes?.error || "Email dispatch failed");
        }

        return { svrSent: true };
      } catch (svrErr) {
        console.error("SVR email notification failed:", svrErr);
        return {
          svrSent: false,
          svrError: svrErr instanceof Error ? svrErr.message : "SVR email failed",
        };
      }
    },
    onSuccess: (result) => {
      if (result?.svrSent) {
        toast.success("Invoice submitted & SVR report emailed to admin");
      } else {
        toast.warning(
          `Invoice saved, but SVR email failed to send: ${result?.svrError ?? "Unknown error"}`
        );
      }
      setSelectedJobId("");
      setAmount("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["my-payouts", engineerRow?.id] });
      qc.invalidateQueries({ queryKey: ["engineer-completed-jobs", engineerRow?.id] });
    },
    onError: (e: any) => toast.error(e.message || "Failed to submit invoice"),
  });

  const handleDownloadSvr = async (payout: any) => {
    if (!payout?.job_id) {
      toast.error("No linked job found for this invoice");
      return;
    }
    setDownloadingSvrId(payout.id);
    try {
      const { fullJob, pdfBlob } = await buildJobSvrBlob(
        payout.job_id,
        Number(payout.amount),
        payout.notes ?? undefined
      );
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `SVR_${(fullJob.title || "Job").replace(/[^a-zA-Z0-9_-]+/g, "_")}_${fullJob.id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e?.message || "Failed to generate SVR PDF");
    } finally {
      setDownloadingSvrId(null);
    }
  };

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
              Pick a completed job to request payment. Submitting automatically generates a Site Visit Report (SVR) PDF and emails it to the admin.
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
                  if (job && !amount && (job as any).total_price) {
                    setAmount(String((job as any).total_price));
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
              <Label htmlFor="eng-amount">
                Amount {selectedJob && (selectedJob as any).currency ? `(${(selectedJob as any).currency})` : ""}{" "}
                <span className="text-destructive">*</span>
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
              <Label htmlFor="eng-desc">Site Visit &amp; Invoice Notes</Label>
              <Textarea
                id="eng-desc"
                placeholder="e.g. Work completed on site, hours worked, parts used (included in your SVR PDF)…"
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
                  Submitting &amp; Sending SVR…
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
                      <div className="flex items-center gap-3 shrink-0">
                        {p.job_id && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs gap-1"
                            disabled={downloadingSvrId === p.id}
                            onClick={() => handleDownloadSvr(p)}
                          >
                            {downloadingSvrId === p.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <FileDown className="w-3 h-3" />
                            )}
                            SVR PDF
                          </Button>
                        )}
                        <div className="text-right space-y-1">
                          <p className="text-sm font-semibold">£{Number(p.amount).toFixed(2)}</p>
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