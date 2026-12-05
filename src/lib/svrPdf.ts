import jsPDF from "jspdf";
import { format } from "date-fns";

export interface SvrPdfInput {
  job: Record<string, any>;
  clientName?: string;
  customerContactName?: string;
  engineerName?: string;
  engineerEmail?: string;
  invoiceAmount?: number;
  currency?: string;
  engineerNotes?: string;
}

const fmtTs = (ts?: string | null) =>
  ts ? format(new Date(ts), "dd MMM yyyy, HH:mm:ss") : "—";

export function generateSvrPdfBlob(input: SvrPdfInput): Blob {
  const {
    job,
    clientName = "—",
    customerContactName,
    engineerName = "—",
    engineerNotes,
  } = input;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = 48;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - margin) {
      doc.addPage();
      y = 48;
    }
  };

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("SITE VISIT REPORT (SVR)", margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(
    `Job ID: ${job.id}  |  Generated: ${format(new Date(), "dd MMM yyyy, HH:mm")}`,
    margin,
    y
  );
  doc.setTextColor(0);
  y += 16;

  doc.setDrawColor(210);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Section 1: Job & Engineer Summary
  const addRow = (label: string, value: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    const wrapped = doc.splitTextToSize(value || "—", pageWidth - margin * 2 - 130);
    const rowHeight = Math.max(18, wrapped.length * 14);
    ensureSpace(rowHeight);
    doc.text(`${label}:`, margin, y);
    doc.setFont("helvetica", "normal");
    doc.text(wrapped, margin + 130, y);
    y += rowHeight;
  };

  addRow("Job Title", job.title || "Untitled Job");
  addRow("Service Type", job.service_type || "—");
  addRow("Client", clientName);
  addRow("Site Location", job.location || "—");
  addRow(
    "Priority / Status",
    `${String(job.priority || "—").toUpperCase()} / ${String(job.status || "—")
      .replace(/_/g, " ")
      .toUpperCase()}`
  );
  addRow("Engineer", engineerName);

  y += 8;
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Section 2: Activity & Job Timestamps
  ensureSpace(24);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Job Lifecycle & Activity Timestamps", margin, y);
  y += 18;

  const timestamps = [
    ["Created At", fmtTs(job.created_at)],
    ["Scheduled At", fmtTs(job.scheduled_at)],
    ["Assigned At", fmtTs(job.assigned_at)],
    ["Accepted At", fmtTs(job.accepted_at)],
    ["Arrived On Site", fmtTs(job.arrived_at)],
    ["Work Started At", fmtTs(job.started_at)],
    ["Completed At", fmtTs(job.completed_at)],
    ["Last Updated", fmtTs(job.updated_at)],
  ];

  timestamps.forEach(([label, val]) => addRow(label, val));

  y += 8;
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Section 3: Job Description & Engineer Notes
  if (job.description) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const descLines = doc.splitTextToSize(job.description, pageWidth - margin * 2);
    ensureSpace(20 + descLines.length * 14);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Scope / Description", margin, y);
    y += 15;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(descLines, margin, y);
    y += descLines.length * 14 + 14;
  }

  if (engineerNotes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const noteLines = doc.splitTextToSize(engineerNotes, pageWidth - margin * 2);
    ensureSpace(20 + noteLines.length * 14);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Engineer Visit Notes", margin, y);
    y += 15;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 14 + 14;
  }

  // Section 4: Signatures Block (Engineer & Customer)
  const sigBlockHeight = 115;
  ensureSpace(sigBlockHeight + 20);

  // Push signatures toward bottom of the current page if there is plenty of space left
  const minSigY = pageHeight - margin - sigBlockHeight;
  if (y + 24 < minSigY) {
    y = minSigY;
  } else {
    y += 18;
  }

  doc.setDrawColor(210);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Sign-off & Authorization", margin, y);
  y += 38;

  const colGap = 40;
  const colWidth = (pageWidth - margin * 2 - colGap) / 2;
  const leftX = margin;
  const rightX = margin + colWidth + colGap;

  // Signature lines
  doc.setDrawColor(120);
  doc.line(leftX, y, leftX + colWidth, y);
  doc.line(rightX, y, rightX + colWidth, y);
  y += 14;

  // Engineer Column
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Engineer Signature", leftX, y);
  doc.text("Customer Signature", rightX, y);
  y += 15;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Name: ${engineerName || "—"}`, leftX, y);
  doc.text(`Name: ${customerContactName || clientName || "—"}`, rightX, y);
  y += 15;

  doc.setTextColor(100);
  doc.setFontSize(9);
  doc.text("Date: ________________________", leftX, y);
  doc.text("Date: ________________________", rightX, y);
  doc.setTextColor(0);

  return doc.output("blob");
}