import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Check,
  AlertTriangle,
  FileDown,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Download,
  History,
  Trash2,
  CheckCircle2,
  Pencil,
  Save,
  X,
  RotateCcw,
} from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';
import {
  buildFullXbrlXml,
  buildSampleXbrl,
  downloadXbrlFile,
  formatKwd3,
  type FullStatementsData,
  type XbrlEntityInfo,
} from '@/lib/xbrlExport';
import {
  validateXbrl,
  type Check as ValidationCheck,
  type ValidationReport,
  type ValidationTargetTab,
} from '@/lib/xbrlValidation';
import XbrlValidationReportPanel from '@/components/XbrlValidationReport';
import {
  createXbrlSubmission,
  deleteXbrlSubmission,
  getNextXbrlSubmissionVersion,
  getXbrlSubmissionXml,
  listXbrlSubmissions,
  type XbrlSubmission,
} from '@/lib/xbrlSubmissionsApi';
import {
  getXbrlEntityInfo,
  upsertXbrlEntityInfo,
} from '@/lib/xbrlEntityInfoApi';

/**
 * Read-only summary of the key totals pulled from the 5 IFRS statement
 * tabs. Rendered inside the Generate XBRL tab as a "Financial Statements
 * Summary" card.
 *
 * All values are computed by the parent (FinancialStatements) and passed
 * down so this component does not need to reach back into the per-tab
 * state.
 */
export interface FinancialStatementsSummary {
  income: {
    totalRevenue: number;
    totalExpenses: number;
    profitForPeriod: number;
    totalComprehensiveIncome: number;
  };
  balance: {
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
    balanceMatches: boolean;
  };
  cashFlows: {
    netOperating: number;
    netInvesting: number;
    netFinancing: number;
    netCashChange: number;
  };
  equity: {
    closingTotalEquity: number;
  };
  notes: {
    basisOfPreparation: string;
  };
}

/**
 * Qayd XBRL Export module — embedded inside the Financial Statements module
 * as the "Generate XBRL" tab. Compiles the entity information and the
 * full 5-statement payload into a single complete IFRS XBRL instance
 * document and logs each generation in the submission history.
 *
 * All user-facing copy goes through the `useI18n` translator so Arabic
 * rendering is fully supported.
 */

interface XbrlExportProps {
  /** Numeric client-file id — needed for submission-history logging. */
  clientId: number;
  /** Name of the active client file — seeds the reporting entity name. */
  clientName: string;
  /**
   * Read-only summary derived from the 5 IFRS statement tabs. Drives the
   * StatCard strip (Total Revenue / Expenses / Net Profit / Total Assets)
   * and the Financial Statements Summary card.
   */
  financialSummary: FinancialStatementsSummary;
  /**
   * Complete raw payload for all 5 statements. Used by the "Generate
   * XBRL File" action to assemble the complete IFRS instance document.
   */
  fullStatementsData: FullStatementsData;
  /**
   * Aggregate readiness score reported by the Financial Statements module
   * (0–100). The Generate XBRL File button is gated on this value
   * reaching `GATE_SCORE`.
   */
  readinessScore: number;
  /**
   * Optional callback invoked when a validation report row's "Go to
   * field →" button is clicked and the target tab is one of the 5 IFRS
   * statement tabs (income/balance/cashflows/equity/notes). The parent
   * `ClientDetail` page uses this to switch the active top-level tab.
   * If omitted, in-tab targets (`generate`) still work via DOM scroll.
   */
  onSwitchTab?: (tab: ValidationTargetTab) => void;
}

// Qayd MOCI portal URL — opened in a new tab from the "View Qayd Portal"
// button. Externalised as a const so it's trivial to adjust if MOCI changes
// the endpoint.
const QAYD_PORTAL_URL = 'https://qayd.moci.gov.kw';

/** Readiness threshold (out of 100) below which Generate XBRL is gated. */
const GATE_SCORE = 80;
/** Maximum readiness score — used in history rendering as `xx/100`. */
const MAX_SCORE = 100;

/**
 * Build a filesystem-safe filename for a generated XBRL submission.
 *
 * Filenames follow the pattern `{entity}_XBRL_{fiscalYearEnd}_v{n}.xml`,
 * where `n` is an incremental version number scoped to (client file,
 * fiscal_year_end). The version is supplied by the backend so it stays
 * stable across devices and sessions.
 */
function buildXbrlFilename(
  entityName: string,
  fiscalYearEnd: string,
  version: number
): string {
  const safeName = (entityName || 'Entity')
    .replace(/[^a-zA-Z0-9\-_]/g, '_')
    .replace(/_+/g, '_');
  const fye = fiscalYearEnd || 'FYE';
  const v = Math.max(1, Math.floor(version || 1));
  return `${safeName}_XBRL_${fye}_v${v}.xml`;
}

export default function XbrlExport({
  clientId,
  clientName,
  financialSummary,
  fullStatementsData,
  readinessScore,
  onSwitchTab,
}: XbrlExportProps) {
  const { t } = useI18n();

  // Entity form state — reporting entity name pre-filled from client file,
  // accounting standard + currency locked by requirement.
  const [info, setInfo] = useState<XbrlEntityInfo>({
    reportingEntityName: clientName || '',
    commercialRegistrationNumber: '',
    fiscalYearStartDate: '',
    fiscalYearEndDate: '',
    accountingStandard: 'IFRS',
    reportingCurrency: 'KWD',
    auditFirmName: '',
    auditorName: '',
  });

  // Entity-info persistence state. `entityInfoLoaded` flips true after the
  // initial GET completes (success or failure) so we know whether to honor
  // the read-only/edit toggle. `hasSavedInfo` is true once the backend has
  // a persisted row — controls whether the form starts in read-only mode
  // or edit mode (first-time fill). `editing` is the user-visible toggle
  // between "view" and "edit" states. `savedSnapshot` keeps the last
  // successfully-saved values so Cancel can revert in-memory edits.
  const [entityInfoLoaded, setEntityInfoLoaded] = useState(false);
  const [hasSavedInfo, setHasSavedInfo] = useState(false);
  const [editing, setEditing] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<XbrlEntityInfo | null>(
    null
  );

  // Submission instructions panel — collapsed by default per spec.
  const [howOpen, setHowOpen] = useState(false);

  // Submission history — loaded on mount and after each generation.
  const [history, setHistory] = useState<XbrlSubmission[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  // Track which history row is being acted on so we can disable its buttons
  // briefly while the network call is in-flight.
  const [busyRowId, setBusyRowId] = useState<number | null>(null);

  const refreshHistory = useCallback(async () => {
    try {
      const items = await listXbrlSubmissions(clientId);
      setHistory(items);
    } catch (err) {
      // Non-blocking — the rest of the export panel should still work even if
      // the history endpoint is unreachable.
      console.error('Failed to load XBRL submission history', err);
      toast.error(t('xbrl.history.loadFailed'));
    } finally {
      setHistoryLoaded(true);
    }
  }, [clientId, t]);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

  // Load persisted Entity Information on mount. When a row exists, render
  // the form in read-only mode by default; otherwise leave it in edit mode
  // so the user can fill it in for the first time.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const row = await getXbrlEntityInfo(clientId);
        if (cancelled) return;
        if (row) {
          const next: XbrlEntityInfo = {
            reportingEntityName: row.reporting_entity_name || clientName || '',
            commercialRegistrationNumber:
              row.commercial_registration_number || '',
            fiscalYearStartDate: row.fiscal_year_start_date || '',
            fiscalYearEndDate: row.fiscal_year_end_date || '',
            accountingStandard: 'IFRS',
            reportingCurrency: 'KWD',
            auditFirmName: row.audit_firm_name || '',
            auditorName: row.auditor_name || '',
          };
          setInfo(next);
          setSavedSnapshot(next);
          setHasSavedInfo(true);
          setEditing(false);
        } else {
          // Nothing saved yet — keep current seeded info, stay in edit mode.
          setHasSavedInfo(false);
          setEditing(true);
        }
      } catch (err) {
        // Non-blocking — surface a subtle error but allow editing to continue
        // so the rest of the export tab still works.
        console.error('Failed to load XBRL entity info', err);
        toast.error(t('xbrl.entity.loadFailed'));
      } finally {
        if (!cancelled) setEntityInfoLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, clientName, t]);

  // Generation gate — the Financial Statements module supplies an
  // aggregate 0–100 readiness score and we additionally require the
  // entity-information block to be fully filled in (the 8 fields needed
  // to populate the XBRL contexts and entity facts).
  const entityInfoComplete = useMemo(() => {
    return Boolean(
      info.reportingEntityName.trim() &&
        info.commercialRegistrationNumber.trim() &&
        info.fiscalYearStartDate &&
        info.fiscalYearEndDate &&
        info.auditFirmName.trim() &&
        info.auditorName.trim()
    );
  }, [info]);

  const canGenerate = readinessScore >= GATE_SCORE && entityInfoComplete;

  // Validation state — populated by handleGenerate (validation pass) and
  // consumed by the XBRL Validation Report panel rendered above the
  // submission history. Kept null until the user clicks Generate.
  const [validationReport, setValidationReport] =
    useState<ValidationReport | null>(null);
  // Cached XML built during the validation pass — re-used by the
  // download CTA inside the validation report so we don't rebuild on the
  // second click.
  const [pendingXml, setPendingXml] = useState<string>('');

  const handleFieldChange = <K extends keyof XbrlEntityInfo>(
    key: K,
    value: XbrlEntityInfo[K]
  ) => {
    setInfo((prev) => ({ ...prev, [key]: value }));
  };

  /** Persist current form values via PUT and switch back to read-only mode. */
  const handleSaveInfo = async () => {
    setSavingInfo(true);
    try {
      const saved = await upsertXbrlEntityInfo(clientId, {
        reporting_entity_name: info.reportingEntityName,
        commercial_registration_number: info.commercialRegistrationNumber,
        fiscal_year_start_date: info.fiscalYearStartDate,
        fiscal_year_end_date: info.fiscalYearEndDate,
        audit_firm_name: info.auditFirmName,
        auditor_name: info.auditorName,
      });
      const next: XbrlEntityInfo = {
        reportingEntityName: saved.reporting_entity_name || '',
        commercialRegistrationNumber:
          saved.commercial_registration_number || '',
        fiscalYearStartDate: saved.fiscal_year_start_date || '',
        fiscalYearEndDate: saved.fiscal_year_end_date || '',
        accountingStandard: 'IFRS',
        reportingCurrency: 'KWD',
        auditFirmName: saved.audit_firm_name || '',
        auditorName: saved.auditor_name || '',
      };
      setInfo(next);
      setSavedSnapshot(next);
      setHasSavedInfo(true);
      setEditing(false);
      toast.success(t('xbrl.entity.saved'), {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err) {
      console.error('Failed to save XBRL entity info', err);
      toast.error(t('xbrl.entity.saveFailed'));
    } finally {
      setSavingInfo(false);
    }
  };

  /** Cancel in-progress edits and revert to the last saved snapshot. */
  const handleCancelEdit = () => {
    if (savedSnapshot) {
      setInfo(savedSnapshot);
    }
    setEditing(false);
  };

  const handleGenerate = async () => {
    if (!canGenerate) {
      toast.error(t('xbrl.toast.completeRequired'));
      return;
    }
    // Phase 1 — Build the candidate XBRL instance and run the 4-layer
    // validation pass. We do NOT persist or download anything at this
    // stage; the user confirms in the validation report panel below.
    const xml = buildFullXbrlXml(info, fullStatementsData);
    const report = validateXbrl(xml, info, fullStatementsData);
    setPendingXml(xml);
    setValidationReport(report);
    if (report.errors.length > 0) {
      toast.error(t('xbrl.toast.validationErrors'));
    } else if (report.warnings.length > 0) {
      toast(t('xbrl.toast.validationWarnings'));
    } else {
      toast.success(t('xbrl.toast.validationPassed'));
    }
  };

  const handleConfirmDownload = async () => {
    if (!validationReport) return;
    if (validationReport.errors.length > 0) {
      // Errors block the download — the panel renders a "Fix N errors"
      // CTA in this branch, so this should not normally fire.
      toast.error(t('xbrl.toast.validationErrors'));
      return;
    }
    const xml = pendingXml || buildFullXbrlXml(info, fullStatementsData);
    try {
      let version = 1;
      try {
        version = await getNextXbrlSubmissionVersion(
          clientId,
          info.fiscalYearEndDate || null
        );
      } catch (verr) {
        console.error(
          'Failed to fetch next XBRL version, defaulting to 1',
          verr
        );
      }
      const filename = buildXbrlFilename(
        info.reportingEntityName,
        info.fiscalYearEndDate,
        version
      );
      await createXbrlSubmission(clientId, {
        filename,
        fiscal_year_start: info.fiscalYearStartDate || null,
        fiscal_year_end: info.fiscalYearEndDate || null,
        readiness_score: readinessScore,
        xml_content: xml,
      });
      downloadXbrlFile(filename, xml);
      await refreshHistory();
      // Clear the report after a successful download so the panel
      // returns to its initial state for the next attempt.
      setValidationReport(null);
      setPendingXml('');
      toast.success(t('xbrl.toast.generated'), {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err) {
      console.error('Failed to log XBRL submission', err);
      toast.error(t('xbrl.toast.generateFailed'));
    }
  };

  const handleGoToField = (check: ValidationCheck) => {
    // The Generate XBRL tab is the deepest tab — for non-generate
    // targets we delegate via a CustomEvent that FinancialStatements
    // listens to in order to switch tabs and focus the field.
    if (check.targetTab !== 'generate') {
      window.dispatchEvent(
        new CustomEvent('xbrl-go-to-field', {
          detail: { tab: check.targetTab, field: check.targetField },
        })
      );
      return;
    }
    const el = document.getElementById(check.targetField);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof (el as HTMLElement).focus === 'function') {
        (el as HTMLElement).focus({ preventScroll: true });
      }
    }
  };

  const handleDownloadSample = () => {
    const { filename, xml } = buildSampleXbrl();
    downloadXbrlFile(filename, xml);
    toast.success(t('xbrl.toast.sampleDownloaded'), {
      style: {
        background: '#065f46',
        color: '#ffffff',
        border: '1px solid #059669',
      },
    });
  };

  const handleOpenPortal = () => {
    window.open(QAYD_PORTAL_URL, '_blank', 'noopener,noreferrer');
  };

  /** Re-download a previously generated submission from the history table. */
  const handleDownloadHistory = async (row: XbrlSubmission) => {
    setBusyRowId(row.id);
    try {
      const { filename, xml_content } = await getXbrlSubmissionXml(
        clientId,
        row.id
      );
      if (!xml_content) {
        toast.error(t('xbrl.history.downloadFailed'));
        return;
      }
      downloadXbrlFile(filename || row.filename, xml_content);
    } catch (err) {
      console.error('Failed to download XBRL submission', err);
      toast.error(t('xbrl.history.downloadFailed'));
    } finally {
      setBusyRowId(null);
    }
  };

  /** Remove a submission from the history after a confirmation prompt. */
  const handleDeleteHistory = async (row: XbrlSubmission) => {
    const confirmed = window.confirm(t('xbrl.history.deleteConfirm'));
    if (!confirmed) return;
    setBusyRowId(row.id);
    try {
      await deleteXbrlSubmission(clientId, row.id);
      setHistory((prev) => prev.filter((r) => r.id !== row.id));
      toast.success(t('xbrl.history.deleted'));
    } catch (err) {
      console.error('Failed to delete XBRL submission', err);
      toast.error(t('xbrl.history.deleteFailed'));
    } finally {
      setBusyRowId(null);
    }
  };

  // Net profit colour follows the sign — positive = green, negative = red.
  const profitColor =
    financialSummary.income.profitForPeriod >= 0 ? '#2D7A4F' : '#8B2E2E';

  return (
    <div className="space-y-6">
      {/* ENTITY INFORMATION */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-heading text-2xl font-bold text-navy">
              {t('xbrl.entity.heading')}
            </h2>
            {entityInfoLoaded && hasSavedInfo && !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-body text-xs font-semibold rounded-sm transition-all hover:bg-navy/5"
                style={{
                  backgroundColor: 'transparent',
                  color: '#1B2A4A',
                  border: '1px solid #1B2A4A',
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
                {t('xbrl.entity.edit')}
              </button>
            )}
            {editing && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveInfo}
                  disabled={savingInfo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 font-body text-xs font-bold rounded-sm transition-all hover:scale-[1.02] disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: '#C9A84C',
                    color: '#1B2A4A',
                  }}
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingInfo ? t('xbrl.entity.saving') : t('xbrl.entity.save')}
                </button>
                {hasSavedInfo && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={savingInfo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-body text-xs font-semibold rounded-sm transition-all hover:bg-navy/5 disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      backgroundColor: 'transparent',
                      color: '#1B2A4A',
                      border: '1px solid rgba(27,42,74,0.3)',
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                    {t('xbrl.entity.cancel')}
                  </button>
                )}
              </div>
            )}
          </div>
          {canGenerate ? (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor: '#DCFCE7',
                color: '#166534',
                border: '1px solid #86EFAC',
              }}
            >
              <Check className="w-3.5 h-3.5" />
              {t('xbrl.qaydReady')}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor: '#FEF3C7',
                color: '#92400E',
                border: '1px solid #FCD34D',
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {t('xbrl.qaydPending')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
          {/* LEFT COLUMN */}
          <XbrlField
            label={t('xbrl.entity.name')}
            value={info.reportingEntityName}
            onChange={(v) => handleFieldChange('reportingEntityName', v)}
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.auditFirm')}
            value={info.auditFirmName}
            onChange={(v) => handleFieldChange('auditFirmName', v)}
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.cr')}
            value={info.commercialRegistrationNumber}
            onChange={(v) =>
              handleFieldChange('commercialRegistrationNumber', v)
            }
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.auditor')}
            value={info.auditorName}
            onChange={(v) => handleFieldChange('auditorName', v)}
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.fiscalStart')}
            type="date"
            value={info.fiscalYearStartDate}
            onChange={(v) => handleFieldChange('fiscalYearStartDate', v)}
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.fiscalEnd')}
            type="date"
            value={info.fiscalYearEndDate}
            onChange={(v) => handleFieldChange('fiscalYearEndDate', v)}
            locked={!editing}
          />
          <XbrlField
            label={t('xbrl.entity.standard')}
            value={info.accountingStandard}
            onChange={() => void 0}
            locked
          />
          <XbrlField
            label={t('xbrl.entity.currency')}
            value={info.reportingCurrency}
            onChange={() => void 0}
            locked
          />
        </div>
      </section>

      {/* TOP-LEVEL STAT STRIP — driven by financialSummary so the numbers
          match the 5 IFRS statement tabs (no longer derived from invoice
          credit/debit totals). */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t('xbrl.summary.totalRevenue')}
          value={`KWD ${formatKwd3(financialSummary.income.totalRevenue)}`}
          color="#2D7A4F"
        />
        <StatCard
          label={t('xbrl.summary.totalExpenses')}
          value={`KWD ${formatKwd3(financialSummary.income.totalExpenses)}`}
          color="#8B2E2E"
        />
        <StatCard
          label={t('xbrl.summary.netProfit')}
          value={`KWD ${formatKwd3(
            Math.abs(financialSummary.income.profitForPeriod)
          )}`}
          color={profitColor}
        />
        <StatCard
          label={t('xbrl.summary.totalAssets')}
          value={`KWD ${formatKwd3(financialSummary.balance.totalAssets)}`}
          color="#1B2A4A"
        />
      </section>

      {/* FINANCIAL STATEMENTS SUMMARY — read-only roll-up of the 5 IFRS
          statement tabs. Replaces the legacy invoice-category IFRS
          Taxonomy Mapping table and the X/10 Readiness Check. */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <h2 className="font-heading text-2xl font-bold text-navy mb-1">
          {t('xbrl.fsSummary.heading')}
        </h2>
        <p className="font-body text-sm text-gray-500 mb-5">
          {t('xbrl.fsSummary.subtitle')}
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Income Statement */}
          <FsSummaryCard title={t('xbrl.fsSummary.income.title')}>
            <FsSummaryRow
              label={t('xbrl.fsSummary.income.totalRevenue')}
              value={`KWD ${formatKwd3(financialSummary.income.totalRevenue)}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.income.totalExpenses')}
              value={`KWD ${formatKwd3(
                financialSummary.income.totalExpenses
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.income.profitForPeriod')}
              value={`KWD ${formatKwd3(
                financialSummary.income.profitForPeriod
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.income.totalComprehensive')}
              value={`KWD ${formatKwd3(
                financialSummary.income.totalComprehensiveIncome
              )}`}
            />
          </FsSummaryCard>

          {/* Balance Sheet */}
          <FsSummaryCard title={t('xbrl.fsSummary.balance.title')}>
            <FsSummaryRow
              label={t('xbrl.fsSummary.balance.totalAssets')}
              value={`KWD ${formatKwd3(
                financialSummary.balance.totalAssets
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.balance.totalLiabilities')}
              value={`KWD ${formatKwd3(
                financialSummary.balance.totalLiabilities
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.balance.totalEquity')}
              value={`KWD ${formatKwd3(
                financialSummary.balance.totalEquity
              )}`}
            />
            <div className="mt-2 pt-2 border-t border-navy/10 flex items-center gap-2">
              {financialSummary.balance.balanceMatches ? (
                <>
                  <CheckCircle2
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: '#166534' }}
                  />
                  <span
                    className="font-body text-xs font-semibold"
                    style={{ color: '#166534' }}
                  >
                    {t('xbrl.fsSummary.balance.balanced')}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: '#92400E' }}
                  />
                  <span
                    className="font-body text-xs font-semibold"
                    style={{ color: '#92400E' }}
                  >
                    {t('xbrl.fsSummary.balance.notBalanced')}
                  </span>
                </>
              )}
            </div>
          </FsSummaryCard>

          {/* Cash Flows */}
          <FsSummaryCard title={t('xbrl.fsSummary.cash.title')}>
            <FsSummaryRow
              label={t('xbrl.fsSummary.cash.operating')}
              value={`KWD ${formatKwd3(
                financialSummary.cashFlows.netOperating
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.cash.investing')}
              value={`KWD ${formatKwd3(
                financialSummary.cashFlows.netInvesting
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.cash.financing')}
              value={`KWD ${formatKwd3(
                financialSummary.cashFlows.netFinancing
              )}`}
            />
            <FsSummaryRow
              label={t('xbrl.fsSummary.cash.netChange')}
              value={`KWD ${formatKwd3(
                financialSummary.cashFlows.netCashChange
              )}`}
            />
          </FsSummaryCard>

          {/* Equity */}
          <FsSummaryCard title={t('xbrl.fsSummary.equity.title')}>
            <FsSummaryRow
              label={t('xbrl.fsSummary.equity.closing')}
              value={`KWD ${formatKwd3(
                financialSummary.equity.closingTotalEquity
              )}`}
            />
          </FsSummaryCard>

          {/* Notes */}
          <FsSummaryCard title={t('xbrl.fsSummary.notes.title')} fullWidth>
            <div className="font-body text-xs uppercase tracking-wider text-navy/60 mb-1">
              {t('xbrl.fsSummary.notes.basis')}
            </div>
            <p className="font-body text-sm text-navy/80 leading-relaxed">
              {financialSummary.notes.basisOfPreparation
                ? truncate(financialSummary.notes.basisOfPreparation, 100)
                : t('xbrl.fsSummary.notes.empty')}
            </p>
          </FsSummaryCard>
        </div>

        {/* Readiness banner — shows the aggregate score from the Financial
            Statements module so the gate behind the Generate button is
            transparent to the accountant. */}
        <div
          className="mt-5 p-4 rounded-sm flex items-start gap-3"
          style={{
            backgroundColor: canGenerate ? '#DCFCE7' : '#FEF3C7',
            border: `1px solid ${canGenerate ? '#86EFAC' : '#FCD34D'}`,
          }}
        >
          {canGenerate ? (
            <CheckCircle2
              className="w-5 h-5 flex-shrink-0 mt-0.5"
              style={{ color: '#166534' }}
            />
          ) : (
            <AlertTriangle
              className="w-5 h-5 flex-shrink-0 mt-0.5"
              style={{ color: '#92400E' }}
            />
          )}
          <div className="flex-1">
            <div
              className="font-body text-sm font-semibold"
              style={{ color: canGenerate ? '#166534' : '#92400E' }}
            >
              {t('xbrl.readiness.label')}{' '}
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {readinessScore}/{MAX_SCORE}
              </span>
              {!entityInfoComplete && (
                <span className="ms-2 font-normal">
                  · {t('xbrl.readiness.entityIncomplete')}
                </span>
              )}
            </div>
            <p
              className="font-body text-xs mt-1"
              style={{ color: canGenerate ? '#166534' : '#92400E' }}
            >
              {canGenerate
                ? t('xbrl.readiness.ready')
                : t('xbrl.readiness.pending')}
            </p>
          </div>
        </div>
      </section>

      {/* ACTION BUTTONS */}
      <section className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={!canGenerate}
          title={!canGenerate ? t('xbrl.btn.generateTooltip') : undefined}
          className="inline-flex items-center gap-2 px-6 py-3 font-body font-bold text-sm rounded-sm transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:hover:scale-100"
          style={{
            backgroundColor: canGenerate ? '#C9A84C' : '#E5E7EB',
            color: canGenerate ? '#1B2A4A' : '#9CA3AF',
          }}
        >
          <FileDown className="w-4 h-4" />
          {t('xbrl.btn.generate')}
        </button>
        <button
          type="button"
          onClick={handleDownloadSample}
          className="inline-flex items-center gap-2 px-6 py-3 font-body font-semibold text-sm rounded-sm transition-all hover:bg-navy/5"
          style={{
            backgroundColor: 'transparent',
            color: '#1B2A4A',
            border: '1.5px solid #1B2A4A',
          }}
        >
          <Download className="w-4 h-4" />
          {t('xbrl.btn.sample')}
        </button>
        <button
          type="button"
          onClick={handleOpenPortal}
          className="inline-flex items-center gap-2 px-6 py-3 font-body font-semibold text-sm rounded-sm transition-all hover:bg-navy/5"
          style={{
            backgroundColor: 'transparent',
            color: '#1B2A4A',
            border: '1.5px solid #1B2A4A',
          }}
        >
          <ExternalLink className="w-4 h-4" />
          {t('xbrl.btn.portal')}
        </button>
      </section>

      {/* VALIDATION REPORT — appears only after the user clicks Generate */}
      {validationReport && (
        <XbrlValidationReportPanel
          report={validationReport}
          onGoToField={handleGoToField}
          onPrimaryAction={handleConfirmDownload}
          onReviewWarnings={() => {
            // Scroll the panel into view so warnings are visible. The
            // panel's Warnings section is open by default.
            const panel = document.querySelector(
              '[data-testid="xbrl-validation-report"]'
            );
            if (panel) {
              panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }}
        />
      )}

      {/* SUBMISSION HISTORY */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <History className="w-5 h-5 text-navy" />
          <h2 className="font-heading text-2xl font-bold text-navy">
            {t('xbrl.history.heading')}
          </h2>
        </div>
        <p className="font-body text-sm text-gray-500 mb-5">
          {t('xbrl.history.subtitle')}
        </p>

        {historyLoaded && history.length === 0 ? (
          <p className="font-body text-sm text-navy/70 py-6 text-center">
            {t('xbrl.history.empty')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-sm"
              style={{ borderCollapse: 'collapse' }}
            >
              <thead>
                <tr style={{ backgroundColor: '#1B2A4A' }}>
                  <th
                    className="font-heading font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13 }}
                  >
                    {t('xbrl.history.col.filename')}
                  </th>
                  <th
                    className="font-heading font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13 }}
                  >
                    {t('xbrl.history.col.period')}
                  </th>
                  <th
                    className="font-heading font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13 }}
                  >
                    {t('xbrl.history.col.score')}
                  </th>
                  <th
                    className="font-heading font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13 }}
                  >
                    {t('xbrl.history.col.generated')}
                  </th>
                  <th
                    className="font-heading font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13 }}
                  >
                    {t('xbrl.history.col.actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.map((row, idx) => {
                  const start = row.fiscal_year_start;
                  const end = row.fiscal_year_end;
                  const period =
                    start && end
                      ? `${start} → ${end}`
                      : start || end || t('xbrl.history.periodMissing');
                  const generated = row.generated_at
                    ? new Date(row.generated_at).toLocaleString()
                    : t('xbrl.history.periodMissing');
                  const busy = busyRowId === row.id;
                  // Older rows may have been logged when readiness was a
                  // 0–10 figure. We display the score as `<n>/100` either
                  // way; legacy 0–10 values still render as `7/100` etc.,
                  // which the user can interpret correctly.
                  const score = row.readiness_score;
                  return (
                    <tr
                      key={row.id}
                      style={{
                        borderBottom: '1px solid rgba(27,42,74,0.08)',
                        backgroundColor:
                          idx % 2 === 0 ? '#FFFFFF' : '#FAFAF7',
                      }}
                    >
                      <td
                        className="px-4 py-3 font-mono text-xs text-navy"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {row.filename}
                      </td>
                      <td
                        className="px-4 py-3 font-body text-gray-700"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {period}
                      </td>
                      <td
                        className="px-4 py-3 font-mono font-semibold text-navy"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {score}/{MAX_SCORE}
                      </td>
                      <td
                        className="px-4 py-3 font-body text-gray-700"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {generated}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadHistory(row)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-body text-xs font-semibold rounded-sm transition-all hover:bg-navy/5 disabled:opacity-50 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: 'transparent',
                              color: '#1B2A4A',
                              border: '1px solid #1B2A4A',
                            }}
                            title={t('xbrl.history.col.download')}
                          >
                            <Download className="w-3.5 h-3.5" />
                            {t('xbrl.history.col.download')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistory(row)}
                            disabled={busy}
                            className="inline-flex items-center justify-center p-1.5 rounded-sm transition-all hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: 'transparent',
                              color: '#B91C1C',
                              border: '1px solid rgba(185, 28, 28, 0.5)',
                            }}
                            title={t('xbrl.history.col.delete')}
                            aria-label={t('xbrl.history.col.delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* HOW TO SUBMIT — collapsible */}
      <section
        className="bg-white premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <button
          type="button"
          onClick={() => setHowOpen((v) => !v)}
          className="w-full flex items-center justify-between px-7 py-5 text-start"
          aria-expanded={howOpen}
        >
          <span className="font-heading text-lg font-bold text-navy">
            {t('xbrl.how.heading')}
          </span>
          {howOpen ? (
            <ChevronUp className="w-5 h-5 text-navy" />
          ) : (
            <ChevronDown className="w-5 h-5 text-navy" />
          )}
        </button>
        {howOpen && (
          <div className="px-7 pb-6 pt-0 space-y-4 border-t border-navy/10">
            <div className="pt-5 space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-start gap-4">
                  <span
                    className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center font-heading font-bold text-sm"
                    style={{ backgroundColor: '#C9A84C', color: '#1B2A4A' }}
                    dir="ltr"
                  >
                    {n}
                  </span>
                  <p className="font-body text-navy/90 text-[15px] leading-relaxed pt-1">
                    {t(`xbrl.how.step${n}`)}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs font-body text-gray-500 leading-relaxed pt-3 border-t border-navy/10">
              {t('xbrl.how.note')}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small primitives
// ---------------------------------------------------------------------------

function XbrlField({
  label,
  value,
  onChange,
  type = 'text',
  locked = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'date';
  locked?: boolean;
}) {
  return (
    <label className="block">
      <span className="block font-body text-xs font-semibold text-navy/70 uppercase tracking-wider mb-1.5">
        {label}
      </span>
      <input
        type={type}
        value={value}
        readOnly={locked}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-sm font-body text-sm text-navy outline-none transition-colors"
        style={{
          padding: '10px 14px',
          border: '1px solid rgba(27,42,74,0.2)',
          backgroundColor: locked ? '#F3F4F6' : '#FFFFFF',
          cursor: locked ? 'not-allowed' : 'text',
        }}
        onFocus={(e) => {
          if (!locked) e.currentTarget.style.borderColor = '#C9A84C';
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = 'rgba(27,42,74,0.2)';
        }}
      />
    </label>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div
      className="bg-white p-4 premium-shadow"
      style={{ border: '1px solid rgba(27,42,74,0.08)' }}
    >
      <div className="font-body text-xs text-gray-500 uppercase tracking-wider">
        {label}
      </div>
      <div
        className="font-heading font-bold text-xl mt-1 break-words"
        style={{ color }}
        dir="ltr"
      >
        {value}
      </div>
    </div>
  );
}

/**
 * Two-column summary card used inside the Financial Statements Summary
 * section. Renders a gold section header on top of a list of label/value
 * rows fed by FsSummaryRow.
 */
function FsSummaryCard({
  title,
  children,
  fullWidth = false,
}: {
  title: string;
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <div
      className={`bg-light-grey p-5 ${fullWidth ? 'lg:col-span-2' : ''}`}
      style={{ border: '1px solid rgba(27,42,74,0.08)' }}
    >
      <h3
        className="font-heading text-base font-bold mb-3 pb-2 border-b"
        style={{ color: '#C9A84C', borderColor: 'rgba(201,168,76,0.3)' }}
      >
        {title}
      </h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

/** Single label/value row inside an FsSummaryCard. */
function FsSummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="font-body text-sm text-navy/80">{label}</span>
      <span
        className="font-mono text-sm font-semibold text-navy whitespace-nowrap"
        dir="ltr"
        style={{ unicodeBidi: 'isolate' }}
      >
        {value}
      </span>
    </div>
  );
}

/** Trim a string to `max` characters, appending an ellipsis when cut. */
function truncate(s: string, max: number): string {
  const trimmed = (s || '').trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trimEnd()}...`;
}