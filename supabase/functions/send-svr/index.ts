const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const adminEmail = Deno.env.get("ADMIN_EMAIL"); // Set via: supabase secrets set ADMIN_EMAIL=admin@yourdomain.com
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "noreply@yourdomain.com";

    if (!resendApiKey) throw new Error("RESEND_API_KEY is not configured");

    const {
      to,
      engineerName,
      jobTitle,
      jobId,
      amount,
      currency = "GBP",
      fileName,
      pdfBase64,
    } = await req.json();

    const recipient = to || adminEmail;
    if (!recipient) throw new Error("Admin recipient email is not configured");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: Array.isArray(recipient) ? recipient : [recipient],
        subject: `SVR & Invoice Approval Request — ${jobTitle} (${engineerName})`,
        html: `
          <p>Hello Admin,</p>
          <p><strong>${engineerName}</strong> has submitted an invoice for approval on job <strong>${jobTitle}</strong> (<code>${jobId}</code>).</p>
          <p><strong>Requested Amount:</strong> ${currency} ${Number(amount).toFixed(2)}</p>
          <p>The complete <strong>Site Visit Report (SVR)</strong> with all job details and timestamps is attached as a PDF.</p>
        `,
        attachments: [{ filename: fileName, content: pdfBase64 }],
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data?.message || "Failed to send SVR email");

    return new Response(JSON.stringify({ success: true, emailId: data?.id ?? null }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err instanceof Error ? err.message : "Error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});