/**
 * invoiceExport.ts
 *
 * Multi-format export for invoices:
 *   - CSV  (UTF-8 with BOM, so Excel on Windows shows Arabic correctly)
 *   - XLSX (SheetJS, auto-sized columns)
 *   - PDF  (jsPDF + autoTable, landscape, grouped rows)
 *
 * Layout: one parent row per invoice, followed by child rows for each line
 * item directly below their parent. Child rows repeat the invoice number in
 * column 1 so they stay grouped when the user sorts/filters, and the
 * description is indented with "↳ " for visual nesting.
 *
 * Exposes:
 *   exportInvoices(invoices, format, filenameBase)
 *     — core single-format export, works for 1 or N invoices.
 *   exportInvoicesAll(clientName, invoices, format)
 *     — bulk export all invoices for a client in one chosen format.
 *   exportSingleInvoice(invoice, format)
 *     — export a single invoice row in one chosen format.
 *
 * All CSV outputs are UTF-8 encoded with a leading BOM (\uFEFF) so Excel
 * correctly detects the encoding and renders Arabic / accented characters
 * without mojibake.
 */
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface ExportInvoice {
  id: number;
  vendor_name: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  category: string | null;
  total_amount: number | null;
  debit_credit: string | null;
  compliance_score: number | null;
  confidence_score: number | null;
  status: string;
  line_items: string | null;
}

interface LineItem {
  description?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
  total?: number | null;
}

/** Column headers in the exact order requested. */
const HEADERS = [
  'Vendor Name',
  'Invoice Number',
  'Date',
  'Category',
  'Total Amount',
  'Debit/Credit',
  'MOCI Compliance Score',
  'Confidence Score',
  'Status',
];

/** UTF-8 BOM marker so Excel detects UTF-8 encoding for CSVs. */
const UTF8_BOM = '\uFEFF';

/** Format a number as KWD with 3 decimal places; return empty string when null. */
function formatKwd(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '';
  return n.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

/** Safely JSON.parse the invoice's line_items column. */
function parseLineItems(raw: string | null | undefined): LineItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Build the flat row set (header + data rows). Each invoice yields one
 * parent row followed by `line_items.length` child rows.
 */
function buildRows(invoices: ExportInvoice[]): string[][] {
  const rows: string[][] = [HEADERS];

  for (const inv of invoices) {
    const invNum = inv.invoice_number || `#${inv.id}`;
    // Parent row — full column layout
    rows.push([
      inv.vendor_name || '',
      invNum,
      inv.invoice_date || '',
      inv.category || '',
      formatKwd(inv.total_amount),
      inv.debit_credit || '',
      inv.compliance_score != null ? `${inv.compliance_score}/10` : '',
      inv.confidence_score != null ? `${inv.confidence_score}%` : '',
      inv.status || '',
    ]);

    // Child rows — one per line item. Repeat invoice number in col 1 so
    // sorting/filtering keeps them grouped; indent description with ↳ in
    // col 2; overload the Total Amount column with "qty × unit = total"
    // to keep the column structure consistent for both CSV and XLSX.
    const items = parseLineItems(inv.line_items);
    for (const it of items) {
      const desc = it.description ? String(it.description) : '';
      const qty = it.quantity != null ? String(it.quantity) : '';
      const unit = it.unit_price != null ? formatKwd(it.unit_price) : '';
      const total = it.total != null ? formatKwd(it.total) : '';
      const amountCell = [
        qty ? `qty ${qty}` : '',
        unit ? `unit ${unit}` : '',
        total ? `= ${total}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      rows.push([
        invNum,
        `  ↳ ${desc}`,
        '',
        '',
        amountCell,
        '',
        '',
        '',
        '',
      ]);
    }
  }

  return rows;
}

/** Trigger a blob download in the browser. */
function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Slugify a name for safe use in a filename. */
function safeName(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'export'
  );
}

/** Export rows as a UTF-8 CSV file with BOM. */
function writeCsv(rows: string[][], filename: string): void {
  const csv = Papa.unparse(rows);
  // Prepend UTF-8 BOM so Excel / Numbers correctly interpret Arabic chars.
  const blob = new Blob([UTF8_BOM + csv], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, filename);
}

/** Export rows as an XLSX workbook. */
function writeXlsx(rows: string[][], filename: string): void {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const colWidths = HEADERS.map((h, colIdx) => {
    let max = h.length;
    for (const r of rows) {
      const v = r[colIdx] ?? '';
      if (v.length > max) max = v.length;
    }
    return { wch: Math.min(Math.max(max + 2, 10), 40) };
  });
  ws['!cols'] = colWidths;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Invoices');
  const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([xlsxArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename);
}

/**
 * Export rows as a PDF with a styled table. Uses landscape orientation so
 * the 9 columns fit comfortably; smaller font for child rows via a light
 * row styling pass (child rows detected by the "↳" prefix in column 2).
 */
function writePdf(rows: string[][], filename: string, title: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  // Title + generated timestamp
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(27, 42, 74); // navy
  doc.text(title, 40, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text(`Generated ${new Date().toLocaleString()}`, 40, 56);

  // autoTable wants head/body separately.
  const head = [rows[0]];
  const body = rows.slice(1);

  autoTable(doc, {
    head,
    body,
    startY: 72,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 4,
      overflow: 'linebreak',
      textColor: [40, 40, 40],
    },
    headStyles: {
      fillColor: [27, 42, 74], // navy
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    alternateRowStyles: {
      fillColor: [247, 247, 247],
    },
    didParseCell: (data) => {
      // Child rows are those whose col-1 (Invoice Number) content starts
      // with "  ↳" — dim them so the visual hierarchy is preserved.
      if (data.section === 'body') {
        const rowCells = data.row.cells;
        const invCell = rowCells[1];
        if (
          invCell &&
          typeof invCell.raw === 'string' &&
          invCell.raw.trimStart().startsWith('↳')
        ) {
          data.cell.styles.textColor = [110, 110, 110];
          data.cell.styles.fontStyle = 'italic';
          data.cell.styles.fontSize = 7.5;
        }
      }
    },
  });

  doc.save(filename);
}

/** Current date as YYYY-MM-DD for filenames. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Core single-format export. Use this when you already have a filename base
 * (e.g. "ACME_invoice_INV-001_2026-04-27") and just want one format.
 */
export async function exportInvoices(
  invoices: ExportInvoice[],
  format: ExportFormat,
  filenameBase: string,
  pdfTitle?: string
): Promise<void> {
  const rows = buildRows(invoices);
  const base = safeName(filenameBase);
  switch (format) {
    case 'csv':
      writeCsv(rows, `${base}.csv`);
      return;
    case 'xlsx':
      writeXlsx(rows, `${base}.xlsx`);
      return;
    case 'pdf':
      writePdf(rows, `${base}.pdf`, pdfTitle || filenameBase);
      return;
    default: {
      // Exhaustiveness check at runtime
      throw new Error(`Unknown export format: ${String(format)}`);
    }
  }
}

/**
 * Bulk export all invoices for a client file in one chosen format.
 * Filename: `<client>_invoices_<date>.<ext>`.
 */
export async function exportInvoicesAll(
  clientName: string,
  invoices: ExportInvoice[],
  format: ExportFormat
): Promise<void> {
  const base = `${safeName(clientName)}_invoices_${today()}`;
  const title = `${clientName} — Invoices (${invoices.length})`;
  await exportInvoices(invoices, format, base, title);
}

/**
 * Export a single invoice row in one chosen format.
 * Filename: `<vendor>_<invoiceNumber>_<date>.<ext>`.
 */
export async function exportSingleInvoice(
  invoice: ExportInvoice,
  format: ExportFormat
): Promise<void> {
  const vendor = invoice.vendor_name || 'invoice';
  const invNum = invoice.invoice_number || `#${invoice.id}`;
  const base = `${safeName(vendor)}_${safeName(invNum)}_${today()}`;
  const title = `Invoice ${invNum}${invoice.vendor_name ? ` — ${invoice.vendor_name}` : ''}`;
  await exportInvoices([invoice], format, base, title);
}

/**
 * Backwards-compatible helper: export all invoices as BOTH CSV and XLSX in
 * one call. Retained so existing callers that expect both files dropped at
 * once keep working. CSVs are UTF-8 BOM-encoded.
 */
export async function exportInvoicesToCsvAndXlsx(
  clientName: string,
  invoices: ExportInvoice[]
): Promise<void> {
  await exportInvoicesAll(clientName, invoices, 'csv');
  await exportInvoicesAll(clientName, invoices, 'xlsx');
}