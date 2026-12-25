import { supabase } from "@/integrations/supabase/client";

type DocKind = "invoice" | "estimate" | "receipt";

const CONFIG: Record<
  DocKind,
  { rpc: string; table: "invoices" | "estimates" | "receipts"; column: string; prefix: string }
> = {
  invoice: {
    rpc: "generate_unique_invoice_number",
    table: "invoices",
    column: "invoice_number",
    prefix: "INV",
  },
  estimate: {
    rpc: "generate_unique_estimate_number",
    table: "estimates",
    column: "estimate_number",
    prefix: "EST",
  },
  receipt: {
    rpc: "generate_unique_receipt_number",
    table: "receipts",
    column: "receipt_number",
    prefix: "REC",
  },
};

export async function getNextDocNumber(kind: DocKind): Promise<string> {
  const { rpc, table, column, prefix } = CONFIG[kind];

  // Primary: atomic Postgres RPC with advisory lock
  const { data, error } = await (supabase as any).rpc(rpc);
  if (!error && typeof data === "string" && data.trim()) {
    return data.trim();
  }

  // Fallback: query max existing sequence for the current month
  const d = new Date();
  const monthPrefix = `${prefix}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}-`;
  const { data: existing } = await (supabase as any)
    .from(table)
    .select(column)
    .like(column, `${monthPrefix}%`);

  const maxSeq = (existing ?? []).reduce((max: number, row: any) => {
    const part = String(row[column] || "").split("-")[2] || "";
    const num = /^\d+$/.test(part) ? parseInt(part, 10) : 0;
    return Math.max(max, num);
  }, 0);

  return `${monthPrefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

/** Inserts a row with a unique sequential number, retrying on Postgres unique_violation (23505). */
export async function insertWithUniqueNumber<T = any>(
  kind: DocKind,
  payload: Record<string, any>,
  maxAttempts = 3
): Promise<T> {
  const { table, column } = CONFIG[kind];
  let lastError: any = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const nextNumber = await getNextDocNumber(kind);
    const { data, error } = await (supabase as any)
      .from(table)
      .insert({ ...payload, [column]: nextNumber })
      .select()
      .single();

    if (!error && data) return data as T;
    lastError = error;
    if (error?.code !== "23505") throw error;
  }

  throw lastError || new Error(`Failed to generate a unique ${kind} number`);
}