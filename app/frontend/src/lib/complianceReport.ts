/**
 * MOCI Compliance & Team Performance Report PDF generators.
 *
 * This module exposes three generators consumed by the Firm Admin dashboard:
 *   1. `generateComplianceReportPDF`              — Firm-wide compliance report
 *   2. `generateMemberComplianceReportPDF`        — Individual member report
 *   3. `generateTeamPerformanceReportPDF`         — Team performance report
 *
 * All three share the same InvoiceIQ brand styling (navy #1B2A4A headings,
 * gold #C9A84C accents) via the `drawPdfHeader` / `drawPdfFooter` helpers so
 * the three PDFs stay visually consistent.
 */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// ── Brand colors ──────────────────────────────────────────────────────────
const NAVY: [number, number, number] = [27, 42, 74];
const GOLD: [number, number, number] = [201, 168, 76];
const DARK_TEXT: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [107, 114, 128];

// ── Shared constants ──────────────────────────────────────────────────────
/** Shared disclaimer used on both firm-wide and individual compliance reports. */
export const COMPLIANCE_DISCLAIMER =
  'MOCI registration number is not verified against official registry. ' +
  'This report is generated based on AI extraction and should be reviewed ' +
  'by a qualified professional.';

// ── Firm-wide report types ────────────────────────────────────────────────
export interface ComplianceReportUserRow {
  user_id: string;
  name: string;
  email: string | null;
  invoices_count: number;
  avg_moci: number | null;
}

export interface ComplianceReportFailingCheck {
  check_id: number;
  check_name: string;
  failure_count: number;
  failure_rate: number; // 0..1
}

export interface ComplianceReportData {
  firm_name: string;
  report_month: string; // "YYYY-MM"
  overall_avg_moci: number | null;
  total_invoices_this_month: number;
  per_user: ComplianceReportUserRow[];
  failing_checks_ranked: ComplianceReportFailingCheck[];
}

// ── Individual member report types ────────────────────────────────────────
export interface MemberReportInvoiceRow {
  invoice_number: string | null;
  vendor_name: string | null;
  date: string | null;
  moci_score: number | null;
  confidence_score: number | null;
  status: string | null;
}

export interface MemberReportInfo {
  user_id: string;
  name: string;
  email: string | null;
  role: string | null;
}

export interface MemberComplianceReportData {
  firm_name: string;
  report_month: string; // "YYYY-MM"
  member: MemberReportInfo;
  avg_moci_this_month: number | null;
  invoices_count_this_month: number;
  invoices: MemberReportInvoiceRow[];
  failing_checks_ranked: ComplianceReportFailingCheck[];
}

// ── Team performance report types ─────────────────────────────────────────
export interface TeamPerformanceMemberRow {
  user_id: string;
  name: string;
  role: string | null;
  invoices_this_month: number;
  invoices_last_month: number;
  monthly_limit: number | null;
  usage_against_limit: number | null; // 0..1, null when unlimited
  avg_confidence_this_month: number | null; // 0..1
  active_days_this_month: number;
  last_active_at: string | null; // ISO
}

export interface TeamPerformanceReportData {
  firm_name: string;
  report_month: string;
  members: TeamPerformanceMemberRow[];
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Convert "YYYY-MM" into a human label like "April 2026". */
const formatReportMonth = (ym: string): string => {
  try {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    const d = new Date(Date.UTC(y, m - 1, 1));
    return d.toLocaleString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return ym;
  }
};

/** Sanitize a string for use in a filename. */
const sanitizeForFilename = (name: string): string =>
  name
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'Firm';

const formatMoci = (v: number | null): string =>
  v == null ? '—/10' : `${v.toFixed(1)}/10`;

/** Format a 0..1 confidence value as an integer percentage string. */
const formatConfidencePct = (v: number | null): string =>
  v == null ? '—' : `${Math.round(v * 100)}%`;

/** Format an absolute date to `Apr 25, 2026` style. */
const formatAbsoluteDate = (iso: string | null): string => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

/**
 * Draw the shared PDF header (gold strip + firm name + subtitle + month
 * line + navy divider) and return the Y coordinate where body content may
 * begin.
 */
function drawPdfHeader(
  doc: jsPDF,
  opts: {
    firmName: string;
    subtitle: string;
    reportMonth: string; // "YYYY-MM"
  },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;

  // Gold accent strip along the top of the page
  doc.setFillColor(...GOLD);
  doc.rect(0, 0, pageWidth, 6, 'F');

  // Firm name (large, navy, bold)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...NAVY);
  doc.text(opts.firmName, marginX, 50);

  // Subtitle in gold
  doc.setFontSize(13);
  doc.setTextColor(...GOLD);
  doc.text(opts.subtitle, marginX, 72);

  // Report month, muted
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...MUTED);
  doc.text(formatReportMonth(opts.reportMonth), marginX, 90);

  // Thin navy divider
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(marginX, 100, pageWidth - marginX, 100);

  return 120; // body start Y
}

/**
 * Draw footer on every page: brand mark at bottom-left, page numbers at
 * bottom-right. Optionally renders the shared disclaimer on the last page
 * right above the footer line.
 */
function drawPdfFooter(
  doc: jsPDF,
  opts: {
    brandMark: string;
    disclaimer?: string;
  },
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;
  const totalPages = doc.getNumberOfPages();

  if (opts.disclaimer) {
    doc.setPage(totalPages);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const wrapped = doc.splitTextToSize(
      opts.disclaimer,
      pageWidth - marginX * 2,
    );
    doc.text(wrapped, marginX, pageHeight - 50);
  }

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const footer = `Page ${i} of ${totalPages}`;
    const w = doc.getTextWidth(footer);
    doc.text(footer, pageWidth - marginX - w, pageHeight - 20);
    doc.setTextColor(...NAVY);
    doc.text(opts.brandMark, marginX, pageHeight - 20);
  }
}

/** Shared autotable styles reused across all three reports. */
const sharedTableStyles = {
  styles: {
    font: 'helvetica' as const,
    fontSize: 9,
    textColor: DARK_TEXT,
    cellPadding: 6,
    lineColor: [229, 231, 235] as [number, number, number],
    lineWidth: 0.4,
  },
  headStyles: {
    fillColor: GOLD,
    textColor: NAVY,
    fontStyle: 'bold' as const,
    fontSize: 10,
    halign: 'left' as const,
  },
  alternateRowStyles: {
    fillColor: [249, 250, 251] as [number, number, number],
  },
};

/** Draw a navy card with a gold left-edge accent and a big centered label. */
function drawAvgMociCard(
  doc: jsPDF,
  opts: {
    top: number;
    marginX: number;
    label: string;
    value: string;
    rightLabel?: string;
  },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const cardHeight = 70;

  doc.setFillColor(...NAVY);
  doc.rect(opts.marginX, opts.top, pageWidth - opts.marginX * 2, cardHeight, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(opts.marginX, opts.top, 5, cardHeight, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(opts.label, opts.marginX + 20, opts.top + 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...GOLD);
  doc.text(opts.value, opts.marginX + 20, opts.top + 55);

  if (opts.rightLabel) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    const w = doc.getTextWidth(opts.rightLabel);
    doc.text(opts.rightLabel, pageWidth - opts.marginX - 20 - w, opts.top + 55);
  }

  return opts.top + cardHeight;
}

/** Read the Y coordinate where the previous autoTable ended. */
const getLastAutoTableY = (doc: jsPDF): number =>
  (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
    ?.finalY ?? 0;

// ─────────────────────────────────────────────────────────────────────────
// 1. Firm-wide Compliance Report
// ─────────────────────────────────────────────────────────────────────────

/**
 * Generate and trigger a download of the firm-wide compliance report PDF.
 * Filename: `{FirmName}_Compliance_Report_{YYYY-MM}.pdf`.
 */
export function generateComplianceReportPDF(data: ComplianceReportData): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;

  drawPdfHeader(doc, {
    firmName: data.firm_name,
    subtitle: 'Compliance Report',
    reportMonth: data.report_month,
  });

  // Overall firm avg MOCI card
  const rightLabel = `${data.total_invoices_this_month} invoice${
    data.total_invoices_this_month === 1 ? '' : 's'
  } this month`;
  const cardBottom = drawAvgMociCard(doc, {
    top: 120,
    marginX,
    label: 'Overall Firm Avg MOCI Compliance',
    value: formatMoci(data.overall_avg_moci),
    rightLabel,
  });

  // Section 1: Per-user compliance averages
  const perUserStartY = cardBottom + 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Per-User Compliance Averages', marginX, perUserStartY);

  const perUserBody = data.per_user.length
    ? data.per_user.map((row) => [
        row.name || '—',
        row.email || '—',
        String(row.invoices_count),
        formatMoci(row.avg_moci),
      ])
    : [['No team members found.', '', '', '']];

  autoTable(doc, {
    startY: perUserStartY + 10,
    head: [['Member Name', 'Email', 'Invoices This Month', 'Avg MOCI Score']],
    body: perUserBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { cellWidth: 140 },
      1: { cellWidth: 180 },
      2: { halign: 'center', cellWidth: 95 },
      3: { halign: 'center', fontStyle: 'bold', textColor: NAVY },
    },
  });

  // Section 2: Failing MOCI checks ranked
  const afterPerUserY = getLastAutoTableY(doc) || perUserStartY + 40;
  let failingStartY = afterPerUserY + 30;
  if (failingStartY > pageHeight - 200) {
    doc.addPage();
    failingStartY = 60;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Top Failing MOCI Checks This Month', marginX, failingStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    'Ranked from most to least failures across all firm invoices this month.',
    marginX,
    failingStartY + 14,
  );

  const failingBody = data.failing_checks_ranked.length
    ? data.failing_checks_ranked.map((c, idx) => [
        String(idx + 1),
        c.check_name,
        String(c.failure_count),
        `${Math.round(c.failure_rate * 100)}%`,
      ])
    : [['—', 'No compliance data available this month.', '—', '—']];

  autoTable(doc, {
    startY: failingStartY + 24,
    head: [['Rank', 'Check Name', 'Failure Count', 'Failure Rate']],
    body: failingBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { halign: 'center', cellWidth: 50, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 290 },
      2: { halign: 'center', cellWidth: 85 },
      3: { halign: 'center', cellWidth: 85, fontStyle: 'bold', textColor: NAVY },
    },
  });

  drawPdfFooter(doc, {
    brandMark: 'InvoiceIQ • Compliance Report',
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  const filename = `${sanitizeForFilename(data.firm_name)}_Compliance_Report_${data.report_month}.pdf`;
  doc.save(filename);
}

// ─────────────────────────────────────────────────────────────────────────
// 2. Individual Member Compliance Report
// ─────────────────────────────────────────────────────────────────────────

/**
 * Generate and trigger a download of an individual member's compliance
 * report PDF.
 * Filename: `{FirmName}_{MemberName}_Compliance_{YYYY-MM}.pdf`.
 */
export function generateMemberComplianceReportPDF(
  data: MemberComplianceReportData,
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;

  drawPdfHeader(doc, {
    firmName: data.firm_name,
    subtitle: 'Individual Member Compliance Report',
    reportMonth: data.report_month,
  });

  // Member info block
  let y = 120;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...NAVY);
  doc.text(data.member.name, marginX, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  const emailStr = data.member.email ? data.member.email : '—';
  const roleStr = data.member.role ? data.member.role : 'member';
  doc.text(`${emailStr}  •  ${roleStr}`, marginX, y);
  y += 18;

  // Avg MOCI card
  const rightLabel = `${data.invoices_count_this_month} invoice${
    data.invoices_count_this_month === 1 ? '' : 's'
  } this month`;
  const cardBottom = drawAvgMociCard(doc, {
    top: y + 6,
    marginX,
    label: 'Avg MOCI Compliance This Month',
    value: formatMoci(data.avg_moci_this_month),
    rightLabel,
  });

  // Section 1: Member invoices this month
  const invStartY = cardBottom + 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Invoices This Month', marginX, invStartY);

  const invoiceBody = data.invoices.length
    ? data.invoices.map((row) => [
        row.date || '—',
        row.vendor_name || '—',
        row.invoice_number || '—',
        row.moci_score == null ? '—/10' : `${row.moci_score}/10`,
        row.confidence_score == null ? '—' : `${row.confidence_score}%`,
        row.status || '—',
      ])
    : [['—', 'No invoices processed this month.', '—', '—', '—', '—']];

  autoTable(doc, {
    startY: invStartY + 10,
    head: [['Date', 'Vendor', 'Invoice #', 'MOCI Score', 'Confidence', 'Status']],
    body: invoiceBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { cellWidth: 70 },
      1: { cellWidth: 150 },
      2: { cellWidth: 90 },
      3: { halign: 'center', cellWidth: 70, fontStyle: 'bold', textColor: NAVY },
      4: { halign: 'center', cellWidth: 70 },
      5: { cellWidth: 65 },
    },
  });

  // Section 2: Most commonly failed checks
  const afterInvY = getLastAutoTableY(doc) || invStartY + 40;
  let failingStartY = afterInvY + 30;
  if (failingStartY > pageHeight - 200) {
    doc.addPage();
    failingStartY = 60;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Most Commonly Failed Checks', marginX, failingStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    'Ranked from most to least failures across this member’s invoices this month.',
    marginX,
    failingStartY + 14,
  );

  const failingBody = data.failing_checks_ranked.length
    ? data.failing_checks_ranked.map((c, idx) => [
        String(idx + 1),
        c.check_name,
        String(c.failure_count),
        `${Math.round(c.failure_rate * 100)}%`,
      ])
    : [['—', 'No compliance data available this month.', '—', '—']];

  autoTable(doc, {
    startY: failingStartY + 24,
    head: [['Rank', 'Check Name', 'Failure Count', 'Failure Rate']],
    body: failingBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { halign: 'center', cellWidth: 50, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 290 },
      2: { halign: 'center', cellWidth: 85 },
      3: { halign: 'center', cellWidth: 85, fontStyle: 'bold', textColor: NAVY },
    },
  });

  drawPdfFooter(doc, {
    brandMark: 'InvoiceIQ • Individual Member Report',
    disclaimer: COMPLIANCE_DISCLAIMER,
  });

  const filename = `${sanitizeForFilename(data.firm_name)}_${sanitizeForFilename(
    data.member.name,
  )}_Compliance_${data.report_month}.pdf`;
  doc.save(filename);
}

// ─────────────────────────────────────────────────────────────────────────
// 3. Team Performance Report (landscape)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Generate and trigger a download of the firm's team performance PDF.
 * Filename: `{FirmName}_Team_Performance_{YYYY-MM}.pdf`.
 *
 * Rendered A4 landscape so all 8 columns fit comfortably.
 */
export function generateTeamPerformanceReportPDF(
  data: TeamPerformanceReportData,
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const marginX = 40;

  drawPdfHeader(doc, {
    firmName: data.firm_name,
    subtitle: 'Team Performance Report',
    reportMonth: data.report_month,
  });

  const tableStartY = 120;

  const body = data.members.length
    ? data.members.map((m) => {
        // Usage formatting: "42 / 100 (42%)" or "— / ∞" when unlimited
        let usage: string;
        if (m.monthly_limit == null) {
          usage = '— / ∞';
        } else {
          const pct =
            m.usage_against_limit != null
              ? `${Math.round(m.usage_against_limit * 100)}%`
              : '—';
          usage = `${m.invoices_this_month} / ${m.monthly_limit} (${pct})`;
        }
        return [
          m.name || '—',
          m.role || 'member',
          String(m.invoices_this_month),
          String(m.invoices_last_month),
          usage,
          formatConfidencePct(m.avg_confidence_this_month),
          String(m.active_days_this_month),
          formatAbsoluteDate(m.last_active_at),
        ];
      })
    : [['No team members found.', '', '', '', '', '', '', '']];

  autoTable(doc, {
    startY: tableStartY,
    head: [
      [
        'Member',
        'Role',
        'Invoices This Month',
        'Invoices Last Month',
        'Usage vs Limit',
        'Avg Confidence',
        'Active Days',
        'Last Active',
      ],
    ],
    body,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { cellWidth: 150, fontStyle: 'bold', textColor: NAVY },
      1: { cellWidth: 70 },
      2: { halign: 'center', cellWidth: 95 },
      3: { halign: 'center', cellWidth: 95 },
      4: { halign: 'center', cellWidth: 110 },
      5: { halign: 'center', cellWidth: 85 },
      6: { halign: 'center', cellWidth: 70 },
      7: { halign: 'center', cellWidth: 90 },
    },
  });

  drawPdfFooter(doc, {
    brandMark: 'InvoiceIQ • Team Performance Report',
  });

  const filename = `${sanitizeForFilename(data.firm_name)}_Team_Performance_${data.report_month}.pdf`;
  doc.save(filename);
}