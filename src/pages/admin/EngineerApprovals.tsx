import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import AppLayout from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  DollarSign,
  MapPin,
  FileText,
  ExternalLink,
  Eye,
  Send,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

type EngineerApplication = {
  id: string;
  user_id: string;
  email: string | null;
  specialty: string;
  skills: string[];
  hourly_rate: number | null;
  location: string | null;
  application_status: "pending" | "approved" | "rejected";
  application_review_note: string | null;
  application_reviewed_at: string | null;
  application_submitted_at: string | null;
  // Document & NDA fields
  certification: string | null;
  certifications: string[] | null;
  id_type: string | null;
  id_document_front_name: string | null;
  id_document_front_data: string | null;
  id_document_back_name: string | null;
  id_document_back_data: string | null;
  nda_signed: boolean | null;
  nda_signed_at: string | null;
};

/** Ensures raw base64 strings get a valid data URI prefix and detects PDFs. */
function resolveDocumentSrc(data: string | null, fileName?: string | null) {
  if (!data) return null;
  if (data.startsWith("data:") || data.startsWith("http://") || data.startsWith("https://")) {
    return data;
  }
  const isPdf =
    fileName?.toLowerCase().endsWith(".pdf") || data.startsWith("JVBERi0");
  const mime = isPdf ? "application/pdf" : "image/jpeg";
  return `data:${mime};base64,${data}`;
}

function isPdfDocument(src: string | null, fileName?: string | null) {
  if (!src) return false;
  return (
    src.startsWith("data:application/pdf") ||
    fileName?.toLowerCase().endsWith(".pdf") === true
  );
}

const statusBadge = (s: string) => {
  if (s === "approved")
    return (
      <Badge className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-0">
        <CheckCircle2 className="w-3 h-3" /> Approved
      </Badge>
    );
  if (s === "rejected")
    return (
      <Badge variant="destructive" className="gap-1">
        <XCircle className="w-3 h-3" /> Rejected
      </Badge>
    );
  return (
    <Badge variant="secondary" className="gap-1">
      <Clock className="w-3 h-3" /> Pending
    </Badge>
  );
};

function DocumentPreviewCard({
  label,
  fileName,
  data,
}: {
  label: string;
  fileName: string | null;
  data: string | null;
}) {
  const src = resolveDocumentSrc(data, fileName);
  const isPdf = isPdfDocument(src, fileName);

  return (
    <div className="rounded-md border border-border bg-background p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground truncate">
          {label} {fileName ? `(${fileName})` : ""}
        </span>
        {src && (
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            download={fileName || `${label.toLowerCase().replace(/\s+/g, "-")}`}
            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline shrink-0"
          >
            Open <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {!src ? (
        <div className="h-36 rounded bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">
          No document uploaded
        </div>
      ) : isPdf ? (
        <div className="h-36 rounded bg-muted/40 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
          <FileText className="w-8 h-8 opacity-60" />
          <span>PDF Document</span>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline"
          >
            Click to view PDF
          </a>
        </div>
      ) : (
        <a href={src} target="_blank" rel="noopener noreferrer" className="block group">
          <img
            src={src}
            alt={fileName || label}
            className="w-full h-44 object-contain rounded bg-muted/30 border border-border/50 transition group-hover:opacity-90"
          />
        </a>
      )}
    </div>
  );
}

export default function EngineerApprovals() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"pending" | "approved" | "rejected">("pending");
  const [reviewing, setReviewing] = useState<EngineerApplication | null>(null);
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");
  const [note, setNote] = useState("");
  const [documentsReviewed, setDocumentsReviewed] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const { data: applications = [], isLoading } = useQuery({
    queryKey: ["admin-engineer-approvals", tab],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("engineers")
        .select(
          [
            "id",
            "user_id",
            "email",
            "specialty",
            "skills",
            "hourly_rate",
            "location",
            "application_status",
            "application_review_note",
            "application_reviewed_at",
            "application_submitted_at",
            "certification",
            "certifications",
            "id_type",
            "id_document_front_name",
            "id_document_front_data",
            "id_document_back_name",
            "id_document_back_data",
            "nda_signed",
            "nda_signed_at",
          ].join(",")
        )
        .eq("application_status", tab)
        .order("application_submitted_at", { ascending: false, nullsFirst: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as EngineerApplication[];
    },
  });

  const userIds = useMemo(() => applications.map((a) => a.user_id), [applications]);
  const { data: profilesMap = {} } = useQuery({
    queryKey: ["admin-engineer-approvals-profiles", userIds.join(",")],
    queryFn: async () => {
      if (!userIds.length) return {};
      const { data } = await supabase
        .from("profiles")
        .select("user_id,full_name,email")
        .in("user_id", userIds);
      const map: Record<string, { full_name: string | null; email: string | null }> = {};
      (data ?? []).forEach((p: any) => {
        map[p.user_id] = { full_name: p.full_name, email: p.email };
      });
      return map;
    },
    enabled: userIds.length > 0,
  });

  const counts = useQuery({
    queryKey: ["admin-engineer-approvals-counts"],
    queryFn: async () => {
      const r: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
      for (const s of ["pending", "approved", "rejected"] as const) {
        const { count } = await supabase
          .from("engineers")
          .select("id", { count: "exact", head: true })
          .eq("application_status", s);
        r[s] = count ?? 0;
      }
      return r;
    },
  });

  const reviewMutation = useMutation({
    mutationFn: async () => {
      if (!reviewing) return;
      if (decision === "approved" && !documentsReviewed) {
        throw new Error("Please review the engineer's documents before approval");
      }
      if (decision === "rejected" && note.trim().length < 5) {
        throw new Error("Please add a note explaining the rejection (min 5 chars)");
      }

      const trimmedNote = note.trim() || null;

      const { data, error } = await supabase
        .from("engineers")
        .update({
          application_status: decision,
          application_review_note: trimmedNote,
          application_reviewed_by: user?.id ?? null,
          application_reviewed_at: new Date().toISOString(),
          documents_reviewed: decision === "approved" ? documentsReviewed : false,
          is_available: decision === "approved" ? true : false,
        } as any)
        .eq("id", reviewing.id)
        .select("id, application_status")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        throw new Error(
          "Update was blocked (0 rows changed). This usually means your account's role isn't covered by the engineers UPDATE policy — confirm you're signed in as an admin and that the latest migrations are applied."
        );
      }

      // Send notification email for both approved and rejected decisions
      const prof = profilesMap[reviewing.user_id];
      const recipientEmail = prof?.email ?? reviewing.email;

      if (recipientEmail) {
        try {
          const { data: mailRes, error: mailErr } = await supabase.functions.invoke(
            "send-engineer-approval",
            {
              body: {
                to: recipientEmail,
                engineerName: prof?.full_name ?? "Engineer",
                decision,
                note: trimmedNote ?? undefined,
                loginUrl:
                  decision === "approved"
                    ? `${window.location.origin}/auth`
                    : undefined,
              },
            }
          );

          if (mailErr || !mailRes?.success) {
            throw new Error(mailErr?.message || mailRes?.error || "Email failed");
          }

          return { emailSent: true, recipient: recipientEmail };
        } catch (mailError) {
          console.error(`Failed to send ${decision} email:`, mailError);
          return {
            emailSent: false,
            emailError:
              mailError instanceof Error ? mailError.message : "Email dispatch failed",
          };
        }
      }

      return { emailSent: false, skipped: true };
    },
    onSuccess: (result) => {
      if (result?.emailSent) {
        toast.success(`Application ${decision} — email sent to ${result.recipient}`);
      } else if (result?.emailError) {
        toast.warning(
          `Application ${decision}, but notification email failed: ${result.emailError}`
        );
      } else {
        toast.success(`Application ${decision}`);
      }

      queryClient.invalidateQueries({ queryKey: ["admin-engineer-approvals"] });
      queryClient.invalidateQueries({ queryKey: ["admin-engineer-approvals-counts"] });
      setReviewing(null);
      setNote("");
      setDocumentsReviewed(false);
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to save review"),
  });

  const resendDecisionEmailMutation = useMutation({
    mutationFn: async (app: EngineerApplication) => {
      if (app.application_status !== "approved" && app.application_status !== "rejected") {
        throw new Error("Decision email can only be sent for approved or rejected applications");
      }

      const prof = profilesMap[app.user_id];
      const recipientEmail = prof?.email ?? app.email;

      if (!recipientEmail) {
        throw new Error("No email address found for this engineer");
      }

      setResendingId(app.id);

      const { data: mailRes, error: mailErr } = await supabase.functions.invoke(
        "send-engineer-approval",
        {
          body: {
            to: recipientEmail,
            engineerName: prof?.full_name ?? "Engineer",
            decision: app.application_status,
            note: app.application_review_note?.trim() || undefined,
            loginUrl:
              app.application_status === "approved"
                ? `${window.location.origin}/auth`
                : undefined,
          },
        }
      );

      if (mailErr || !mailRes?.success) {
        throw new Error(mailErr?.message || mailRes?.error || "Failed to resend email");
      }

      return recipientEmail;
    },
    onSuccess: (recipientEmail) => {
      toast.success(`Decision email resent to ${recipientEmail}`);
    },
    onError: (e: any) => {
      toast.error(e?.message ?? "Failed to resend decision email");
    },
    onSettled: () => {
      setResendingId(null);
    },
  });

  const openReview = (a: EngineerApplication, d: "approved" | "rejected") => {
    setReviewing(a);
    setDecision(d);
    setDocumentsReviewed(false);
    setNote(a.application_review_note ?? "");
  };

  return (
    <AppLayout title="Engineer Approvals" subtitle="Review new engineer applications">
      <div className="space-y-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList>
            <TabsTrigger value="pending" className="gap-2">
              <Clock className="w-3.5 h-3.5" /> Pending
              <Badge variant="secondary" className="ml-1">{counts.data?.pending ?? 0}</Badge>
            </TabsTrigger>
            <TabsTrigger value="approved" className="gap-2">
              <CheckCircle2 className="w-3.5 h-3.5" /> Approved
              <Badge variant="secondary" className="ml-1">{counts.data?.approved ?? 0}</Badge>
            </TabsTrigger>
            <TabsTrigger value="rejected" className="gap-2">
              <XCircle className="w-3.5 h-3.5" /> Rejected
              <Badge variant="secondary" className="ml-1">{counts.data?.rejected ?? 0}</Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value={tab} className="mt-4 space-y-4">
            {isLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading…
              </div>
            )}
            {!isLoading && applications.length === 0 && (
              <Card>
                <CardContent className="p-10 text-center text-sm text-muted-foreground">
                  <ShieldCheck className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  No {tab} applications.
                </CardContent>
              </Card>
            )}
            {applications.map((a) => {
              const prof = profilesMap[a.user_id];
              const hasDocs = Boolean(a.id_document_front_data || a.id_document_back_data);

              return (
                <Card key={a.id}>
                  <CardHeader className="pb-2 flex-row items-start justify-between gap-2 space-y-0">
                    <div>
                      <CardTitle className="text-base">{prof?.full_name ?? "Unnamed engineer"}</CardTitle>
                      <p className="text-xs text-muted-foreground">{prof?.email ?? "—"}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {a.application_submitted_at
                          ? `Submitted ${formatDistanceToNow(new Date(a.application_submitted_at), { addSuffix: true })}`
                          : "Not submitted yet"}
                        {a.application_reviewed_at &&
                          ` · reviewed ${formatDistanceToNow(new Date(a.application_reviewed_at), { addSuffix: true })}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.nda_signed && (
                        <Badge variant="outline" className="text-[11px] text-emerald-600 border-emerald-500/30">
                          NDA Signed
                        </Badge>
                      )}
                      {statusBadge(a.application_status)}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <Badge variant="outline">{a.specialty}</Badge>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <DollarSign className="w-3.5 h-3.5" /> {a.hourly_rate ?? "—"}/hr
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <MapPin className="w-3.5 h-3.5" /> {a.location ?? "—"}
                      </span>
                      {a.id_type && (
                        <Badge variant="secondary" className="text-[11px] capitalize">
                          ID: {a.id_type.replace(/_/g, " ")}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {(a.skills ?? []).map((s) => (
                        <Badge key={s} variant="secondary" className="text-[11px]">{s}</Badge>
                      ))}
                    </div>

                    {a.application_review_note && (
                      <div className="rounded-md border border-border p-2.5 bg-muted/30 text-xs">
                        <span className="font-semibold text-foreground">Admin note: </span>
                        <span className="text-muted-foreground">{a.application_review_note}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 justify-end">
                      {(a.application_status === "approved" || a.application_status === "rejected") && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="gap-1.5"
                          disabled={resendingId === a.id}
                          onClick={() => resendDecisionEmailMutation.mutate(a)}
                        >
                          {resendingId === a.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          {resendingId === a.id ? "Sending…" : "Resend Decision Email"}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1"
                        onClick={() => openReview(a, "approved")}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {hasDocs ? "Inspect Documents" : "No Documents"}
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1" onClick={() => openReview(a, "rejected")}>
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </Button>
                      <Button size="sm" className="gap-1" onClick={() => openReview(a, "approved")}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!reviewing} onOpenChange={(v) => { if (!v) setReviewing(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {decision === "approved" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <XCircle className="w-4 h-4 text-destructive" />
              )}
              {decision === "approved" ? "Approve application" : "Reject application"}
            </DialogTitle>
            <DialogDescription>
              {profilesMap[reviewing?.user_id ?? ""]?.full_name ?? "Engineer"}
              {decision === "rejected" && " — please explain so they know what to fix."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Verification Metadata & ID Images */}
            <div className="rounded-md border border-border bg-muted/25 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-foreground block">
                    Submitted Documents & NDA
                  </span>
                  <span className="text-[11px] text-muted-foreground block">
                    ID Type:{" "}
                    <strong className="text-foreground capitalize">
                      {reviewing?.id_type?.replace(/_/g, " ") || "Not specified"}
                    </strong>
                    {" · "}
                    NDA:{" "}
                    <strong className={reviewing?.nda_signed ? "text-emerald-600" : "text-destructive"}>
                      {reviewing?.nda_signed
                        ? `Signed${
                            reviewing.nda_signed_at
                              ? ` on ${format(new Date(reviewing.nda_signed_at), "PPp")}`
                              : ""
                          }`
                        : "Not signed"}
                    </strong>
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={documentsReviewed}
                    onChange={(e) => setDocumentsReviewed(e.target.checked)}
                    disabled={decision === "rejected"}
                  />
                  Documents reviewed
                </label>
              </div>

              {(reviewing?.certification || (reviewing?.certifications?.length ?? 0) > 0) && (
                <div className="text-xs text-muted-foreground border-t border-border/60 pt-2">
                  <span className="font-medium text-foreground">Certifications: </span>
                  {reviewing?.certifications?.length
                    ? reviewing.certifications.join(", ")
                    : reviewing?.certification}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <DocumentPreviewCard
                  label="ID Front"
                  fileName={reviewing?.id_document_front_name ?? null}
                  data={reviewing?.id_document_front_data ?? null}
                />
                <DocumentPreviewCard
                  label="ID Back"
                  fileName={reviewing?.id_document_back_name ?? null}
                  data={reviewing?.id_document_back_data ?? null}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Admin note {decision === "rejected" ? "(required)" : "(optional)"}
              </label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder={
                  decision === "approved"
                    ? "Welcome aboard!"
                    : "Please add more detail to your skills / service area."
                }
              />
              <p className="text-[11px] text-muted-foreground text-right">{note.length}/500</p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewing(null)} disabled={reviewMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant={decision === "rejected" ? "destructive" : "default"}
              onClick={() => reviewMutation.mutate()}
              disabled={reviewMutation.isPending}
            >
              {reviewMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : decision === "approved" ? (
                "Approve"
              ) : (
                "Reject"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}