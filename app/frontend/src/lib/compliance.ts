/**
 * Invoice Compliance Checker
 *
 * Scores invoices against the 10-point MOCI rubric (Kuwait Ministry of
 * Commerce and Industry). The check list and ordering mirror the
 * backend `services/compliance.py` implementation so client-side and
 * server-side scores always agree.
 *
 * Rubric:
 *   1. Arabic present as primary language
 *   2. Seller MOCI registration number present
 *   3. Buyer full name present
 *   4. Buyer address present
 *   5. Invoice date present
 *   6. Itemized product descriptions present
 *   7. Quantity present
 *   8. Price per item and total in KWD present
 *   9. Unique invoice number present
 *  10. Delivery date present
 */

export interface ComplianceCheck {
  id: number;
  name: string;
  passed: boolean;
}

export interface ComplianceResult {
  score: number;
  total: 10;
  checks: ComplianceCheck[];
  color: 'green' | 'amber' | 'red';
}

export interface InvoiceForCompliance {
  vendor_cr_number?: string | null;
  vendor_name?: string | null;
  vendor_address?: string | null;
  buyer_name?: string | null;
  buyer_address?: string | null;
  invoice_date?: string | null;
  invoice_number?: string | null;
  total_amount?: number | null;
  currency?: string | null;
  line_items?: string | null;
  has_bilingual?: boolean | null;
  has_arabic_primary?: boolean | null;
  items_have_descriptions?: boolean | null;
  delivery_date?: string | null;
  due_date?: string | null;
}

interface ParsedLineItem {
  description?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
  total?: number | null;
}

function hasValue(val: string | null | undefined): boolean {
  return val != null && val.trim() !== '';
}

function parseLineItems(lineItemsJson: string | null | undefined): ParsedLineItem[] {
  if (!lineItemsJson) return [];
  try {
    const parsed = JSON.parse(lineItemsJson);
    if (Array.isArray(parsed)) return parsed as ParsedLineItem[];
    return [];
  } catch {
    return [];
  }
}

function itemsHaveDescriptions(items: ParsedLineItem[]): boolean {
  if (items.length === 0) return false;
  return items.every((i) => hasValue(i.description ?? null));
}

function itemsHaveQuantity(items: ParsedLineItem[]): boolean {
  if (items.length === 0) return false;
  return items.every((i) => i.quantity != null && Number(i.quantity) > 0);
}

function itemsHaveUnitPrice(items: ParsedLineItem[]): boolean {
  if (items.length === 0) return false;
  return items.every(
    (i) => i.unit_price != null && !Number.isNaN(Number(i.unit_price))
  );
}

function isKwdCurrency(currency: string | null | undefined): boolean {
  if (!hasValue(currency)) return false;
  return String(currency).trim().toUpperCase() === 'KWD';
}

export function computeComplianceScore(
  invoice: InvoiceForCompliance
): ComplianceResult {
  const items = parseLineItems(invoice.line_items);

  // 1. Arabic present as primary language. Prefer explicit flag; fall
  // back to the historical has_bilingual signal which guarantees Arabic
  // is present on the document.
  const arabicPrimary =
    invoice.has_arabic_primary != null
      ? invoice.has_arabic_primary === true
      : invoice.has_bilingual === true;

  // 6. Itemized product descriptions.
  const descFlag = invoice.items_have_descriptions;
  const itemsDesc =
    descFlag != null ? descFlag === true && items.length > 0 : itemsHaveDescriptions(items);

  // 8. Price per item + total in KWD.
  const totalOk = invoice.total_amount != null && invoice.total_amount > 0;
  const unitPriceOk = itemsHaveUnitPrice(items);
  const currencyOk = isKwdCurrency(invoice.currency) || (!hasValue(invoice.currency) && totalOk);
  const priceAndTotalKwd = unitPriceOk && totalOk && currencyOk;

  // 10. Delivery date. Prefer explicit delivery_date, fall back to due_date.
  const deliveryDateOk = hasValue(invoice.delivery_date) || hasValue(invoice.due_date);

  const checks: ComplianceCheck[] = [
    { id: 1, name: 'Arabic present as primary language', passed: arabicPrimary },
    { id: 2, name: 'Seller MOCI registration number present', passed: hasValue(invoice.vendor_cr_number) },
    { id: 3, name: 'Buyer full name present', passed: hasValue(invoice.buyer_name) },
    { id: 4, name: 'Buyer address present', passed: hasValue(invoice.buyer_address) },
    { id: 5, name: 'Invoice date present', passed: hasValue(invoice.invoice_date) },
    { id: 6, name: 'Itemized product descriptions present', passed: itemsDesc },
    { id: 7, name: 'Quantity present', passed: itemsHaveQuantity(items) },
    { id: 8, name: 'Price per item and total in KWD present', passed: priceAndTotalKwd },
    { id: 9, name: 'Unique invoice number present', passed: hasValue(invoice.invoice_number) },
    { id: 10, name: 'Delivery date present', passed: deliveryDateOk },
  ];

  const score = checks.filter((c) => c.passed).length;

  let color: 'green' | 'amber' | 'red';
  if (score >= 8) {
    color = 'green';
  } else if (score >= 5) {
    color = 'amber';
  } else {
    color = 'red';
  }

  return { score, total: 10, checks, color };
}

/**
 * Non-compliant (compliance-failure) brand color — deep muted burgundy
 * `#8B1A1A`. Used across all compliance-related indicators: badges,
 * X icons, progress-bar segments, chart bars, and text.
 */
export const COMPLIANCE_RED = '#8B1A1A';

export function getScoreColorClasses(color: 'green' | 'amber' | 'red') {
  switch (color) {
    case 'green':
      return {
        bg: 'bg-green-50',
        border: 'border-green-200',
        text: 'text-green-700',
        badgeBg: 'bg-green-100',
        badgeText: 'text-green-800',
        ring: 'ring-green-500/20',
        hex: '#16a34a',
      };
    case 'amber':
      return {
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        text: 'text-amber-700',
        badgeBg: 'bg-amber-100',
        badgeText: 'text-amber-800',
        ring: 'ring-amber-500/20',
        hex: '#d97706',
      };
    case 'red':
      // Compliance "Non-Compliant" uses deep muted burgundy #8B1A1A.
      return {
        bg: 'bg-red-50',
        border: 'border-red-200',
        text: 'text-red-900',
        badgeBg: 'bg-red-100',
        badgeText: 'text-red-900',
        ring: 'ring-red-500/20',
        hex: COMPLIANCE_RED,
      };
  }
}