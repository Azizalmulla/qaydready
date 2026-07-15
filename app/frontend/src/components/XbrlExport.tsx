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
import type { ReadinessBreakdown } from '@/lib/clientReadiness';
import { REQUIRED_TOTALS } from '@/lib/clientReadiness';

/**
 * Read-only summary of the key totals pulled from the 5 IFRS statement
 * tabs. Rendered inside the Generate XBRL tab as a "Financial Statements
 * Summary" card.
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

interface XbrlExportProps {
  clientId: number;
  clientName: string;
  financialSummary: FinancialStatementsSummary;
  fullStatementsData: FullStatementsData;
  /**
   * 18-field readiness breakdown — the SINGLE source of truth for the
   * "X/18 · QAYD READY" badge, the Generate button gate, and the
   * submission history score column. There is no /100 score anywhere.
   */
  readiness: ReadinessBreakdown;
  onSwitchTab?: (tab: ValidationTargetTab) => void;
}

const QAYD_PORTAL_URL = 'https://qayd.moci.gov.kw';

// Calmer palette (Fix 4) ------------------------------------------------
// bronze = pending / in-progress, deep green = complete, deep red = errors.
const COLOR_BRONZE = '#B08D3F';
const COLOR_BRONZE_BG = '#F5EEDC';
const COLOR_BRONZE_BORDER = '#E1CDA0';
const COLOR_GREEN = '#2E6B4F';
const COLOR_GREEN_BG = '#E6F1EA';
const COLOR_GREEN_BORDER = '#B7D6C3';
const COLOR_RED = '#8B2E2E';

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
  readiness,
  onSwitchTab,
}: XbrlExportProps) {
  const { t } = useI18n();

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

  const [entityInfoLoaded, setEntityInfoLoaded] = useState(false);
  const [hasSavedInfo, setHasSavedInfo] = useState(false);
  const [editing, setEditing] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<XbrlEntityInfo | null>(
    null
  );

  const [howOpen, setHowOpen] = useState(false);

  const [history, setHistory] = useState<XbrlSubmission[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [busyRowId, setBusyRowId] = useState<number | null>(null);

  const refreshHistory = useCallback(async () => {
    try {
      const items = await listXbrlSubmissions(clientId);
      setHistory(items);
    } catch (err) {
      console.error('Failed to load XBRL submission history', err);
      toast.error(t('xbrl.history.loadFailed'));
    } finally {
      setHistoryLoaded(true);
    }
  }, [clientId, t]);

  useEffect(() => {
    refreshHistory();
  }, [refreshHistory]);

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
          setHasSavedInfo(false);
          setEditing(true);
        }
      } catch (err) {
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

  // The Generate XBRL button is gated on ALL 18 fields being filled.
  // Entity-info completeness is implied by readiness.entity being 6/6 —
  // we still additionally require the two structural fields (name + CR
  // number) so the generated XBRL always has a valid contextRef target.
  const entityInfoComplete = useMemo(() => {
    return Boolean(
      info.reportingEntityName.trim() &&
        info.commercialRegistrationNumber.trim()
    );
  }, [info]);

  const canGenerate = readiness.isReady && entityInfoComplete;

  const [validationReport, setValidationReport] =
    useState<ValidationReport | null>(null);
  const [pendingXml, setPendingXml] = useState<string>('');

  const handleFieldChange = <K extends keyof XbrlEntityInfo>(
    key: K,
    value: XbrlEntityInfo[K]
  ) => {
    setInfo((prev) => ({ ...prev, [key]: value }));
  };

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
          background: COLOR_GREEN,
          color: '#ffffff',
          border: `1px solid ${COLOR_GREEN}`,
        },
      });
    } catch (err) {
      console.error('Failed to save XBRL entity info', err);
      toast.error(t('xbrl.entity.saveFailed'));
    } finally {
      setSavingInfo(false);
    }
  };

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
        // Log the 18-field readiness (0..18) so the history table
        // stays consistent with the rest of the app.
        readiness_score: readiness.filled,
        xml_content: xml,
      });
      downloadXbrlFile(filename, xml);
      await refreshHistory();
      setValidationReport(null);
      setPendingXml('');
      toast.success(t('xbrl.toast.generated'), {
        style: {
          background: COLOR_GREEN,
          color: '#ffffff',
          border: `1px solid ${COLOR_GREEN}`,
        },
      });
    } catch (err) {
      console.error('Failed to log XBRL submission', err);
      toast.error(t('xbrl.toast.generateFailed'));
    }
  };

  const handleGoToField = (check: ValidationCheck) => {
    if (check.targetTab !== 'generate') {
      if (onSwitchTab) {
        onSwitchTab(check.targetTab);
      }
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
        background: COLOR_GREEN,
        color: '#ffffff',
        border: `1px solid ${COLOR_GREEN}`,
      },
    });
  };

  const handleOpenPortal = () => {
    window.open(QAYD_PORTAL_URL, '_blank', 'noopener,noreferrer');
  };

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

  const profitColor =
    financialSummary.income.profitForPeriod >= 0 ? COLOR_GREEN : COLOR_RED;

  const readyBadgeStyles = canGenerate
    ? {
        backgroundColor: COLOR_GREEN_BG,
        color: COLOR_GREEN,
        border: `1px solid ${COLOR_GREEN_BORDER}`,
      }
    : {
        backgroundColor: COLOR_BRONZE_BG,
        color: COLOR_BRONZE,
        border: `1px solid ${COLOR_BRONZE_BORDER}`,
      };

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
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
            style={readyBadgeStyles}
          >
            {canGenerate ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
              {readiness.filled}/{readiness.total}
            </span>
            {canGenerate
              ? ` · ${t('xbrl.qaydReady')}`
              : ` · ${t('xbrl.qaydPending')}`}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
          <XbrlField
            label={`${t('xbrl.entity.name')} · ${t('xbrl.required')}`}
            value={info.reportingEntityName}
            onChange={(v) => handleFieldChange('reportingEntityName', v)}
            locked={!editing}
          />
          <XbrlField
            label={`${t('xbrl.entity.auditFirm')} · ${t('xbrl.required')}`}
            value={info.auditFirmName}
            onChange={(v) => handleFieldChange('auditFirmName', v)}
            locked={!editing}
          />
          <XbrlField
            label={`${t('xbrl.entity.cr')} · ${t('xbrl.required')}`}
            value={info.commercialRegistrationNumber}
            onChange={(v) =>
              handleFieldChange('commercialRegistrationNumber', v)
            }
            locked={!editing}
          />
          <XbrlField
            label={`${t('xbrl.entity.auditor')} · ${t('xbrl.required')}`}
            value={info.auditorName}
            onChange={(v) => handleFieldChange('auditorName', v)}
            locked={!editing}
          />
          <XbrlField
            label={`${t('xbrl.entity.fiscalStart')} · ${t('xbrl.required')}`}
            type="date"
            value={info.fiscalYearStartDate}
            onChange={(v) => handleFieldChange('fiscalYearStartDate', v)}
            locked={!editing}
          />
          <XbrlField
            label={`${t('xbrl.entity.fiscalEnd')} · ${t('xbrl.required')}`}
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

      {/* TOP-LEVEL STAT STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t('xbrl.summary.totalRevenue')}
          value={`KWD ${formatKwd3(financialSummary.income.totalRevenue)}`}
          color={COLOR_GREEN}
        />
        <StatCard
          label={t('xbrl.summary.totalExpenses')}
          value={`KWD ${formatKwd3(financialSummary.income.totalExpenses)}`}
          color={COLOR_RED}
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

      {/* FINANCIAL STATEMENTS SUMMARY */}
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
                    style={{ color: COLOR_GREEN }}
                  />
                  <span
                    className="font-body text-xs font-semibold"
                    style={{ color: COLOR_GREEN }}
                  >
                    {t('xbrl.fsSummary.balance.balanced')}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: COLOR_BRONZE }}
                  />
                  <span
                    className="font-body text-xs font-semibold"
                    style={{ color: COLOR_BRONZE }}
                  >
                    {t('xbrl.fsSummary.balance.notBalanced')}
                  </span>
                </>
              )}
            </div>
          </FsSummaryCard>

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

          <FsSummaryCard title={t('xbrl.fsSummary.equity.title')}>
            <FsSummaryRow
              label={t('xbrl.fsSummary.equity.closing')}
              value={`KWD ${formatKwd3(
                financialSummary.equity.closingTotalEquity
              )}`}
            />
          </FsSummaryCard>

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

        {/* Readiness banner — 18-field breakdown, no /100 anywhere. */}
        <div
          className="mt-5 p-4 rounded-sm flex items-start gap-3"
          style={{
            backgroundColor: canGenerate ? COLOR_GREEN_BG : COLOR_BRONZE_BG,
            border: `1px solid ${
              canGenerate ? COLOR_GREEN_BORDER : COLOR_BRONZE_BORDER
            }`,
          }}
        >
          {canGenerate ? (
            <CheckCircle2
              className="w-5 h-5 flex-shrink-0 mt-0.5"
              style={{ color: COLOR_GREEN }}
            />
          ) : (
            <AlertTriangle
              className="w-5 h-5 flex-shrink-0 mt-0.5"
              style={{ color: COLOR_BRONZE }}
            />
          )}
          <div className="flex-1">
            <div
              className="font-body text-sm font-semibold"
              style={{ color: canGenerate ? COLOR_GREEN : COLOR_BRONZE }}
            >
              {t('xbrl.readiness.label')}{' '}
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {readiness.filled}/{readiness.total}
              </span>
              {!entityInfoComplete && (
                <span className="ms-2 font-normal">
                  · {t('xbrl.readiness.entityIncomplete')}
                </span>
              )}
            </div>
            <p
              className="font-body text-xs mt-1"
              style={{ color: canGenerate ? COLOR_GREEN : COLOR_BRONZE }}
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

      {validationReport && (
        <XbrlValidationReportPanel
          report={validationReport}
          onGoToField={handleGoToField}
          onPrimaryAction={handleConfirmDownload}
          onReviewWarnings={() => {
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
                  // Historical rows may have been logged with a 0-100
                  // score under the old system. Normalize any value above
                  // 18 as "18-scale unknown" and render `— / 18` so the
                  // history stays consistent with the 18-field system.
                  const rawScore = row.readiness_score;
                  const scoreLabel =
                    typeof rawScore === 'number' &&
                    rawScore >= 0 &&
                    rawScore <= REQUIRED_TOTALS.total
                      ? `${rawScore}/${REQUIRED_TOTALS.total}`
                      : `—/${REQUIRED_TOTALS.total}`;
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
                        {scoreLabel}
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
                              color: COLOR_RED,
                              border: `1px solid ${COLOR_RED}80`,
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

function truncate(s: string, max: number): string {
  const trimmed = (s || '').trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max).trimEnd()}...`;
}