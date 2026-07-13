import { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import type { Check, ValidationReport } from '@/lib/xbrlValidation';

interface XbrlValidationReportPanelProps {
  report: ValidationReport;
  /** Called when user clicks "Go to field →" on a row. */
  onGoToField: (check: Check) => void;
  /** Called when user clicks the primary CTA. */
  onPrimaryAction: () => void;
  /** Called when user clicks "Review warnings" (warnings-only state). */
  onReviewWarnings?: () => void;
}

/**
 * Validation report panel — rendered above the Generate XBRL button after
 * the user clicks Generate. Shows three collapsible sections (Passed,
 * Warnings, Errors) plus a context-dependent action button below the
 * counts. Used by both the real authenticated app and the demo page.
 */
export default function XbrlValidationReportPanel({
  report,
  onGoToField,
  onPrimaryAction,
  onReviewWarnings,
}: XbrlValidationReportPanelProps) {
  const [openPassed, setOpenPassed] = useState(false);
  const [openWarnings, setOpenWarnings] = useState(true);
  const [openErrors, setOpenErrors] = useState(true);

  const errorCount = report.errors.length;
  const warningCount = report.warnings.length;
  const passedCount = report.passed.length;

  return (
    <section
      className="bg-white p-6 premium-shadow"
      style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      data-testid="xbrl-validation-report"
    >
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <h2 className="font-heading text-2xl font-bold text-navy">
          XBRL Validation Report
        </h2>
        <div className="flex items-center gap-3 text-sm font-body font-semibold">
          <span style={{ color: '#166534' }}>
            ✓ {passedCount} passed
          </span>
          <span style={{ color: '#92400E' }}>
            ⚠ {warningCount} warnings
          </span>
          <span style={{ color: '#991B1B' }}>
            ✗ {errorCount} errors
          </span>
        </div>
      </div>

      {/* PASSED — collapsed by default */}
      <CollapsibleSection
        title={`Passed (${passedCount})`}
        icon={<CheckCircle2 className="w-5 h-5" style={{ color: '#166534' }} />}
        accent="#166534"
        bg="#DCFCE7"
        borderColor="#86EFAC"
        open={openPassed}
        onToggle={() => setOpenPassed((v) => !v)}
      >
        {report.passed.length === 0 ? (
          <p className="font-body text-sm text-gray-500 px-4 py-3">
            No passed checks recorded.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'rgba(22,101,52,0.15)' }}>
            {report.passed.map((c) => (
              <li
                key={c.id}
                className="px-4 py-2.5 flex items-start gap-3"
              >
                <CheckCircle2
                  className="w-4 h-4 flex-shrink-0 mt-0.5"
                  style={{ color: '#166534' }}
                />
                <div className="flex-1 min-w-0">
                  <div className="font-body text-sm font-semibold text-navy">
                    {c.name}
                  </div>
                  <div className="font-body text-xs text-navy/60 mt-0.5">
                    {c.description}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* WARNINGS */}
      <CollapsibleSection
        title={`Warnings (${warningCount})`}
        icon={<AlertTriangle className="w-5 h-5" style={{ color: '#92400E' }} />}
        accent="#92400E"
        bg="#FEF3C7"
        borderColor="#FCD34D"
        open={openWarnings}
        onToggle={() => setOpenWarnings((v) => !v)}
      >
        {report.warnings.length === 0 ? (
          <p className="font-body text-sm text-gray-500 px-4 py-3">
            No warnings.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'rgba(146,64,14,0.15)' }}>
            {report.warnings.map((c) => (
              <CheckRow key={c.id} check={c} accent="#92400E" onGoToField={onGoToField} />
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* ERRORS */}
      <CollapsibleSection
        title={`Errors (${errorCount})`}
        icon={<XCircle className="w-5 h-5" style={{ color: '#991B1B' }} />}
        accent="#991B1B"
        bg="#FEE2E2"
        borderColor="#FCA5A5"
        open={openErrors}
        onToggle={() => setOpenErrors((v) => !v)}
      >
        {report.errors.length === 0 ? (
          <p className="font-body text-sm text-gray-500 px-4 py-3">
            No blocking errors.
          </p>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'rgba(153,27,27,0.15)' }}>
            {report.errors.map((c) => (
              <CheckRow key={c.id} check={c} accent="#991B1B" onGoToField={onGoToField} />
            ))}
          </ul>
        )}
      </CollapsibleSection>

      {/* Action button */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {errorCount > 0 ? (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-2 px-6 py-3 font-body font-bold text-sm rounded-sm transition-all hover:scale-[1.02]"
            style={{ backgroundColor: '#B91C1C', color: '#FFFFFF' }}
          >
            <XCircle className="w-4 h-4" />
            Fix {errorCount} error{errorCount === 1 ? '' : 's'} before exporting
          </button>
        ) : warningCount > 0 ? (
          <>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-2 px-6 py-3 font-body font-bold text-sm rounded-sm transition-all hover:scale-[1.02]"
              style={{ backgroundColor: '#C9A84C', color: '#1B2A4A' }}
            >
              <AlertTriangle className="w-4 h-4" />
              Download with {warningCount} warning{warningCount === 1 ? '' : 's'}
            </button>
            <button
              type="button"
              onClick={onReviewWarnings}
              className="inline-flex items-center gap-2 px-6 py-3 font-body font-semibold text-sm rounded-sm transition-all hover:bg-navy/5"
              style={{
                backgroundColor: 'transparent',
                color: '#1B2A4A',
                border: '1.5px solid rgba(27,42,74,0.3)',
              }}
            >
              Review warnings
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-2 px-6 py-3 font-body font-bold text-sm rounded-sm transition-all hover:scale-[1.02]"
            style={{ backgroundColor: '#C9A84C', color: '#1B2A4A' }}
          >
            <CheckCircle2 className="w-4 h-4" />
            Download XBRL File ✓ Validated
          </button>
        )}
      </div>
    </section>
  );
}

function CollapsibleSection({
  title,
  icon,
  accent,
  bg,
  borderColor,
  open,
  onToggle,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  accent: string;
  bg: string;
  borderColor: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="mb-3 rounded-sm overflow-hidden"
      style={{ backgroundColor: bg, border: `1px solid ${borderColor}` }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 text-start"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5">
          {icon}
          <span
            className="font-body font-semibold text-sm"
            style={{ color: accent }}
          >
            {title}
          </span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4" style={{ color: accent }} />
        ) : (
          <ChevronDown className="w-4 h-4" style={{ color: accent }} />
        )}
      </button>
      {open && (
        <div className="bg-white border-t" style={{ borderColor }}>
          {children}
        </div>
      )}
    </div>
  );
}

function CheckRow({
  check,
  accent,
  onGoToField,
}: {
  check: Check;
  accent: string;
  onGoToField: (c: Check) => void;
}) {
  return (
    <li className="px-4 py-3 flex items-start gap-3">
      <div className="flex-1 min-w-0">
        <div
          className="font-body text-sm font-semibold"
          style={{ color: accent }}
        >
          {check.name}
        </div>
        <div className="font-body text-xs text-navy/70 mt-0.5">
          {check.description}
        </div>
        {check.value !== undefined && check.value !== '' && (
          <div
            className="font-mono text-xs mt-1"
            style={{ color: accent }}
            dir="ltr"
          >
            {typeof check.value === 'number'
              ? `KWD ${check.value.toFixed(3)}`
              : check.value}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => onGoToField(check)}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-body text-xs font-semibold rounded-sm transition-all hover:bg-white whitespace-nowrap"
        style={{
          color: accent,
          border: `1px solid ${accent}40`,
          backgroundColor: 'transparent',
        }}
      >
        Go to field
        <ArrowRight className="w-3 h-3" />
      </button>
    </li>
  );
}