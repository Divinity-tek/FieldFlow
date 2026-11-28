const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface SendInvoiceRequest {
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  from: string;
  subject?: string;
  body?: string;
  clientName?: string;
  invoiceNumber: string;
  fileName: string;
  pdfBase64: string;
}

/** Normalizes a string or string[] into a clean string[] (or undefined if empty). */
function normalizeRecipients(value?: string | string[]): string[] | undefined {
  if (!value) return undefined;
  const list = Array.isArray(value)
    ? value.map((v) => String(v).trim()).filter(Boolean)
    : String(value)
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

/** Escapes HTML special characters so user-edited email text cannot inject HTML/scripts. */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Converts plain-text lines/paragraphs into clean HTML <p> tags. */
function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("\n");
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
    if (!resendApiKey) {
      throw new Error("RESEND_API_KEY is not configured");
    }

    const reqBody = (await req.json()) as SendInvoiceRequest;

    const {
      to,
      cc,
      bcc,
      from,
      subject,
      body: customBody,
      clientName,
      invoiceNumber,
      fileName,
      pdfBase64,
    } = reqBody;

    const toList = normalizeRecipients(to);
    const ccList = normalizeRecipients(cc);
    const bccList = normalizeRecipients(bcc);

    if (!toList || toList.length === 0) {
      throw new Error("Client email is required");
    }
    if (!from) {
      throw new Error("Sender email is required");
    }
    if (!invoiceNumber) {
      throw new Error("Invoice number is required");
    }
    if (!fileName) {
      throw new Error("PDF file name is required");
    }
    if (!pdfBase64) {
      throw new Error("PDF data is required");
    }

    const resolvedSubject = subject?.trim() || `Invoice ${invoiceNumber}`;

    const htmlContent = customBody?.trim()
      ? textToHtml(customBody.trim())
      : `
        <p>Hello${clientName ? ` ${escapeHtml(clientName)}` : ""},</p>
        <p>Please find attached invoice <strong>${escapeHtml(invoiceNumber)}</strong>.</p>
        <p>Thank you.</p>
      `;

    const textContent = customBody?.trim()
      ? customBody.trim()
      : `Hello${clientName ? ` ${clientName}` : ""},\n\nPlease find attached invoice ${invoiceNumber}.\n\nThank you.`;

    const resendPayload: Record<string, unknown> = {
      from,
      to: toList,
      subject: resolvedSubject,
      html: htmlContent,
      text: textContent,
      attachments: [
        {
          filename: fileName,
          content: pdfBase64,
        },
      ],
    };

    if (ccList) resendPayload.cc = ccList;
    if (bccList) resendPayload.bcc = bccList;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(resendPayload),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error("Resend error:", result);
      throw new Error(result?.message || "Failed to send invoice email");
    }

    console.log(
      `Invoice ${invoiceNumber} sent successfully to ${toList.join(", ")}${
        ccList ? ` (CC: ${ccList.join(", ")})` : ""
      }${bccList ? ` (BCC: ${bccList.join(", ")})` : ""}`
    );

    return new Response(
      JSON.stringify({
        success: true,
        emailId: result?.id ?? null,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("Send invoice error:", error);

    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : "Failed to send invoice",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});