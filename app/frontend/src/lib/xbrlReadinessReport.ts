/**
 * XBRL Readiness Report — PDF generator.
 *
 * Consumes `XbrlReadinessReportData` returned by
 * `GET /api/v1/firm-admin/xbrl-readiness-report` and produces a styled
 * PDF that summarizes firm-wide XBRL readiness.
 *
 * Readiness is driven by the per-client Financial Statements module:
 * a client is "XBRL-ready" when its FS readiness score is ≥ 80/100.
 *
 * Styled consistently with the existing compliance reports (navy/gold
 * brand palette, same header/footer layout, same table aesthetic).
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COMPLIANCE_DISCLAIMER } from './complianceReport';

// ── Brand palette ─────────────────────────────────────────────────────────
const NAVY: [number, number, number] = [27, 42, 74];
const GOLD: [number, number, number] = [201, 168, 76];
const DARK_TEXT: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [107, 114, 128];

// ── Data shapes (mirror backend response_model) ───────────────────────────
//
// NOTE: as of the FS-driven readiness migration, the per-client row reports a
// single readiness_score (0..100) rather than a count of invoices, and the
// per-member row reports a count of clients (not invoices).
export interface XbrlReadinessClientRow {
  client_id: number;
  client_name: string;
  owner_user_id?: string | null;
  owner_name?: string | null;
  /** 0..100, mirroring the per-client Financial Statements readiness score. */
  readiness_score: number;
  /** True when readiness_score ≥ 80 (XBRL-ready threshold). */
  is_ready: boolean;
}

export interface XbrlReadinessMemberRow {
  user_id: string;
  name: string;
  total_clients: number;
  ready_clients: number;
  readiness_pct: number | null;
}

export interface XbrlReadinessReportData {
  firm_name: string;
  report_month: string; // "YYYY-MM"
  /** Total client files across the firm (named for backward-compat). */
  total_scored: number;
  /** Number of those clients with readiness_score ≥ 80. */
  ready_count: number;
  readiness_pct: number | null;
  by_client: XbrlReadinessClientRow[];
  by_member: XbrlReadinessMemberRow[];
}

// ── Helpers ───────────────────────────────────────────────────────────────

const formatReportMonth = (ym: string): string => {
  try {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    const d = new Date(Date.UTC(y, m - 1, 1));
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
  } catch {
    return ym;
  }
};

const sanitizeForFilename = (name: string): string =>
  (name || 'Firm').replace(/[^a-zA-Z0-9-_]+/g, '_').slice(0, 60) || 'Firm';

const formatPct = (v: number | null): string =>
  v == null ? '—' : `${v.toFixed(1)}%`;

const getLastAutoTableY = (doc: jsPDF): number =>
  (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
    ?.finalY ?? 0;

// ── Header / footer ───────────────────────────────────────────────────────

function drawPdfHeader(
  doc: jsPDF,
  opts: { firmName: string; subtitle: string; reportMonth: string },
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;

  // Brand bar
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 72, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 72, pageWidth, 3, 'F');

  // Firm name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text(opts.firmName, marginX, 36);

  // Subtitle + month
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(232, 221, 188);
  doc.text(
    `${opts.subtitle}  •  ${formatReportMonth(opts.reportMonth)}`,
    marginX,
    56,
  );

  // Top-right product mark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  const mark = 'QaydReady';
  const markW = doc.getTextWidth(mark);
  doc.text(mark, pageWidth - marginX - markW, 36);
}

function drawPdfFooter(doc: jsPDF): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const wrapped = doc.splitTextToSize(
      COMPLIANCE_DISCLAIMER,
      pageWidth - marginX * 2,
    );
    doc.text(wrapped, marginX, pageHeight - 40);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text('QaydReady • XBRL Readiness Report', marginX, pageHeight - 18);

    const footer = `Page ${i} of ${totalPages}`;
    const w = doc.getTextWidth(footer);
    doc.text(footer, pageWidth - marginX - w, pageHeight - 18);
  }
}

function drawSummaryCard(
  doc: jsPDF,
  opts: {
    top: number;
    marginX: number;
    label: string;
    value: string;
    rightLabel: string;
  },
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const cardHeight = 70;
  const cardWidth = pageWidth - opts.marginX * 2;

  // Card background + gold left accent
  doc.setFillColor(249, 246, 235);
  doc.rect(opts.marginX, opts.top, cardWidth, cardHeight, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(opts.marginX, opts.top, 4, cardHeight, 'F');

  // Label
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(opts.label, opts.marginX + 16, opts.top + 22);

  // Big value
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...NAVY);
  doc.text(opts.value, opts.marginX + 16, opts.top + 52);

  // Right-side label
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...DARK_TEXT);
  const w = doc.getTextWidth(opts.rightLabel);
  doc.text(
    opts.rightLabel,
    opts.marginX + cardWidth - 16 - w,
    opts.top + 52,
  );

  return opts.top + cardHeight;
}

const sharedTableStyles = {
  styles: {
    font: 'helvetica' as const,
    fontSize: 9,
    cellPadding: 6,
    textColor: DARK_TEXT,
    lineColor: [229, 231, 235] as [number, number, number],
    lineWidth: 0.5,
  },
  headStyles: {
    fillColor: NAVY,
    textColor: [255, 255, 255] as [number, number, number],
    fontStyle: 'bold' as const,
    fontSize: 9,
    halign: 'left' as const,
  },
  alternateRowStyles: {
    fillColor: [249, 250, 251] as [number, number, number],
  },
};

// ─────────────────────────────────────────────────────────────────────────
// Main entry
// ─────────────────────────────────────────────────────────────────────────

/**
 * Generate and trigger a download of the firm-wide XBRL readiness PDF.
 * Filename: `{FirmName}_XBRL_Readiness_Report_{YYYY-MM}.pdf`.
 */
export function generateXbrlReadinessReportPDF(
  data: XbrlReadinessReportData,
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;

  drawPdfHeader(doc, {
    firmName: data.firm_name,
    subtitle: 'XBRL Readiness Report',
    reportMonth: data.report_month,
  });

  // Summary card
  const rightLabel = `${data.ready_count} of ${data.total_scored} client${
    data.total_scored === 1 ? '' : 's'
  } XBRL-ready`;
  const cardBottom = drawSummaryCard(doc, {
    top: 120,
    marginX,
    label: 'Firm-Wide XBRL Readiness This Month',
    value: formatPct(data.readiness_pct),
    rightLabel,
  });

  // Readiness threshold note
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    'A client is considered XBRL-ready when its Financial Statements readiness score ≥ 80/100.',
    marginX,
    cardBottom + 16,
  );

  // Section 1: Per-client breakdown
  const clientStartY = cardBottom + 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Readiness by Client File', marginX, clientStartY);

  const clientBody = data.by_client.length
    ? data.by_client.map((row) => [
        row.client_name || '—',
        row.owner_name || '—',
        `${row.readiness_score}/100`,
        row.is_ready ? 'Ready' : 'Not Ready',
      ])
    : [['No client files yet.', '—', '—', '—']];

  autoTable(doc, {
    startY: clientStartY + 10,
    head: [['Client File', 'Owner', 'FS Score', 'Status']],
    body: clientBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { cellWidth: 220 },
      1: { cellWidth: 140 },
      2: { halign: 'center', cellWidth: 70, fontStyle: 'bold', textColor: NAVY },
      3: { halign: 'center', cellWidth: 80 },
    },
  });

  // Section 2: Per-member breakdown
  const afterClientY = getLastAutoTableY(doc) || clientStartY + 40;
  let memberStartY = afterClientY + 30;
  if (memberStartY > pageHeight - 200) {
    doc.addPage();
    memberStartY = 60;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text('Readiness by Team Member', marginX, memberStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(
    'Members are ranked by readiness percentage, then by total client files.',
    marginX,
    memberStartY + 14,
  );

  const memberBody = data.by_member.length
    ? data.by_member.map((row) => [
        row.name || '—',
        String(row.total_clients),
        String(row.ready_clients),
        formatPct(row.readiness_pct),
      ])
    : [['No team members found.', '—', '—', '—']];

  autoTable(doc, {
    startY: memberStartY + 24,
    head: [['Member Name', 'Total Clients', 'Ready Clients', 'Readiness %']],
    body: memberBody,
    margin: { left: marginX, right: marginX },
    ...sharedTableStyles,
    columnStyles: {
      0: { cellWidth: 260 },
      1: { halign: 'center', cellWidth: 95 },
      2: { halign: 'center', cellWidth: 95 },
      3: { halign: 'center', fontStyle: 'bold', textColor: NAVY },
    },
  });

  drawPdfFooter(doc);

  const filename = `${sanitizeForFilename(data.firm_name)}_XBRL_Readiness_Report_${data.report_month}.pdf`;
  doc.save(filename);
}