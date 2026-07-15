/**
 * FinancialStatements — IFRS-aligned reporting module with 6 sub-tabs:
 *
 *   1. Income Statement (Statement of Profit or Loss & OCI)
 *   2. Balance Sheet (Statement of Financial Position)
 *   3. Cash Flows
 *   4. Equity (Statement of Changes in Equity)
 *   5. Notes
 *   6. Generate XBRL — embeds the existing XbrlExport component which
 *      already owns Entity Info + generate buttons + submission history
 *      + How-to-Submit accordion. We wrap it here so behaviour stays
 *      bit-for-bit identical for that tab.
 *
 * AI-assisted document upload (added incrementally):
 *   Each of the 5 statement tabs now exposes a `StatementExtractUpload`
 *   drop zone at the top. After extraction, returned values are merged
 *   into the form with confidence dots rendered next to each input.
 *   For invoice-prepopulated fields on the Income Statement (Revenue,
 *   Cost of Sales) a conflict prompt is shown when the extracted value
 *   materially differs (>= 1% or >= 1.000 KWD) from the invoice value;
 *   the user picks whether to keep the invoice number or accept the AI
 *   one. The Notes tab routes extracted text into the matching free-text
 *   fields.
 */
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import XbrlExport from '@/components/XbrlExport';
import StatementExtractUpload, {
  ConfidenceDot,
} from '@/components/StatementExtractUpload';
import type { InvoiceRow } from '@/components/InvoiceTable';
import {
  getFinancialStatements,
  saveFinancialStatements,
  type FinStatementMap,
  type ExtractResponse,
} from '@/lib/financialStatementsApi';
import { getXbrlEntityInfo } from '@/lib/xbrlEntityInfoApi';
import { useI18n } from '@/contexts/I18nContext';
import { computeReadiness } from '@/lib/clientReadiness';

export type FinancialStatementsSubTab =
  | 'income'
  | 'balance'
  | 'cashflows'
  | 'equity'
  | 'notes'
  | 'generate';

type SubTab = FinancialStatementsSubTab;

interface FinancialStatementsProps {
  clientId: number;
  clientName: string;
  invoices: InvoiceRow[];
  totals: { credit_total: number; debit_total: number };
  /**
   * When provided, the parent owns which sub-section is visible. The
   * internal sub-tab strip is hidden because the parent surfaces those
   * tabs at the page level (e.g. ClientDetail unifies Invoices + the 6
   * financial sub-tabs into a single 7-tab top bar).
   */
  activeSubTab?: SubTab;
}

// ---------------------------------------------------------------------------
// IFRS line-item dictionaries. Keys are short, stable identifiers used as
// JSONB keys server-side; `tag` is the IFRS taxonomy element shown under
// each input and consumed downstream by the XBRL generator.
// ---------------------------------------------------------------------------
interface LineItem {
  key: string;
  label: string;
  tag: string;
}

// Mapping from line-item key → i18n translation key. Used at render time
// so labels follow the active language.
const LI_I18N: Record<string, string> = {
  revenue: 'fs.li.revenue',
  other_income: 'fs.li.otherIncome',
  cost_of_sales: 'fs.li.costOfSales',
  distribution_costs: 'fs.li.distributionCosts',
  administrative_expenses: 'fs.li.administrativeExpenses',
  other_expenses: 'fs.li.otherExpenses',
  finance_income: 'fs.li.financeIncome',
  finance_costs: 'fs.li.financeCosts',
  share_of_profit_associates: 'fs.li.shareOfProfit',
  income_tax_expense: 'fs.li.incomeTax',
  revaluation_surplus: 'fs.li.revaluationSurplus',
  remeasurement_dbp: 'fs.li.remeasurement',
  ppe: 'fs.li.ppe',
  investment_property: 'fs.li.investmentProperty',
  intangible_assets: 'fs.li.intangibles',
  goodwill: 'fs.li.goodwill',
  investments_associates: 'fs.li.investmentsAssociates',
  other_financial_assets_nc: 'fs.li.otherFinancialNc',
  deferred_tax_assets: 'fs.li.deferredTaxAssets',
  inventories: 'fs.li.inventories',
  trade_receivables: 'fs.li.tradeReceivables',
  cash: 'fs.li.cash',
  other_current_assets: 'fs.li.otherCurrentAssets',
  financial_liab_nc: 'fs.li.financialLiabNc',
  deferred_tax_liab: 'fs.li.deferredTaxLiab',
  provisions_nc: 'fs.li.provisionsNc',
  trade_payables: 'fs.li.tradePayables',
  financial_liab_c: 'fs.li.financialLiabC',
  current_tax_liab: 'fs.li.currentTaxLiab',
  provisions_c: 'fs.li.provisionsC',
  issued_capital: 'fs.li.issuedCapital',
  retained_earnings: 'fs.li.retainedEarnings',
  other_reserves: 'fs.li.otherReserves',
  cash_from_customers: 'fs.li.cashFromCustomers',
  cash_to_suppliers: 'fs.li.cashToSuppliers',
  taxes_paid: 'fs.li.taxesPaid',
  other_operating: 'fs.li.otherOperating',
  purchase_ppe: 'fs.li.purchasePpe',
  proceeds_disposal: 'fs.li.proceedsDisposal',
  purchase_investments: 'fs.li.purchaseInvestments',
  proceeds_investments: 'fs.li.proceedsInvestments',
  proceeds_borrowings: 'fs.li.proceedsBorrowings',
  repayment_borrowings: 'fs.li.repaymentBorrowings',
  dividends_paid: 'fs.li.dividendsPaid',
  cash_beginning: 'fs.li.cashBeginning',
};

const INCOME_REVENUE: LineItem[] = [
  { key: 'revenue', label: 'Revenue', tag: 'ifrs-full:Revenue' },
  { key: 'other_income', label: 'Other income', tag: 'ifrs-full:OtherIncome' },
];

const INCOME_EXPENSES: LineItem[] = [
  { key: 'cost_of_sales', label: 'Cost of sales', tag: 'ifrs-full:CostOfSales' },
  {
    key: 'distribution_costs',
    label: 'Distribution costs',
    tag: 'ifrs-full:DistributionCosts',
  },
  {
    key: 'administrative_expenses',
    label: 'Administrative expenses',
    tag: 'ifrs-full:AdministrativeExpense',
  },
  {
    key: 'other_expenses',
    label: 'Other expenses',
    tag: 'ifrs-full:OtherExpenseByFunction',
  },
  {
    key: 'finance_income',
    label: 'Finance income',
    tag: 'ifrs-full:FinanceIncome',
  },
  { key: 'finance_costs', label: 'Finance costs', tag: 'ifrs-full:FinanceCosts' },
  {
    key: 'share_of_profit_associates',
    label: 'Share of profit of associates',
    tag: 'ifrs-full:ShareOfProfitLossOfAssociates',
  },
  {
    key: 'income_tax_expense',
    label: 'Income tax expense',
    tag: 'ifrs-full:IncomeTaxExpense',
  },
];

const INCOME_OCI: LineItem[] = [
  {
    key: 'revaluation_surplus',
    label: 'Revaluation surplus',
    tag: 'ifrs-full:RevaluationSurplus',
  },
  {
    key: 'remeasurement_dbp',
    label: 'Remeasurement of defined benefit plans',
    tag: 'ifrs-full:RemeasurementsOfDefinedBenefitPlan',
  },
];

const BS_NON_CURRENT_ASSETS: LineItem[] = [
  {
    key: 'ppe',
    label: 'Property, plant and equipment',
    tag: 'ifrs-full:PropertyPlantAndEquipment',
  },
  {
    key: 'investment_property',
    label: 'Investment property',
    tag: 'ifrs-full:InvestmentProperty',
  },
  {
    key: 'intangible_assets',
    label: 'Intangible assets',
    tag: 'ifrs-full:IntangibleAssetsOtherThanGoodwill',
  },
  { key: 'goodwill', label: 'Goodwill', tag: 'ifrs-full:Goodwill' },
  {
    key: 'investments_associates',
    label: 'Investments in associates',
    tag: 'ifrs-full:InvestmentsInAssociates',
  },
  {
    key: 'other_financial_assets_nc',
    label: 'Other financial assets — non-current',
    tag: 'ifrs-full:NoncurrentFinancialAssets',
  },
  {
    key: 'deferred_tax_assets',
    label: 'Deferred tax assets',
    tag: 'ifrs-full:DeferredTaxAssets',
  },
];

const BS_CURRENT_ASSETS: LineItem[] = [
  { key: 'inventories', label: 'Inventories', tag: 'ifrs-full:Inventories' },
  {
    key: 'trade_receivables',
    label: 'Trade and other receivables',
    tag: 'ifrs-full:TradeAndOtherCurrentReceivables',
  },
  {
    key: 'cash',
    label: 'Cash and cash equivalents',
    tag: 'ifrs-full:CashAndCashEquivalents',
  },
  {
    key: 'other_current_assets',
    label: 'Other current assets',
    tag: 'ifrs-full:OtherCurrentAssets',
  },
];

const BS_NON_CURRENT_LIAB: LineItem[] = [
  {
    key: 'financial_liab_nc',
    label: 'Financial liabilities — non-current',
    tag: 'ifrs-full:NoncurrentFinancialLiabilities',
  },
  {
    key: 'deferred_tax_liab',
    label: 'Deferred tax liabilities',
    tag: 'ifrs-full:DeferredTaxLiabilities',
  },
  {
    key: 'provisions_nc',
    label: 'Provisions — non-current',
    tag: 'ifrs-full:NoncurrentProvisions',
  },
];

const BS_CURRENT_LIAB: LineItem[] = [
  {
    key: 'trade_payables',
    label: 'Trade and other payables',
    tag: 'ifrs-full:TradeAndOtherCurrentPayables',
  },
  {
    key: 'financial_liab_c',
    label: 'Financial liabilities — current',
    tag: 'ifrs-full:CurrentFinancialLiabilities',
  },
  {
    key: 'current_tax_liab',
    label: 'Current tax liabilities',
    tag: 'ifrs-full:CurrentTaxLiabilities',
  },
  {
    key: 'provisions_c',
    label: 'Provisions — current',
    tag: 'ifrs-full:CurrentProvisions',
  },
];

const BS_EQUITY: LineItem[] = [
  { key: 'issued_capital', label: 'Issued capital', tag: 'ifrs-full:IssuedCapital' },
  {
    key: 'retained_earnings',
    label: 'Retained earnings',
    tag: 'ifrs-full:RetainedEarnings',
  },
  { key: 'other_reserves', label: 'Other reserves', tag: 'ifrs-full:OtherReserves' },
];

const CF_OPERATING: LineItem[] = [
  {
    key: 'cash_from_customers',
    label: 'Cash receipts from customers',
    tag: 'ifrs-full:CashReceiptsFromCustomers',
  },
  {
    key: 'cash_to_suppliers',
    label: 'Cash paid to suppliers and employees',
    tag: 'ifrs-full:CashPaidToSuppliersAndEmployees',
  },
  {
    key: 'taxes_paid',
    label: 'Income taxes paid',
    tag: 'ifrs-full:IncomeTaxesPaid',
  },
  {
    key: 'other_operating',
    label: 'Other operating cash flows',
    tag: 'ifrs-full:OtherInflowsOutflowsOfCashClassifiedAsOperatingActivities',
  },
];

const CF_INVESTING: LineItem[] = [
  {
    key: 'purchase_ppe',
    label: 'Purchase of property plant and equipment',
    tag: 'ifrs-full:PurchaseOfPropertyPlantAndEquipment',
  },
  {
    key: 'proceeds_disposal',
    label: 'Proceeds from disposal of assets',
    tag: 'ifrs-full:ProceedsFromDisposalOfPropertyPlantAndEquipment',
  },
  {
    key: 'purchase_investments',
    label: 'Purchase of investments',
    tag: 'ifrs-full:PurchaseOfInvestments',
  },
  {
    key: 'proceeds_investments',
    label: 'Proceeds from investments',
    tag: 'ifrs-full:ProceedsFromSalesOfInvestments',
  },
];

const CF_FINANCING: LineItem[] = [
  {
    key: 'proceeds_borrowings',
    label: 'Proceeds from borrowings',
    tag: 'ifrs-full:ProceedsFromBorrowings',
  },
  {
    key: 'repayment_borrowings',
    label: 'Repayment of borrowings',
    tag: 'ifrs-full:RepaymentsOfBorrowings',
  },
  {
    key: 'dividends_paid',
    label: 'Dividends paid',
    tag: 'ifrs-full:DividendsPaid',
  },
];

const CF_CASH: LineItem[] = [
  {
    key: 'cash_beginning',
    label: 'Cash at beginning of period',
    tag: 'ifrs-full:CashAndCashEquivalentsAtBeginningOfPeriod',
  },
];

// Notes section keys + their pre-filled defaults.
const NOTES_PREFILL: Record<string, string> = {
  basis_of_preparation:
    'These financial statements have been prepared in accordance with International Financial Reporting Standards (IFRS) as adopted in Kuwait under Ministerial Decree No. 18 of 1990.',
  going_concern:
    'The financial statements have been prepared on a going concern basis.',
  ifrs_compliance:
    'The financial statements comply with all applicable IFRS Standards as issued by the IASB.',
  significant_policies: '',
  related_party: '',
  contingent_liabilities: '',
  events_after: '',
};

const NOTES_FIELDS: { key: string; label: string; large?: boolean }[] = [
  { key: 'basis_of_preparation', label: 'Basis of preparation' },
  { key: 'going_concern', label: 'Going concern statement' },
  { key: 'ifrs_compliance', label: 'IFRS compliance statement' },
  { key: 'significant_policies', label: 'Significant accounting policies', large: true },
  { key: 'related_party', label: 'Related party transactions', large: true },
  { key: 'contingent_liabilities', label: 'Contingent liabilities', large: true },
  { key: 'events_after', label: 'Events after reporting period', large: true },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const KWD_FORMAT: Intl.NumberFormatOptions = {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
};
const fmtKwd = (n: number) =>
  (Number.isFinite(n) ? n : 0).toLocaleString('en-US', KWD_FORMAT);

const num = (m: FinStatementMap, k: string): number => {
  const v = m[k];
  if (v === undefined || v === null || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
};

const sumKeys = (m: FinStatementMap, keys: string[]): number =>
  keys.reduce((acc, k) => acc + num(m, k), 0);

// Per-field confidence map (0–100) populated by the AI extractor.
type ConfidenceMap = Record<string, number>;

// Conflict prompt state — used on the Income Statement when an extracted
// value materially differs from an invoice-prepopulated field.
interface IncomeConflict {
  key: 'revenue' | 'cost_of_sales';
  invoiceValue: number;
  extractedValue: number;
  extractedConfidence: number;
}

// Threshold above which extracted value is considered "materially different"
// from invoice data → user must explicitly resolve.
const CONFLICT_TOL_KWD = 1.0; // 1.000 KWD
const CONFLICT_TOL_PCT = 0.01; // 1%
function isMaterialDiff(invoice: number, extracted: number): boolean {
  const diff = Math.abs(extracted - invoice);
  if (diff < CONFLICT_TOL_KWD) return false;
  const base = Math.max(Math.abs(invoice), Math.abs(extracted), 1);
  return diff / base >= CONFLICT_TOL_PCT;
}

// ---------------------------------------------------------------------------
// Reusable subcomponents
// ---------------------------------------------------------------------------
function StatementHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-6">
      <h2 className="text-2xl font-heading font-bold text-navy">{title}</h2>
      <p className="text-sm font-body text-gray-500 mt-1">{subtitle}</p>
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs uppercase tracking-wider font-body font-bold text-navy/70 mt-6 mb-3 border-b border-navy/10 pb-2">
      {children}
    </h3>
  );
}

function NumInput({
  item,
  value,
  onChange,
  confidence,
}: {
  item: LineItem;
  value: number | string | null | undefined;
  onChange: (v: string) => void;
  confidence?: number;
}) {
  const { t } = useI18n();
  const i18nKey = LI_I18N[item.key];
  const label = i18nKey ? t(i18nKey, item.label) : item.label;
  return (
    <div className="grid grid-cols-12 gap-3 items-start py-2">
      <div className="col-span-12 sm:col-span-7">
        <label className="font-body text-sm text-navy">{label}</label>
        <div className="text-[11px] font-mono text-gray-400 mt-0.5">{item.tag}</div>
      </div>
      <div className="col-span-12 sm:col-span-5 flex items-center gap-2">
        <ConfidenceDot confidence={confidence} />
        <Input
          type="number"
          inputMode="decimal"
          step="0.001"
          placeholder="0.000"
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 text-right font-body bg-white border-navy/15 focus:border-gold focus:ring-gold flex-1"
        />
      </div>
    </div>
  );
}

function ComputedRow({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: number;
  bold?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-2 px-3 ${
        bold ? 'bg-gold/10 border-l-4 border-gold' : 'bg-light-grey'
      } mt-2`}
    >
      <span
        className={`font-body text-sm ${
          bold ? 'font-bold text-navy' : 'font-semibold text-navy/80'
        }`}
      >
        {label}
      </span>
      <span
        className={`font-mono ${
          bold ? 'text-base font-bold text-gold' : 'text-sm font-semibold text-gold'
        }`}
      >
        KWD {fmtKwd(value)}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export default function FinancialStatements({
  clientId,
  clientName,
  invoices,
  totals,
  activeSubTab,
}: FinancialStatementsProps) {
  const { t } = useI18n();
  const [internalSubTab, setInternalSubTab] = useState<SubTab>('income');
  const subTab: SubTab = activeSubTab ?? internalSubTab;
  const setSubTab = (v: SubTab) => setInternalSubTab(v);
  const showInternalTabBar = activeSubTab === undefined;

  const [income, setIncome] = useState<FinStatementMap>({});
  const [balance, setBalance] = useState<FinStatementMap>({});
  const [cashflows, setCashflows] = useState<FinStatementMap>({});
  const [equity, setEquity] = useState<FinStatementMap>({});
  const [notesData, setNotesData] = useState<FinStatementMap>({ ...NOTES_PREFILL });

  // Confidence maps per statement. Only populated by AI extraction.
  const [incomeConf, setIncomeConf] = useState<ConfidenceMap>({});
  const [balanceConf, setBalanceConf] = useState<ConfidenceMap>({});
  const [cashflowsConf, setCashflowsConf] = useState<ConfidenceMap>({});
  const [equityConf, setEquityConf] = useState<ConfidenceMap>({});

  // Active income-statement conflict prompt (Revenue / Cost of Sales).
  const [incomeConflicts, setIncomeConflicts] = useState<IncomeConflict[]>([]);

  const [fiscalYearEnd, setFiscalYearEnd] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load saved record + fiscal year end on mount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const [record, entity] = await Promise.all([
          getFinancialStatements(clientId),
          getXbrlEntityInfo(clientId),
        ]);
        if (cancelled) return;

        if (entity?.fiscal_year_end_date) {
          setFiscalYearEnd(entity.fiscal_year_end_date);
        }

        if (record) {
          setIncome(record.income_statement || {});
          setBalance(record.balance_sheet || {});
          setCashflows(record.cash_flows || {});
          setEquity(record.equity || {});
          setNotesData({ ...NOTES_PREFILL, ...(record.notes || {}) });
        }

        // Seed Revenue / Cost of Sales from invoice totals on FIRST load only —
        // i.e. only when the user has not already saved values for those
        // keys. This preserves manual overrides on every subsequent visit.
        const seeded: FinStatementMap = { ...(record?.income_statement || {}) };
        let seededChanged = false;
        if (
          (seeded.revenue === undefined || seeded.revenue === '' || seeded.revenue === null) &&
          totals.credit_total > 0
        ) {
          seeded.revenue = totals.credit_total;
          seededChanged = true;
        }
        if (
          (seeded.cost_of_sales === undefined ||
            seeded.cost_of_sales === '' ||
            seeded.cost_of_sales === null) &&
          totals.debit_total > 0
        ) {
          seeded.cost_of_sales = totals.debit_total;
          seededChanged = true;
        }
        if (seededChanged) setIncome(seeded);
      } catch (err) {
        console.error('Failed to load financial statements', err);
        toast.error(t('fs.toast.loadFailed', 'Failed to load saved financial statements'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, totals.credit_total, totals.debit_total]);

  // -------- AI extraction merge handlers (one per statement tab) --------

  /** Merge a numeric extraction result into the target form state.
   *  Skips conflict keys so the parent can show a prompt. */
  const mergeNumericFields = (
    prev: FinStatementMap,
    fields: ExtractResponse['fields'],
    skipKeys: Set<string> = new Set()
  ): { next: FinStatementMap; conf: ConfidenceMap } => {
    const next: FinStatementMap = { ...prev };
    const conf: ConfidenceMap = {};
    for (const [key, payload] of Object.entries(fields)) {
      if (skipKeys.has(key)) continue;
      if (payload.value === null || payload.value === undefined) {
        // Unmapped fields keep their previous value.
        if (typeof payload.confidence === 'number') {
          conf[key] = payload.confidence;
        }
        continue;
      }
      const n =
        typeof payload.value === 'number'
          ? payload.value
          : Number(payload.value);
      if (!Number.isFinite(n)) continue;
      next[key] = n;
      conf[key] = payload.confidence ?? 0;
    }
    return { next, conf };
  };

  const onIncomeExtracted = (result: ExtractResponse) => {
    // 1. Detect conflicts on invoice-prepopulated fields.
    const conflicts: IncomeConflict[] = [];
    const conflictKeys = new Set<string>();
    const checkConflict = (
      key: 'revenue' | 'cost_of_sales',
      invoiceValue: number
    ) => {
      const f = result.fields[key];
      if (!f || f.value === null || f.value === undefined) return;
      const extracted =
        typeof f.value === 'number' ? f.value : Number(f.value);
      if (!Number.isFinite(extracted)) return;
      if (invoiceValue > 0 && isMaterialDiff(invoiceValue, extracted)) {
        conflicts.push({
          key,
          invoiceValue,
          extractedValue: extracted,
          extractedConfidence: f.confidence ?? 0,
        });
        conflictKeys.add(key);
      }
    };
    // The invoice value lives in current `income` state (which was seeded
    // from invoice totals). If the user already overrode it manually,
    // we still treat their current value as the "invoice baseline" for
    // the conflict prompt — matches the spec wording.
    checkConflict('revenue', num(income, 'revenue'));
    checkConflict('cost_of_sales', num(income, 'cost_of_sales'));

    setIncome((prev) => {
      const { next } = mergeNumericFields(prev, result.fields, conflictKeys);
      return next;
    });
    setIncomeConf((prev) => {
      const { conf } = mergeNumericFields(income, result.fields);
      return { ...prev, ...conf };
    });
    setIncomeConflicts(conflicts);
  };

  const onBalanceExtracted = (result: ExtractResponse) => {
    setBalance((prev) => mergeNumericFields(prev, result.fields).next);
    setBalanceConf((prev) => ({
      ...prev,
      ...mergeNumericFields(balance, result.fields).conf,
    }));
  };

  const onCashflowsExtracted = (result: ExtractResponse) => {
    setCashflows((prev) => mergeNumericFields(prev, result.fields).next);
    setCashflowsConf((prev) => ({
      ...prev,
      ...mergeNumericFields(cashflows, result.fields).conf,
    }));
  };

  const onEquityExtracted = (result: ExtractResponse) => {
    setEquity((prev) => mergeNumericFields(prev, result.fields).next);
    setEquityConf((prev) => ({
      ...prev,
      ...mergeNumericFields(equity, result.fields).conf,
    }));
  };

  const onNotesExtracted = (result: ExtractResponse) => {
    // Notes fields are free text — only update when extracted text is non-empty.
    setNotesData((prev) => {
      const next = { ...prev };
      for (const [key, payload] of Object.entries(result.fields)) {
        if (typeof payload.value === 'string' && payload.value.trim().length > 0) {
          next[key] = payload.value;
        }
      }
      return next;
    });
  };

  const resolveIncomeConflict = (
    conflict: IncomeConflict,
    choice: 'invoice' | 'extracted'
  ) => {
    if (choice === 'extracted') {
      setIncome((prev) => ({ ...prev, [conflict.key]: conflict.extractedValue }));
      setIncomeConf((prev) => ({
        ...prev,
        [conflict.key]: conflict.extractedConfidence,
      }));
    } else {
      // Keep invoice data — drop the AI confidence dot for that field.
      setIncomeConf((prev) => {
        const { [conflict.key]: _drop, ...rest } = prev;
        return rest;
      });
    }
    setIncomeConflicts((prev) => prev.filter((c) => c.key !== conflict.key));
  };

  // ---------------- Income Statement derived values ----------------
  const grossProfit = num(income, 'revenue') - num(income, 'cost_of_sales');
  const profitBeforeTax =
    grossProfit -
    num(income, 'distribution_costs') -
    num(income, 'administrative_expenses') -
    num(income, 'other_expenses') -
    num(income, 'finance_costs') +
    num(income, 'finance_income') +
    num(income, 'share_of_profit_associates') +
    num(income, 'other_income');
  const profitForPeriod = profitBeforeTax - num(income, 'income_tax_expense');
  const totalOci = sumKeys(income, INCOME_OCI.map((i) => i.key));
  const totalComprehensiveIncome = profitForPeriod + totalOci;

  // ---------------- Balance Sheet derived values ----------------
  const totalNonCurrentAssets = sumKeys(
    balance,
    BS_NON_CURRENT_ASSETS.map((i) => i.key)
  );
  const totalCurrentAssets = sumKeys(balance, BS_CURRENT_ASSETS.map((i) => i.key));
  const totalAssets = totalNonCurrentAssets + totalCurrentAssets;
  const totalNonCurrentLiab = sumKeys(balance, BS_NON_CURRENT_LIAB.map((i) => i.key));
  const totalCurrentLiab = sumKeys(balance, BS_CURRENT_LIAB.map((i) => i.key));
  const totalLiabilities = totalNonCurrentLiab + totalCurrentLiab;
  const totalEquityBs = sumKeys(balance, BS_EQUITY.map((i) => i.key));
  const totalEquityAndLiab = totalEquityBs + totalLiabilities;
  const balanceMatches = Math.abs(totalAssets - totalEquityAndLiab) < 0.01;

  // ---------------- Cash Flows derived values ----------------
  const netOperating =
    num(cashflows, 'cash_from_customers') -
    num(cashflows, 'cash_to_suppliers') -
    num(cashflows, 'taxes_paid') +
    num(cashflows, 'other_operating');
  const netInvesting =
    -num(cashflows, 'purchase_ppe') +
    num(cashflows, 'proceeds_disposal') -
    num(cashflows, 'purchase_investments') +
    num(cashflows, 'proceeds_investments');
  const netFinancing =
    num(cashflows, 'proceeds_borrowings') -
    num(cashflows, 'repayment_borrowings') -
    num(cashflows, 'dividends_paid');
  const netCashChange = netOperating + netInvesting + netFinancing;
  const cashAtEnd = num(cashflows, 'cash_beginning') + netCashChange;

  // ---------------- Equity (Statement of Changes in Equity) ----------------
  const eqColumns: { key: 'share_capital' | 'retained_earnings' | 'other_reserves'; label: string }[] = [
    { key: 'share_capital', label: 'Share Capital' },
    { key: 'retained_earnings', label: 'Retained Earnings' },
    { key: 'other_reserves', label: 'Other Reserves' },
  ];
  const equityRowSum = (row: 'opening' | 'dividends' | 'issuances') =>
    eqColumns.reduce((acc, c) => acc + num(equity, `${row}_${c.key}`), 0);
  const equityClosing = (col: string) => {
    const opening = num(equity, `opening_${col}`);
    const dividends = num(equity, `dividends_${col}`);
    const issuances = num(equity, `issuances_${col}`);
    const tci = col === 'retained_earnings' ? totalComprehensiveIncome : 0;
    return opening + tci - dividends + issuances;
  };
  const totalClosingEquity =
    equityClosing('share_capital') +
    equityClosing('retained_earnings') +
    equityClosing('other_reserves');

  // ---------------- 18-field readiness ----------------
  // Single source of truth for filing readiness. Computed from the same
  // helper used by the dashboard so header, dashboard card, and Generate
  // XBRL tab always agree. There is NO /100 score anywhere.
  const [entityInfoForReadiness, setEntityInfoForReadiness] =
    useState<Awaited<ReturnType<typeof getXbrlEntityInfo>>>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entity = await getXbrlEntityInfo(clientId).catch(() => null);
      if (!cancelled) setEntityInfoForReadiness(entity);
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, saving]);

  const readiness = useMemo(
    () =>
      computeReadiness(entityInfoForReadiness, {
        income,
        balance,
        cashflows,
        notes: notesData,
      }),
    [entityInfoForReadiness, income, balance, cashflows, notesData]
  );

  // ---------------- Save handlers ----------------
  const persist = async (
    label: string,
    payload: Parameters<typeof saveFinancialStatements>[1]
  ) => {
    try {
      setSaving(true);
      await saveFinancialStatements(clientId, payload);
      toast.success(t('fs.toast.saved', '{label} saved').replace('{label}', label), {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err) {
      console.error('Save failed', err);
      toast.error(
        t('fs.toast.saveFailed', 'Failed to save {label}').replace(
          '{label}',
          label.toLowerCase()
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const subTabs: { id: SubTab; label: string }[] = [
    { id: 'income', label: t('fs.tab.income', 'Income Statement') },
    { id: 'balance', label: t('fs.tab.balance', 'Balance Sheet') },
    { id: 'cashflows', label: t('fs.tab.cashflows', 'Cash Flows') },
    { id: 'equity', label: t('fs.tab.equity', 'Equity') },
    { id: 'notes', label: t('fs.tab.notes', 'Notes') },
    { id: 'generate', label: t('fs.tab.generate', 'Generate XBRL') },
  ];

  const fiscalYearLabel = fiscalYearEnd || '—';

  if (loading) {
    return (
      <div className="bg-white p-12 premium-shadow flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-gold mr-3" />
        <span className="font-body text-navy">
          {t('fs.loading', 'Loading financial statements…')}
        </span>
      </div>
    );
  }

  // Friendly labels for income conflict prompt rows.
  const conflictLabel = (k: 'revenue' | 'cost_of_sales') =>
    k === 'revenue'
      ? t('fs.li.revenue', 'Revenue')
      : t('fs.li.costOfSales', 'Cost of sales');

  return (
    <div className="bg-white premium-shadow">
      {showInternalTabBar && (
        <div
          role="tablist"
          aria-label="Financial statement sections"
          className="flex flex-wrap items-center gap-1 px-3 sm:px-4 pt-3 border-b border-navy/10"
        >
          {subTabs.map((s) => (
            <button
              key={s.id}
              role="tab"
              type="button"
              aria-selected={subTab === s.id}
              onClick={() => setSubTab(s.id)}
              className={`px-3 sm:px-4 py-2 font-body font-semibold text-sm transition-colors ${
                subTab === s.id
                  ? 'text-navy border-b-2 border-gold'
                  : 'text-navy/60 hover:text-navy border-b-2 border-transparent'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="p-4 sm:p-6">
        {/* ---------------- Income Statement ---------------- */}
        {subTab === 'income' && (
          <div>
            <StatementHeader
              title={t(
                'fs.income.title',
                'Statement of Profit or Loss and Other Comprehensive Income'
              )}
              subtitle={t('fs.income.subtitle', 'For the year ended {date}').replace(
                '{date}',
                fiscalYearLabel
              )}
            />

            <StatementExtractUpload
              clientId={clientId}
              statement="income"
              onExtracted={onIncomeExtracted}
            />

            {/* Income Statement conflict prompts */}
            {incomeConflicts.map((c) => (
              <div
                key={c.key}
                className="mb-4 flex items-start gap-3 px-4 py-3"
                style={{
                  backgroundColor: '#F5EEDC',
                  borderLeft: '4px solid #B08D3F',
                }}
              >
                <AlertTriangle
                  className="w-5 h-5 flex-shrink-0 mt-0.5"
                  style={{ color: '#B08D3F' }}
                />
                <div className="flex-1">
                  <div
                    className="font-body text-sm font-semibold"
                    style={{ color: '#8A6B2E' }}
                  >
                    {t(
                      'fsExtract.conflictTitle',
                      'Extracted value differs from invoice data — which should be used?'
                    )}
                  </div>
                  <div
                    className="font-body text-xs mt-1"
                    style={{ color: '#8A6B2E' }}
                  >
                    <strong>{conflictLabel(c.key)}</strong> ·{' '}
                    {t('fsExtract.invoice', 'Invoice')}:{' '}
                    <span className="font-mono">
                      KWD {fmtKwd(c.invoiceValue)}
                    </span>{' '}
                    · {t('fsExtract.extracted', 'Extracted')}:{' '}
                    <span className="font-mono">
                      KWD {fmtKwd(c.extractedValue)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => resolveIncomeConflict(c, 'invoice')}
                      className="bg-white font-body font-semibold hover:opacity-90"
                      style={{ borderColor: '#E1CDA0', color: '#8A6B2E' }}
                    >
                      {t('fsExtract.keepInvoice', 'Keep Invoice Data')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => resolveIncomeConflict(c, 'extracted')}
                      className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
                    >
                      {t('fsExtract.useExtracted', 'Use Extracted Value')}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {/* END conflict prompts */}
            <SectionHeading>{t('fs.section.revenue', 'Revenue')}</SectionHeading>
            {INCOME_REVENUE.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={income[item.key]}
                onChange={(v) => setIncome((p) => ({ ...p, [item.key]: v }))}
                confidence={incomeConf[item.key]}
              />
            ))}

            <SectionHeading>{t('fs.section.expenses', 'Expenses')}</SectionHeading>
            {INCOME_EXPENSES.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={income[item.key]}
                onChange={(v) => setIncome((p) => ({ ...p, [item.key]: v }))}
                confidence={incomeConf[item.key]}
              />
            ))}

            <ComputedRow label={t('fs.row.grossProfit', 'Gross profit')} value={grossProfit} />
            <ComputedRow
              label={t('fs.row.profitBeforeTax', 'Profit before tax')}
              value={profitBeforeTax}
            />
            <ComputedRow
              label={t('fs.row.profitForPeriod', 'Profit for the period')}
              value={profitForPeriod}
              bold
            />

            <SectionHeading>{t('fs.section.oci', 'Other Comprehensive Income')}</SectionHeading>
            {INCOME_OCI.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={income[item.key]}
                onChange={(v) => setIncome((p) => ({ ...p, [item.key]: v }))}
                confidence={incomeConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalOci', 'Total other comprehensive income')}
              value={totalOci}
            />
            <ComputedRow
              label={t('fs.row.totalCompIncome', 'Total comprehensive income')}
              value={totalComprehensiveIncome}
              bold
            />
            {/* --- MARKER_INCOME_END --- */}
            <div className="flex justify-end mt-6">
              <Button
                onClick={() =>
                  persist('Income statement', { income_statement: income })
                }
                disabled={saving}
                className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {t('fs.save.income', 'Save Income Statement')}
              </Button>
            </div>
          </div>
        )}

        {/* ---------------- Balance Sheet ---------------- */}
        {subTab === 'balance' && (
          <div>
            <StatementHeader
              title={t('fs.balance.title', 'Statement of Financial Position')}
              subtitle={t('fs.balance.subtitle', 'As at {date}').replace(
                '{date}',
                fiscalYearLabel
              )}
            />

            <StatementExtractUpload
              clientId={clientId}
              statement="balance"
              onExtracted={onBalanceExtracted}
            />

            <SectionHeading>{t('fs.section.ncAssets', 'Non-current Assets')}</SectionHeading>
            {BS_NON_CURRENT_ASSETS.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={balance[item.key]}
                onChange={(v) => setBalance((p) => ({ ...p, [item.key]: v }))}
                confidence={balanceConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalNcAssets', 'Total non-current assets')}
              value={totalNonCurrentAssets}
            />

            <SectionHeading>{t('fs.section.cAssets', 'Current Assets')}</SectionHeading>
            {BS_CURRENT_ASSETS.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={balance[item.key]}
                onChange={(v) => setBalance((p) => ({ ...p, [item.key]: v }))}
                confidence={balanceConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalCAssets', 'Total current assets')}
              value={totalCurrentAssets}
            />
            <ComputedRow
              label={t('fs.row.totalAssets', 'TOTAL ASSETS')}
              value={totalAssets}
              bold
            />

            <SectionHeading>{t('fs.section.ncLiab', 'Non-current Liabilities')}</SectionHeading>
            {BS_NON_CURRENT_LIAB.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={balance[item.key]}
                onChange={(v) => setBalance((p) => ({ ...p, [item.key]: v }))}
                confidence={balanceConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalNcLiab', 'Total non-current liabilities')}
              value={totalNonCurrentLiab}
            />

            <SectionHeading>{t('fs.section.cLiab', 'Current Liabilities')}</SectionHeading>
            {BS_CURRENT_LIAB.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={balance[item.key]}
                onChange={(v) => setBalance((p) => ({ ...p, [item.key]: v }))}
                confidence={balanceConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalCLiab', 'Total current liabilities')}
              value={totalCurrentLiab}
            />
            <ComputedRow
              label={t('fs.row.totalLiab', 'TOTAL LIABILITIES')}
              value={totalLiabilities}
              bold
            />

            <SectionHeading>{t('fs.section.equity', 'Equity')}</SectionHeading>
            {BS_EQUITY.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={balance[item.key]}
                onChange={(v) => setBalance((p) => ({ ...p, [item.key]: v }))}
                confidence={balanceConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.totalEquity', 'TOTAL EQUITY')}
              value={totalEquityBs}
              bold
            />
            <ComputedRow
              label={t('fs.row.totalEquityLiab', 'TOTAL EQUITY AND LIABILITIES')}
              value={totalEquityAndLiab}
              bold
            />

            <div
              className={`mt-4 flex items-center gap-2 px-4 py-3 ${
                balanceMatches
                  ? 'bg-green-50 border-l-4 border-green-500'
                  : 'bg-amber-50 border-l-4 border-amber-500'
              }`}
            >
              {balanceMatches ? (
                <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
              )}
              <span
                className={`font-body text-sm ${
                  balanceMatches ? 'text-green-800' : 'text-amber-800 font-semibold'
                }`}
              >
                {balanceMatches
                  ? 'Total Assets = Total Equity and Liabilities.'
                  : 'Balance sheet does not balance.'}
              </span>
            </div>

            <div className="flex justify-end mt-6">
              <Button
                onClick={() => persist('Balance sheet', { balance_sheet: balance })}
                disabled={saving}
                className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {t('fs.save.balance', 'Save Balance Sheet')}
              </Button>
            </div>
          </div>
        )}

        {/* ---------------- Cash Flows ---------------- */}
        {subTab === 'cashflows' && (
          <div>
            <StatementHeader
              title={t('fs.cash.title', 'Statement of Cash Flows')}
              subtitle={t('fs.income.subtitle', 'For the year ended {date}').replace(
                '{date}',
                fiscalYearLabel
              )}
            />

            <StatementExtractUpload
              clientId={clientId}
              statement="cashflows"
              onExtracted={onCashflowsExtracted}
            />

            <SectionHeading>{t('fs.section.operating', 'Operating Activities')}</SectionHeading>
            {CF_OPERATING.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={cashflows[item.key]}
                onChange={(v) => setCashflows((p) => ({ ...p, [item.key]: v }))}
                confidence={cashflowsConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.netOperating', 'Net cash from operating activities')}
              value={netOperating}
            />

            <SectionHeading>{t('fs.section.investing', 'Investing Activities')}</SectionHeading>
            {CF_INVESTING.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={cashflows[item.key]}
                onChange={(v) => setCashflows((p) => ({ ...p, [item.key]: v }))}
                confidence={cashflowsConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.netInvesting', 'Net cash from investing activities')}
              value={netInvesting}
            />

            <SectionHeading>{t('fs.section.financing', 'Financing Activities')}</SectionHeading>
            {CF_FINANCING.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={cashflows[item.key]}
                onChange={(v) => setCashflows((p) => ({ ...p, [item.key]: v }))}
                confidence={cashflowsConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.netFinancing', 'Net cash from financing activities')}
              value={netFinancing}
            />

            <SectionHeading>{t('fs.section.recon', 'Reconciliation')}</SectionHeading>
            <ComputedRow
              label={t('fs.row.netCashChange', 'Net increase/decrease in cash')}
              value={netCashChange}
            />
            {CF_CASH.map((item) => (
              <NumInput
                key={item.key}
                item={item}
                value={cashflows[item.key]}
                onChange={(v) => setCashflows((p) => ({ ...p, [item.key]: v }))}
                confidence={cashflowsConf[item.key]}
              />
            ))}
            <ComputedRow
              label={t('fs.row.cashAtEnd', 'Cash at end of period')}
              value={cashAtEnd}
              bold
            />

            <div className="flex justify-end mt-6">
              <Button
                onClick={() => persist('Cash flows', { cash_flows: cashflows })}
                disabled={saving}
                className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {t('fs.save.cash', 'Save Cash Flows')}
              </Button>
            </div>
          </div>
        )}

        {/* ---------------- Equity (Statement of Changes in Equity) ---------------- */}
        {subTab === 'equity' && (
          <div>
            <StatementHeader
              title={t('fs.equity.title', 'Statement of Changes in Equity')}
              subtitle={t('fs.income.subtitle', 'For the year ended {date}').replace(
                '{date}',
                fiscalYearLabel
              )}
            />

            <StatementExtractUpload
              clientId={clientId}
              statement="equity"
              onExtracted={onEquityExtracted}
            />

            <div className="overflow-x-auto">
              <table className="w-full text-sm font-body border border-navy/10">
                <thead className="bg-navy text-white">
                  <tr>
                    <th className="text-left px-3 py-2 font-heading">Movement</th>
                    {eqColumns.map((c) => (
                      <th key={c.key} className="text-right px-3 py-2 font-heading">
                        {c.label}
                      </th>
                    ))}
                    <th className="text-right px-3 py-2 font-heading">Total Equity</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Opening balance */}
                  <tr className="border-t border-navy/10">
                    <td className="px-3 py-2 font-semibold text-navy">Opening balance</td>
                    {eqColumns.map((c) => (
                      <td key={c.key} className="px-3 py-1">
                        <div className="flex items-center gap-1.5 justify-end">
                          <ConfidenceDot
                            confidence={equityConf[`opening_${c.key}`]}
                          />
                          <Input
                            type="number"
                            step="0.001"
                            placeholder="0.000"
                            value={
                              equity[`opening_${c.key}`] === undefined ||
                              equity[`opening_${c.key}`] === null
                                ? ''
                                : String(equity[`opening_${c.key}`])
                            }
                            onChange={(e) =>
                              setEquity((p) => ({
                                ...p,
                                [`opening_${c.key}`]: e.target.value,
                              }))
                            }
                            className="h-8 text-right font-body bg-white border-navy/15 focus:border-gold focus:ring-gold"
                          />
                        </div>
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono text-gold font-semibold">
                      {fmtKwd(equityRowSum('opening'))}
                    </td>
                  </tr>

                  {/* Total comprehensive income — auto-pulled */}
                  <tr className="border-t border-navy/10 bg-light-grey">
                    <td className="px-3 py-2 font-semibold text-navy">
                      Total comprehensive income
                      <div className="text-[11px] font-body font-normal text-gray-500">
                        Auto-pulled from Income Statement
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-navy/60">—</td>
                    <td className="px-3 py-2 text-right font-mono text-gold font-semibold">
                      {fmtKwd(totalComprehensiveIncome)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-navy/60">—</td>
                    <td className="px-3 py-2 text-right font-mono text-gold font-semibold">
                      {fmtKwd(totalComprehensiveIncome)}
                    </td>
                  </tr>

                  {/* Dividends paid */}
                  <tr className="border-t border-navy/10">
                    <td className="px-3 py-2 font-semibold text-navy">Dividends paid</td>
                    {eqColumns.map((c) => (
                      <td key={c.key} className="px-3 py-1">
                        <div className="flex items-center gap-1.5 justify-end">
                          <ConfidenceDot
                            confidence={equityConf[`dividends_${c.key}`]}
                          />
                          <Input
                            type="number"
                            step="0.001"
                            placeholder="0.000"
                            value={
                              equity[`dividends_${c.key}`] === undefined ||
                              equity[`dividends_${c.key}`] === null
                                ? ''
                                : String(equity[`dividends_${c.key}`])
                            }
                            onChange={(e) =>
                              setEquity((p) => ({
                                ...p,
                                [`dividends_${c.key}`]: e.target.value,
                              }))
                            }
                            className="h-8 text-right font-body bg-white border-navy/15 focus:border-gold focus:ring-gold"
                          />
                        </div>
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono text-gold font-semibold">
                      {fmtKwd(equityRowSum('dividends'))}
                    </td>
                  </tr>

                  {/* Share issuances */}
                  <tr className="border-t border-navy/10">
                    <td className="px-3 py-2 font-semibold text-navy">Share issuances</td>
                    {eqColumns.map((c) => (
                      <td key={c.key} className="px-3 py-1">
                        <div className="flex items-center gap-1.5 justify-end">
                          <ConfidenceDot
                            confidence={equityConf[`issuances_${c.key}`]}
                          />
                          <Input
                            type="number"
                            step="0.001"
                            placeholder="0.000"
                            value={
                              equity[`issuances_${c.key}`] === undefined ||
                              equity[`issuances_${c.key}`] === null
                                ? ''
                                : String(equity[`issuances_${c.key}`])
                            }
                            onChange={(e) =>
                              setEquity((p) => ({
                                ...p,
                                [`issuances_${c.key}`]: e.target.value,
                              }))
                            }
                            className="h-8 text-right font-body bg-white border-navy/15 focus:border-gold focus:ring-gold"
                          />
                        </div>
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono text-gold font-semibold">
                      {fmtKwd(equityRowSum('issuances'))}
                    </td>
                  </tr>

                  {/* Closing balance */}
                  <tr className="border-t-2 border-gold bg-gold/10">
                    <td className="px-3 py-2 font-bold text-navy">Closing balance</td>
                    {eqColumns.map((c) => (
                      <td
                        key={c.key}
                        className="px-3 py-2 text-right font-mono font-bold text-gold"
                      >
                        {fmtKwd(equityClosing(c.key))}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono font-bold text-gold">
                      {fmtKwd(totalClosingEquity)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex justify-end mt-6">
              <Button
                onClick={() => persist('Statement of changes in equity', { equity })}
                disabled={saving}
                className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {t('fs.save.equity', 'Save Equity')}
              </Button>
            </div>
          </div>
        )}

        {/* ---------------- Notes ---------------- */}
        {subTab === 'notes' && (
          <div>
            <StatementHeader
              title={t('fs.notes.title', 'Notes to the Financial Statements')}
              subtitle={t('fs.income.subtitle', 'For the year ended {date}').replace(
                '{date}',
                fiscalYearLabel
              )}
            />

            <StatementExtractUpload
              clientId={clientId}
              statement="notes"
              onExtracted={onNotesExtracted}
            />

            <div className="space-y-4">
              {NOTES_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="block font-body font-semibold text-sm text-navy mb-1">
                    {f.label}
                  </label>
                  <Textarea
                    rows={f.large ? 5 : 3}
                    value={
                      typeof notesData[f.key] === 'string'
                        ? (notesData[f.key] as string)
                        : ''
                    }
                    onChange={(e) =>
                      setNotesData((p) => ({ ...p, [f.key]: e.target.value }))
                    }
                    className="font-body text-sm bg-white border-navy/15 focus:border-gold focus:ring-gold"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end mt-6">
              <Button
                onClick={() => persist('Notes', { notes: notesData })}
                disabled={saving}
                className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {t('fs.save.notes', 'Save Notes')}
              </Button>
            </div>
          </div>
        )}

        {/* ---------------- Generate XBRL ---------------- */}
        {subTab === 'generate' && (
          <div>
            <StatementHeader
              title={t('fs.generate.title', 'Generate XBRL Filing')}
              subtitle={t(
                'fs.generate.subtitle',
                'Review readiness, complete entity information, then generate your IFRS-tagged XBRL filing.'
              )}
            />

            {/* Readiness summary — 18 required XBRL fields.
                One system, no /100. Same numbers appear on the dashboard
                card, the client-file header, and here. */}
            <div className="bg-light-grey p-4 sm:p-6 mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
                <div>
                  <div className="font-heading font-bold text-navy text-lg">
                    {t('fs.readiness.heading', 'Filing Readiness')}
                  </div>
                  <div className="font-body text-xs text-gray-500">
                    {t(
                      'fs.readiness.subheading',
                      'Required XBRL fields across Entity Info + 4 IFRS statements'
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="text-3xl font-heading font-bold text-navy"
                    dir="ltr"
                    style={{ unicodeBidi: 'isolate' }}
                  >
                    {readiness.filled}/{readiness.total}
                  </div>
                  {readiness.isReady ? (
                    <span
                      className="px-3 py-1 font-body text-xs font-bold uppercase tracking-wider border"
                      style={{
                        backgroundColor: '#E6F1EA',
                        color: '#2E6B4F',
                        borderColor: '#B7D6C3',
                      }}
                    >
                      {t('readiness.qaydReady', 'Qayd Ready')}
                    </span>
                  ) : (
                    <span
                      className="px-3 py-1 font-body text-xs font-bold uppercase tracking-wider border"
                      style={{
                        backgroundColor: '#F5EEDC',
                        color: '#B08D3F',
                        borderColor: '#E1CDA0',
                      }}
                    >
                      {t('readiness.qaydPending', 'Qayd Pending')}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: t('readiness.groupEntity', 'Entity'),
                    filled: readiness.entity.filled,
                    total: readiness.entity.total,
                  },
                  {
                    label: t('readiness.groupIncome', 'Income'),
                    filled: readiness.income.filled,
                    total: readiness.income.total,
                  },
                  {
                    label: t('readiness.groupBalance', 'Balance'),
                    filled: readiness.balance.filled,
                    total: readiness.balance.total,
                  },
                  {
                    label: t('readiness.groupCash', 'Cash'),
                    filled: readiness.cash.filled,
                    total: readiness.cash.total,
                  },
                  {
                    label: t('readiness.groupNotes', 'Notes'),
                    filled: readiness.notes.filled,
                    total: readiness.notes.total,
                  },
                ].map((row) => {
                  const complete = row.filled === row.total;
                  return (
                    <div key={row.label}>
                      <div className="flex items-center justify-between text-sm font-body mb-1">
                        <span className="text-navy font-semibold">
                          {row.label}
                        </span>
                        <span
                          className="font-mono"
                          style={{
                            color: complete ? '#2E6B4F' : '#6B7280',
                          }}
                        >
                          {row.filled}/{row.total}{' '}
                          {t('fs.readiness.fields', 'required')}
                        </span>
                      </div>
                      <div className="h-2 bg-navy/10 rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all duration-500 rounded-full"
                          style={{
                            width: `${(row.filled / row.total) * 100}%`,
                            backgroundColor: complete ? '#2E6B4F' : '#C9A84C',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <XbrlExport
              clientId={clientId}
              clientName={clientName}
              readiness={readiness}
              financialSummary={{
                income: {
                  totalRevenue:
                    num(income, 'revenue') + num(income, 'other_income'),
                  totalExpenses:
                    num(income, 'cost_of_sales') +
                    num(income, 'distribution_costs') +
                    num(income, 'administrative_expenses') +
                    num(income, 'other_expenses') +
                    num(income, 'finance_costs') +
                    num(income, 'income_tax_expense'),
                  profitForPeriod,
                  totalComprehensiveIncome,
                },
                balance: {
                  totalAssets,
                  totalLiabilities,
                  totalEquity: totalEquityBs,
                  balanceMatches,
                },
                cashFlows: {
                  netOperating,
                  netInvesting,
                  netFinancing,
                  netCashChange,
                },
                equity: {
                  closingTotalEquity: totalClosingEquity,
                },
                notes: {
                  basisOfPreparation:
                    typeof notesData.basis_of_preparation === 'string'
                      ? notesData.basis_of_preparation
                      : '',
                },
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}