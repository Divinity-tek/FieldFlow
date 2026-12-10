const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface AttachmentPayload {
  filename: string;
  content: string;
}

interface SendSvrRequest {
  to?: string | string[];
  engineerName: string;
  engineerEmail?: string;
  jobTitle: string;
  jobId: string;
  invoiceNumber?: string;
  amount: number;
  currency?: string;
  fileName?: string;
  pdfBase64?: string;
  attachments?: AttachmentPayload[];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const adminEmail = Deno.env.get("ADMIN_EMAIL");
    const fromEmail =
      Deno.env.get("RESEND_FROM_EMAIL") || "FieldFlow <noreply@yourdomain.com>";

    if (!resendApiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const payload = (await req.json()) as SendSvrRequest;
    const {
      to,
      engineerName,
      engineerEmail,
      jobTitle,
      jobId,
      invoiceNumber,
      amount,
      currency = "GBP",
      fileName,
      pdfBase64,
      attachments,
    } = payload;

    const recipient = to || adminEmail;
    if (!recipient) {
      throw new Error("Admin recipient email is not configured");
    }

    // Support both the new `attachments` array and legacy single `fileName` + `pdfBase64`
    const resolvedAttachments: AttachmentPayload[] =
      Array.isArray(attachments) && attachments.length > 0
        ? attachments.filter((a) => a?.filename && a?.content)
        : fileName && pdfBase64
        ? [{ filename: fileName, content: pdfBase64 }]
        : [];

    if (resolvedAttachments.length === 0) {
      throw new Error("At least one PDF attachment is required");
    }

    const safeEngName = escapeHtml(engineerName || "Engineer");
    const safeEngEmail = engineerEmail ? ` (${escapeHtml(engineerEmail)})` : "";
    const safeJobTitle = escapeHtml(jobTitle || "Untitled Job");
    const safeJobId = escapeHtml(jobId || "");
    const safeInvNum = invoiceNumber ? escapeHtml(invoiceNumber) : null;
    const safeCurrency = escapeHtml(currency);
    const formattedAmount = Number(amount || 0).toFixed(2);

    const subject = safeInvNum
      ? `Invoice ${safeInvNum} & SVR Approval Request — ${jobTitle} (${engineerName})`
      : `SVR & Invoice Approval Request — ${jobTitle} (${engineerName})`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: Array.isArray(recipient) ? recipient : [recipient],
        subject,
        html: `
          <p>Hello Admin,</p>
          <p><strong>${safeEngName}</strong>${safeEngEmail} has submitted a payout invoice for approval on job <strong>${safeJobTitle}</strong> (<code>${safeJobId}</code>).</p>
          <ul>
            ${safeInvNum ? `<li><strong>Invoice Number:</strong> ${safeInvNum}</li>` : ""}
            <li><strong>Requested Amount:</strong> ${safeCurrency} ${formattedAmount}</li>
          </ul>
          <p>Both the <strong>Engineer Invoice PDF</strong> and the <strong>Site Visit Report (SVR) PDF</strong> with full job timestamps are attached for your review.</p>
        `,
        attachments: resolvedAttachments,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.message || "Failed to send SVR & Invoice email");
    }

    return new Response(
      JSON.stringify({ success: true, emailId: data?.id ?? null }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : "Error sending email",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});