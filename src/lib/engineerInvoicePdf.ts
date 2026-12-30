import {
  generateDocPdfBlob,
  openDocPdf,
  type DocBuildInput,
} from "@/lib/financialDocs";

export interface EngineerInvoicePartner {
  id?: string | null;
  company_name?: string | null;
  contact_name?: string | null;
  email?: string | null;
  phone?: string | null;
  address_line1?: string | null;
  city?: string | null;
  region?: string | null;
  postcode?: string | null;
  country?: string | null;
  tax_number?: string | null;
}

export interface EngineerInvoicePdfInput {
  payout: {
    id: string;
    amount: number;
    status: string;
    notes?: string | null;
    created_at: string;
    paid_at?: string | null;
    currency?: string | null;
  };
  engineer: {
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    residential_address?: string | null;
    city?: string | null;
    state?: string | null;
    postcode?: string | null;
    country?: string | null;
    bank_account_name?: string | null;
    bank_iban?: string | null;
    bank_swift_bic?: string | null;
    bank_name?: string | null;
  };
  job?: {
    id?: string;
    title?: string | null;
    service_type?: string | null;
    location?: string | null;
    completed_at?: string | null;
    currency?: string | null;
  } | null;
  partner?: EngineerInvoicePartner | null;
  billToCompany?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
}

export function formatEngineerInvoiceNumber(payout: {
  id: string;
  created_at: string;
}): string {
  const d = new Date(payout.created_at);
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `ENG-INV-${ym}-${payout.id.slice(0, 6).toUpperCase()}`;
}

export function buildEngineerInvoiceDocInput(
  input: EngineerInvoicePdfInput
): DocBuildInput {
  const { payout, engineer, job, partner, billToCompany } = input;
  const currency = (payout.currency || job?.currency || "GBP").toUpperCase();
  const amount = Number(payout.amount) || 0;
  const isPaid = payout.status === "completed" || payout.status === "released";

  const engineerAddress = [
    engineer.residential_address,
    [engineer.city, engineer.state, engineer.postcode].filter(Boolean).join(", "),
    engineer.country,
  ]
    .filter(Boolean)
    .join("\n");

  const partnerAddress = partner
    ? [
        partner.contact_name ? `Attn: ${partner.contact_name}` : null,
        partner.address_line1,
        [partner.city, partner.region, partner.postcode].filter(Boolean).join(", "),
        partner.country,
        partner.tax_number ? `Tax ID: ${partner.tax_number}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const lineDescParts = [
    job?.service_type ? `Service Type: ${job.service_type}` : null,
    job?.location ? `Site: ${job.location}` : null,
    job?.completed_at
      ? `Completed: ${new Date(job.completed_at).toLocaleDateString()}`
      : null,
    payout.notes ? `Work Notes: ${payout.notes}` : null,
  ].filter(Boolean);

  return {
    kind: "invoice",
    number: formatEngineerInvoiceNumber(payout),
    status: isPaid ? "paid" : payout.status,
    title: job?.title ? `Field Service Payout — ${job.title}` : "Engineer Service Invoice",
    currency,
    issued_at: payout.created_at,
    paid_at: isPaid ? payout.paid_at || payout.created_at : null,
    subtotal: amount,
    discount_percent: 0,
    discount_amount: 0,
    tax_mode: "single",
    tax_rate: 0,
    tax_amount: 0,
    total: amount,
    amount_paid: isPaid ? amount : 0,
    balance_due: isPaid ? 0 : amount,
    from: {
      name: engineer.full_name || "Field Engineer",
      email: engineer.email || undefined,
      phone: engineer.phone || undefined,
      address: engineerAddress || undefined,
    },
    to: partner
      ? {
          name: partner.company_name || billToCompany?.name || "FieldFlow Operations",
          email: partner.email || billToCompany?.email || undefined,
          phone: partner.phone || billToCompany?.phone || undefined,
          address: partnerAddress || billToCompany?.address || undefined,
        }
      : {
          name: billToCompany?.name || "FieldFlow Operations",
          email: billToCompany?.email || undefined,
          phone: billToCompany?.phone || undefined,
          address: billToCompany?.address || undefined,
        },
    lineItems: [
      {
        name: job?.title || "Field Engineering Services",
        description:
          lineDescParts.join(" | ") || "Completed field engineering assignment",
        service_date: job?.completed_at
          ? job.completed_at.slice(0, 10)
          : payout.created_at.slice(0, 10),
        quantity: 1,
        unit_price: amount,
        total: amount,
      },
    ],
    notes: payout.notes || undefined,
    payment_terms: "Payable upon admin verification of Site Visit Report (SVR).",
    payment_details:
      engineer.bank_account_name ||
      engineer.bank_iban ||
      engineer.bank_swift_bic ||
      engineer.bank_name
        ? {
            account_name: engineer.bank_account_name || null,
            iban: engineer.bank_iban || null,
            swift_bic: engineer.bank_swift_bic || null,
            bank_name_address: engineer.bank_name || null,
          }
        : null,
  };
}

export async function generateEngineerInvoicePdfBlob(
  input: EngineerInvoicePdfInput
): Promise<Blob> {
  return generateDocPdfBlob(buildEngineerInvoiceDocInput(input));
}

export async function openEngineerInvoicePdf(
  input: EngineerInvoicePdfInput
): Promise<boolean> {
  return openDocPdf(buildEngineerInvoiceDocInput(input));
}