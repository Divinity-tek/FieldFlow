const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface ApprovalEmailRequest {
  to: string;
  engineerName?: string;
  decision: "approved" | "rejected";
  note?: string;
  loginUrl?: string;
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
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail =
      Deno.env.get("RESEND_FROM_EMAIL") || "FieldFlow <noreply@yourdomain.com>";

    if (!resendApiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const { to, engineerName, decision, note, loginUrl } =
      (await req.json()) as ApprovalEmailRequest;

    if (!to) throw new Error("Recipient email is required");
    if (decision !== "approved" && decision !== "rejected") {
      throw new Error("Invalid decision");
    }

    const name = escapeHtml(engineerName?.trim() || "Engineer");
    const safeNote = note?.trim() ? escapeHtml(note.trim()) : "";
    const safeLoginUrl = loginUrl?.trim() ? escapeHtml(loginUrl.trim()) : "";

    const isApproved = decision === "approved";
    const subject = isApproved
      ? "Your Engineer Application Has Been Approved!"
      : "Update on Your Engineer Application";

    const html = isApproved
      ? `
        <p>Hi ${name},</p>
        <p>Great news — your engineer application has been <strong>approved</strong>! Your account is now active and you can sign in to view and accept jobs.</p>
        ${safeNote ? `<p><strong>Admin note:</strong> ${safeNote}</p>` : ""}
        ${
          safeLoginUrl
            ? `<p><a href="${safeLoginUrl}" style="display:inline-block;padding:10px 18px;background:#111827;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Sign In to Your Account</a></p>`
            : ""
        }
        <p>Welcome aboard!</p>
      `
      : `
        <p>Hi ${name},</p>
        <p>Thank you for applying to join our engineering network. After reviewing your submission, we were unable to approve your application at this time.</p>
        ${safeNote ? `<p><strong>Reason / Feedback:</strong> ${safeNote}</p>` : ""}
        <p>Please update your details or reach out to support if you have any questions.</p>
      `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to.trim()],
        subject,
        html,
      }),
    });

    const result = await res.json();
    if (!res.ok) {
      console.error("Resend error:", result);
      throw new Error(result?.message || "Failed to send email");
    }

    return new Response(
      JSON.stringify({ success: true, emailId: result?.id ?? null }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("send-engineer-approval error:", err);
    return new Response(
      JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : "Failed to send email",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});