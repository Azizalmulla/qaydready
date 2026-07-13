/**
 * AI Extraction Confidence Scoring
 *
 * Weighted score across 5 critical fields:
 *   vendor_name    25%
 *   invoice_number 25%
 *   invoice_date   20%
 *   total_amount   20%
 *   vendor_cr_number 10%
 *
 * Per-field level mapping:
 *   High = 100, Medium = 70, Low = 40
 *
 * Overall badge thresholds:
 *   >= 90   green  (#2D7A4F)
 *   70-89   amber  (#C9A84C)
 *   < 70    red    (#8B2E2E)  — deep muted red
 */

export type ConfidenceColor = 'green' | 'amber' | 'red';

export interface ConfidenceResult {
  score: number; // 0-100
  color: ConfidenceColor;
}

export const CONFIDENCE_WEIGHTS: Record<string, number> = {
  vendor_name: 25,
  invoice_number: 25,
  invoice_date: 20,
  total_amount: 20,
  vendor_cr_number: 10,
};

const LEVEL_SCORE: Record<string, number> = {
  High: 100,
  Medium: 70,
  Low: 40,
};

export function computeConfidenceScore(
  fieldConfidences: Record<string, string> | null | undefined
): ConfidenceResult {
  const conf = fieldConfidences || {};
  const totalWeight = Object.values(CONFIDENCE_WEIGHTS).reduce(
    (a, b) => a + b,
    0
  ); // 100
  let total = 0;
  for (const [field, weight] of Object.entries(CONFIDENCE_WEIGHTS)) {
    const level = conf[field] || 'Low';
    const ls = LEVEL_SCORE[level] ?? 40;
    total += (ls * weight) / totalWeight;
  }
  const score = Math.round(total);
  let color: ConfidenceColor;
  if (score >= 90) color = 'green';
  else if (score >= 70) color = 'amber';
  else color = 'red';
  return { score, color };
}

export const CONFIDENCE_HEX: Record<ConfidenceColor, string> = {
  green: '#2D7A4F',
  amber: '#C9A84C',
  red: '#8B2E2E',
};

export function getConfidenceBadgeStyle(color: ConfidenceColor): {
  style: React.CSSProperties;
  label: string;
} {
  const hex = CONFIDENCE_HEX[color];
  return {
    style: {
      color: hex,
      borderColor: hex,
      backgroundColor: `${hex}14`, // ~8% alpha tint
    },
    label:
      color === 'green'
        ? 'High Confidence'
        : color === 'amber'
          ? 'Medium Confidence'
          : 'Low Confidence',
  };
}

/**
 * Fallback parser when field_confidences is stored as a JSON string
 * on the invoice row.
 */
export function parseFieldConfidences(
  raw: string | null | undefined
): Record<string, FieldConfidence> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const result: Record<string, FieldConfidence> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v === 'High' || v === 'Medium' || v === 'Low') {
          result[k] = v;
        }
      }
      return result;
    }
    return {};
  } catch {
    return {};
  }
}

/**
 * Per-field confidence level emitted by the extractor.
 */
export type FieldConfidence = 'High' | 'Medium' | 'Low';

/**
 * Tailwind style descriptor for a per-field confidence dot rendered
 * next to an input label.
 */
export function getConfidenceStyle(
  confidence?: FieldConfidence
): { dot: string; label: string } | null {
  if (!confidence) return null;
  if (confidence === 'High') {
    return { dot: 'bg-green-500', label: 'High confidence' };
  }
  if (confidence === 'Medium') {
    return { dot: 'bg-amber-500', label: 'Medium confidence — please verify' };
  }
  return { dot: 'bg-red-500', label: 'Low confidence — please verify' };
}

export interface ConfidenceSummary {
  totalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  reviewCount: number; // medium + low
  overallPercent: number; // 0-100 across all tracked fields
}

/**
 * Summarize per-field confidences into counts and an overall percent
 * used for the banner on InvoiceDetail.
 */
export function computeConfidenceSummary(
  fieldConfidences: Record<string, FieldConfidence> | null | undefined
): ConfidenceSummary {
  const conf = fieldConfidences || {};
  const entries = Object.values(conf);
  const totalCount = entries.length;
  const highCount = entries.filter((c) => c === 'High').length;
  const mediumCount = entries.filter((c) => c === 'Medium').length;
  const lowCount = entries.filter((c) => c === 'Low').length;
  const reviewCount = mediumCount + lowCount;

  let overallPercent = 0;
  if (totalCount > 0) {
    const sum = entries.reduce(
      (acc, c) => acc + (LEVEL_SCORE[c] ?? 40),
      0
    );
    overallPercent = Math.round(sum / totalCount);
  }

  return {
    totalCount,
    highCount,
    mediumCount,
    lowCount,
    reviewCount,
    overallPercent,
  };
}