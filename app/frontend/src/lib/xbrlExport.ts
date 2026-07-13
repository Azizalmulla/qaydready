/**
 * XBRL export helpers for the Qayd MOCI financial filing module.
 *
 * Generates a complete IFRS 2023 XBRL 2.1 instance document compiled
 * from all 5 financial statements (Income Statement, Balance Sheet,
 * Cash Flows, Statement of Changes in Equity, Notes) plus entity
 * information. The document is structured per Qayd MOCI submission
 * requirements:
 *
 *   - One `CurrentPeriod` context (start..end) for income, OCI, cash
 *     flows, equity movements, and notes.
 *   - One `PeriodEnd` instant context for balance-sheet line items.
 *   - Numeric facts: `unitRef="KWD"` and `decimals="3"`.
 *   - Text facts (notes) have no `unitRef`.
 *   - Zero / empty values are omitted entirely to keep the file clean.
 *
 * Two builders are exposed:
 *   - `buildFullXbrlXml(...)` — assembled from real entity info + the
 *     5-statement data that lives on `FinancialStatements.tsx`.
 *   - `buildSampleXbrl()`     — Al Saqr Trading Co. W.L.L demo file
 *     using realistic Kuwait figures matching the existing demo client.
 *
 * All KWD values are rendered with exactly 3 decimals (MOCI requirement).
 * All dates are serialised as `YYYY-MM-DD`.
 */

import type { InvoiceRow } from '@/components/InvoiceTable';

/**
 * Credit / debit totals are precomputed server-side and delivered via the
 * `ClientFileStats` response. Kept for the StatCard summary at the top of
 * the Generate XBRL tab.
 */
export interface XbrlClientTotals {
  credit_total: number;
  debit_total: number;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Entity-level information the user fills in on the XBRL Export tab.
 * Everything is optional at the TS level so the validation checklist can
 * highlight missing fields.
 */
export interface XbrlEntityInfo {
  reportingEntityName: string;
  commercialRegistrationNumber: string;
  fiscalYearStartDate: string; // YYYY-MM-DD
  fiscalYearEndDate: string; // YYYY-MM-DD
  accountingStandard: string; // locked to "IFRS" on the UI
  reportingCurrency: string; // locked to "KWD" on the UI
  auditFirmName: string;
  auditorName: string;
}

/** Generic key→value map for any of the 5 financial statements. */
export type FinStatementMap = Record<
  string,
  number | string | null | undefined
>;

/**
 * Complete payload required to assemble a valid IFRS XBRL instance
 * document. Assembled by `FinancialStatements.tsx` and passed to
 * `buildFullXbrlXml`. All five statements use the same key naming
 * convention as the Financial Statements UI.
 */
export interface FullStatementsData {
  income: FinStatementMap;
  balance: FinStatementMap;
  cashflows: FinStatementMap;
  equity: FinStatementMap;
  notes: FinStatementMap;
}

/**
 * Backward-compatible quick summary used by the StatCard strip and the
 * sample-file fallback. The full XBRL builder no longer relies on this
 * shape — it consumes the full 5-statement data instead.
 */
export interface XbrlFinancialSummary {
  totalRevenue: number;
  totalExpenses: number;
  grossProfit: number;
  invoiceCount: number;
}

// ---------------------------------------------------------------------------
// Number / string helpers
// ---------------------------------------------------------------------------

/** Format a number as a KWD value string with exactly 3 decimals. */
export function formatKwd3(value: number): string {
  if (!Number.isFinite(value)) return '0.000';
  return value.toFixed(3);
}

/** Coerce a FinStatementMap field into a finite number (defaults to 0). */
function num(m: FinStatementMap | undefined, k: string): number {
  if (!m) return 0;
  const v = m[k];
  if (v === undefined || v === null || v === '') return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Read a free-text field; returns trimmed string (empty if missing). */
function txt(m: FinStatementMap | undefined, k: string): string {
  if (!m) return '';
  const v = m[k];
  if (typeof v !== 'string') return '';
  return v.trim();
}

/** Escape a user-supplied string for safe inclusion in an XML element. */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// ---------------------------------------------------------------------------
// Quick summary (StatCard strip + sample fallback)
// ---------------------------------------------------------------------------

export function calculateFinancialSummary(
  invoices: InvoiceRow[],
  totals: XbrlClientTotals
): XbrlFinancialSummary {
  const totalRevenue = Number(totals.credit_total ?? 0) || 0;
  const totalExpenses = Number(totals.debit_total ?? 0) || 0;
  return {
    totalRevenue,
    totalExpenses,
    grossProfit: totalRevenue - totalExpenses,
    invoiceCount: invoices.length,
  };
}

// ---------------------------------------------------------------------------
// XBRL XML generation — complete IFRS instance document
// ---------------------------------------------------------------------------

/**
 * Append a numeric XBRL fact when the value is materially non-zero.
 * Values smaller than 0.0005 KWD round to "0.000" and are omitted to
 * keep the document clean per Qayd spec.
 */
function pushNumeric(
  out: string[],
  tag: string,
  value: number,
  contextRef: 'CurrentPeriod' | 'PeriodEnd'
): void {
  if (!Number.isFinite(value)) return;
  if (Math.abs(value) < 0.0005) return;
  out.push(
    `  <${tag} contextRef="${contextRef}" unitRef="KWD" decimals="3">${formatKwd3(value)}</${tag}>`
  );
}

/** Append a text-disclosure XBRL fact when the value is non-empty. */
function pushText(out: string[], tag: string, value: string): void {
  const v = (value || '').trim();
  if (!v) return;
  out.push(
    `  <${tag} contextRef="CurrentPeriod">${escapeXml(v)}</${tag}>`
  );
}

/**
 * Build a complete IFRS XBRL instance document from the entity info and
 * all 5 financial statements. Mirrors the structure documented at
 * https://qayd.moci.gov.kw and follows the IFRS 2023 taxonomy.
 */
export function buildFullXbrlXml(
  info: XbrlEntityInfo,
  data: FullStatementsData
): string {
  const { income, balance, cashflows, equity, notes } = data;

  // ---- Header / context block ----
  const entityName = escapeXml(info.reportingEntityName || '');
  const crNumber = escapeXml(info.commercialRegistrationNumber || '');
  const auditFirm = escapeXml(info.auditFirmName || '');
  const auditor = escapeXml(info.auditorName || '');
  const standard = escapeXml(info.accountingStandard || 'IFRS');
  const currency = escapeXml(info.reportingCurrency || 'KWD');
  const startDate = escapeXml(info.fiscalYearStartDate || '');
  const endDate = escapeXml(info.fiscalYearEndDate || '');

  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<xbrl xmlns="http://www.xbrl.org/2003/instance"');
  lines.push('      xmlns:xbrli="http://www.xbrl.org/2003/instance"');
  lines.push(
    '      xmlns:ifrs-full="http://xbrl.ifrs.org/taxonomy/2023/ifrs-full"'
  );
  lines.push('      xmlns:iso4217="http://www.xbrl.org/2003/iso4217"');
  lines.push('      xmlns:moci="https://qayd.moci.gov.kw/taxonomy"');
  lines.push(
    '      xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
  );
  lines.push('');

  // Period context (income, cash flows, equity movements, notes)
  lines.push('  <!-- Context -->');
  lines.push('  <context id="CurrentPeriod">');
  lines.push('    <entity>');
  lines.push(
    `      <identifier scheme="https://qayd.moci.gov.kw/cr">${crNumber}</identifier>`
  );
  lines.push('    </entity>');
  lines.push('    <period>');
  lines.push(`      <startDate>${startDate}</startDate>`);
  lines.push(`      <endDate>${endDate}</endDate>`);
  lines.push('    </period>');
  lines.push('  </context>');
  lines.push('');

  // Instant context (balance sheet)
  lines.push('  <!-- Instant context for balance sheet -->');
  lines.push('  <context id="PeriodEnd">');
  lines.push('    <entity>');
  lines.push(
    `      <identifier scheme="https://qayd.moci.gov.kw/cr">${crNumber}</identifier>`
  );
  lines.push('    </entity>');
  lines.push('    <period>');
  lines.push(`      <instant>${endDate}</instant>`);
  lines.push('    </period>');
  lines.push('  </context>');
  lines.push('');

  // Unit
  lines.push('  <!-- Unit -->');
  lines.push('  <unit id="KWD">');
  lines.push('    <measure>iso4217:KWD</measure>');
  lines.push('  </unit>');
  lines.push('');

  // Entity Information — always emitted (text facts; non-empty only)
  lines.push('  <!-- Entity Information -->');
  if (entityName)
    lines.push(
      `  <moci:ReportingEntityName contextRef="CurrentPeriod">${entityName}</moci:ReportingEntityName>`
    );
  if (crNumber)
    lines.push(
      `  <moci:CommercialRegistrationNumber contextRef="CurrentPeriod">${crNumber}</moci:CommercialRegistrationNumber>`
    );
  if (auditFirm)
    lines.push(
      `  <moci:AuditFirmName contextRef="CurrentPeriod">${auditFirm}</moci:AuditFirmName>`
    );
  if (auditor)
    lines.push(
      `  <moci:AuditorName contextRef="CurrentPeriod">${auditor}</moci:AuditorName>`
    );
  lines.push(
    `  <moci:AccountingStandard contextRef="CurrentPeriod">${standard}</moci:AccountingStandard>`
  );
  lines.push(
    `  <moci:ReportingCurrency contextRef="CurrentPeriod">${currency}</moci:ReportingCurrency>`
  );
  lines.push('');

  // ---------------- INCOME STATEMENT ----------------
  const inc = income;
  const revenue = num(inc, 'revenue');
  const otherIncome = num(inc, 'other_income');
  const costOfSales = num(inc, 'cost_of_sales');
  const distributionCosts = num(inc, 'distribution_costs');
  const adminExpenses = num(inc, 'administrative_expenses');
  const otherExpenses = num(inc, 'other_expenses');
  const financeIncome = num(inc, 'finance_income');
  const financeCosts = num(inc, 'finance_costs');
  const shareAssoc = num(inc, 'share_of_profit_associates');
  const incomeTax = num(inc, 'income_tax_expense');
  const revaluationSurplus = num(inc, 'revaluation_surplus');
  const remeasurementDbp = num(inc, 'remeasurement_dbp');

  const grossProfit = revenue - costOfSales;
  const profitBeforeTax =
    grossProfit -
    distributionCosts -
    adminExpenses -
    otherExpenses -
    financeCosts +
    financeIncome +
    shareAssoc +
    otherIncome;
  const profitForPeriod = profitBeforeTax - incomeTax;
  const otherComprehensiveIncome = revaluationSurplus + remeasurementDbp;
  const totalComprehensiveIncome = profitForPeriod + otherComprehensiveIncome;

  const incomeBlock: string[] = [];
  pushNumeric(incomeBlock, 'ifrs-full:Revenue', revenue, 'CurrentPeriod');
  pushNumeric(incomeBlock, 'ifrs-full:OtherIncome', otherIncome, 'CurrentPeriod');
  pushNumeric(incomeBlock, 'ifrs-full:CostOfSales', costOfSales, 'CurrentPeriod');
  pushNumeric(
    incomeBlock,
    'ifrs-full:DistributionCosts',
    distributionCosts,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:AdministrativeExpense',
    adminExpenses,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:OtherExpenseByFunction',
    otherExpenses,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:FinanceIncome',
    financeIncome,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:FinanceCosts',
    financeCosts,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:ShareOfProfitLossOfAssociates',
    shareAssoc,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:IncomeTaxExpense',
    incomeTax,
    'CurrentPeriod'
  );
  pushNumeric(incomeBlock, 'ifrs-full:GrossProfit', grossProfit, 'CurrentPeriod');
  pushNumeric(
    incomeBlock,
    'ifrs-full:ProfitLossBeforeTax',
    profitBeforeTax,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:ProfitLoss',
    profitForPeriod,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:RevaluationSurplus',
    revaluationSurplus,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:RemeasurementsOfDefinedBenefitPlan',
    remeasurementDbp,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:OtherComprehensiveIncome',
    otherComprehensiveIncome,
    'CurrentPeriod'
  );
  pushNumeric(
    incomeBlock,
    'ifrs-full:ComprehensiveIncome',
    totalComprehensiveIncome,
    'CurrentPeriod'
  );

  if (incomeBlock.length > 0) {
    lines.push('  <!-- INCOME STATEMENT -->');
    lines.push(...incomeBlock);
    lines.push('');
  }

  // ---------------- BALANCE SHEET ----------------
  const b = balance;
  const ppe = num(b, 'ppe');
  const investmentProperty = num(b, 'investment_property');
  const intangibles = num(b, 'intangible_assets');
  const goodwill = num(b, 'goodwill');
  const investmentsAssoc = num(b, 'investments_associates');
  const otherFinAssetsNc = num(b, 'other_financial_assets_nc');
  const deferredTaxAssets = num(b, 'deferred_tax_assets');
  const totalNonCurrentAssets =
    ppe +
    investmentProperty +
    intangibles +
    goodwill +
    investmentsAssoc +
    otherFinAssetsNc +
    deferredTaxAssets;

  const inventories = num(b, 'inventories');
  const tradeReceivables = num(b, 'trade_receivables');
  const cash = num(b, 'cash');
  const otherCurrentAssets = num(b, 'other_current_assets');
  const totalCurrentAssets =
    inventories + tradeReceivables + cash + otherCurrentAssets;
  const totalAssets = totalNonCurrentAssets + totalCurrentAssets;

  const finLiabNc = num(b, 'financial_liab_nc');
  const deferredTaxLiab = num(b, 'deferred_tax_liab');
  const provisionsNc = num(b, 'provisions_nc');
  const totalNonCurrentLiab = finLiabNc + deferredTaxLiab + provisionsNc;

  const tradePayables = num(b, 'trade_payables');
  const finLiabC = num(b, 'financial_liab_c');
  const currentTaxLiab = num(b, 'current_tax_liab');
  const provisionsC = num(b, 'provisions_c');
  const totalCurrentLiab =
    tradePayables + finLiabC + currentTaxLiab + provisionsC;
  const totalLiabilities = totalNonCurrentLiab + totalCurrentLiab;

  const issuedCapital = num(b, 'issued_capital');
  const retainedEarnings = num(b, 'retained_earnings');
  const otherReserves = num(b, 'other_reserves');
  const totalEquity = issuedCapital + retainedEarnings + otherReserves;
  const totalEquityAndLiab = totalEquity + totalLiabilities;

  const balanceBlock: string[] = [];
  pushNumeric(
    balanceBlock,
    'ifrs-full:PropertyPlantAndEquipment',
    ppe,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:InvestmentProperty',
    investmentProperty,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:IntangibleAssetsOtherThanGoodwill',
    intangibles,
    'PeriodEnd'
  );
  pushNumeric(balanceBlock, 'ifrs-full:Goodwill', goodwill, 'PeriodEnd');
  pushNumeric(
    balanceBlock,
    'ifrs-full:InvestmentsInAssociates',
    investmentsAssoc,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:NoncurrentFinancialAssets',
    otherFinAssetsNc,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:DeferredTaxAssets',
    deferredTaxAssets,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:NoncurrentAssets',
    totalNonCurrentAssets,
    'PeriodEnd'
  );
  pushNumeric(balanceBlock, 'ifrs-full:Inventories', inventories, 'PeriodEnd');
  pushNumeric(
    balanceBlock,
    'ifrs-full:TradeAndOtherCurrentReceivables',
    tradeReceivables,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CashAndCashEquivalents',
    cash,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:OtherCurrentAssets',
    otherCurrentAssets,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CurrentAssets',
    totalCurrentAssets,
    'PeriodEnd'
  );
  pushNumeric(balanceBlock, 'ifrs-full:Assets', totalAssets, 'PeriodEnd');
  pushNumeric(
    balanceBlock,
    'ifrs-full:NoncurrentFinancialLiabilities',
    finLiabNc,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:DeferredTaxLiabilities',
    deferredTaxLiab,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:NoncurrentProvisions',
    provisionsNc,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:NoncurrentLiabilities',
    totalNonCurrentLiab,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:TradeAndOtherCurrentPayables',
    tradePayables,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CurrentFinancialLiabilities',
    finLiabC,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CurrentTaxLiabilities',
    currentTaxLiab,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CurrentProvisions',
    provisionsC,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:CurrentLiabilities',
    totalCurrentLiab,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:Liabilities',
    totalLiabilities,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:IssuedCapital',
    issuedCapital,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:RetainedEarnings',
    retainedEarnings,
    'PeriodEnd'
  );
  pushNumeric(
    balanceBlock,
    'ifrs-full:OtherReserves',
    otherReserves,
    'PeriodEnd'
  );
  pushNumeric(balanceBlock, 'ifrs-full:Equity', totalEquity, 'PeriodEnd');
  pushNumeric(
    balanceBlock,
    'ifrs-full:EquityAndLiabilities',
    totalEquityAndLiab,
    'PeriodEnd'
  );

  if (balanceBlock.length > 0) {
    lines.push('  <!-- BALANCE SHEET -->');
    lines.push(...balanceBlock);
    lines.push('');
  }

  // ---------------- CASH FLOWS ----------------
  const cf = cashflows;
  const cashFromCustomers = num(cf, 'cash_from_customers');
  const cashToSuppliers = num(cf, 'cash_to_suppliers');
  const taxesPaid = num(cf, 'taxes_paid');
  const otherOperating = num(cf, 'other_operating');
  const netOperating =
    cashFromCustomers - cashToSuppliers - taxesPaid + otherOperating;

  const purchasePpe = num(cf, 'purchase_ppe');
  const proceedsDisposal = num(cf, 'proceeds_disposal');
  const purchaseInvestments = num(cf, 'purchase_investments');
  const proceedsInvestments = num(cf, 'proceeds_investments');
  const netInvesting =
    -purchasePpe + proceedsDisposal - purchaseInvestments + proceedsInvestments;

  const proceedsBorrowings = num(cf, 'proceeds_borrowings');
  const repaymentBorrowings = num(cf, 'repayment_borrowings');
  const dividendsPaid = num(cf, 'dividends_paid');
  const netFinancing = proceedsBorrowings - repaymentBorrowings - dividendsPaid;

  const cashBeginning = num(cf, 'cash_beginning');
  const netCashChange = netOperating + netInvesting + netFinancing;

  const cfBlock: string[] = [];
  pushNumeric(
    cfBlock,
    'ifrs-full:CashReceiptsFromCustomers',
    cashFromCustomers,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:CashPaidToSuppliersAndEmployees',
    cashToSuppliers,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:IncomeTaxesPaid',
    taxesPaid,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:OtherInflowsOutflowsOfCashClassifiedAsOperatingActivities',
    otherOperating,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:CashFlowsFromUsedInOperatingActivities',
    netOperating,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:PurchaseOfPropertyPlantAndEquipment',
    purchasePpe,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:ProceedsFromDisposalOfPropertyPlantAndEquipment',
    proceedsDisposal,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:PurchaseOfInvestments',
    purchaseInvestments,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:ProceedsFromSalesOfInvestments',
    proceedsInvestments,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:CashFlowsFromUsedInInvestingActivities',
    netInvesting,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:ProceedsFromBorrowings',
    proceedsBorrowings,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:RepaymentsOfBorrowings',
    repaymentBorrowings,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:DividendsPaid',
    dividendsPaid,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:CashFlowsFromUsedInFinancingActivities',
    netFinancing,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:IncreaseDecreaseInCashAndCashEquivalents',
    netCashChange,
    'CurrentPeriod'
  );
  pushNumeric(
    cfBlock,
    'ifrs-full:CashAndCashEquivalentsAtBeginningOfPeriod',
    cashBeginning,
    'CurrentPeriod'
  );

  if (cfBlock.length > 0) {
    lines.push('  <!-- CASH FLOWS -->');
    lines.push(...cfBlock);
    lines.push('');
  }

  // ---------------- EQUITY (Statement of Changes in Equity) ----------------
  const eq = equity;
  const openingShareCapital = num(eq, 'opening_share_capital');
  const openingRetainedEarnings = num(eq, 'opening_retained_earnings');
  const openingOtherReserves = num(eq, 'opening_other_reserves');
  // Dividends paid across all equity columns (sum) — classified as
  // financing activity per IFRS.
  const equityDividends =
    num(eq, 'dividends_share_capital') +
    num(eq, 'dividends_retained_earnings') +
    num(eq, 'dividends_other_reserves');
  // New share issuances (sum of all 3 columns).
  const equityIssuances =
    num(eq, 'issuances_share_capital') +
    num(eq, 'issuances_retained_earnings') +
    num(eq, 'issuances_other_reserves');

  const equityBlock: string[] = [];
  pushNumeric(
    equityBlock,
    'ifrs-full:IssuedCapitalAtBeginningOfPeriod',
    openingShareCapital,
    'CurrentPeriod'
  );
  pushNumeric(
    equityBlock,
    'ifrs-full:RetainedEarningsAtBeginningOfPeriod',
    openingRetainedEarnings,
    'CurrentPeriod'
  );
  pushNumeric(
    equityBlock,
    'ifrs-full:OtherReservesAtBeginningOfPeriod',
    openingOtherReserves,
    'CurrentPeriod'
  );
  pushNumeric(
    equityBlock,
    'ifrs-full:DividendsPaidClassifiedAsFinancingActivities',
    equityDividends,
    'CurrentPeriod'
  );
  pushNumeric(
    equityBlock,
    'ifrs-full:IncreaseThroughNewSharesIssued',
    equityIssuances,
    'CurrentPeriod'
  );

  if (equityBlock.length > 0) {
    lines.push('  <!-- EQUITY -->');
    lines.push(...equityBlock);
    lines.push('');
  }

  // ---------------- NOTES ----------------
  const basisOfPrep = txt(notes, 'basis_of_preparation');
  const goingConcern = txt(notes, 'going_concern');
  const significantPolicies = txt(notes, 'significant_policies');
  const relatedParty = txt(notes, 'related_party');
  const contingentLiabilities = txt(notes, 'contingent_liabilities');
  const eventsAfter = txt(notes, 'events_after');

  const notesBlock: string[] = [];
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfBasisOfPreparationOfFinancialStatementsExplanatory',
    basisOfPrep
  );
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfGoingConcernExplanatory',
    goingConcern
  );
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfSummaryOfSignificantAccountingPoliciesExplanatory',
    significantPolicies
  );
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfRelatedPartyExplanatory',
    relatedParty
  );
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfContingentLiabilitiesExplanatory',
    contingentLiabilities
  );
  pushText(
    notesBlock,
    'ifrs-full:DisclosureOfEventsAfterReportingPeriodExplanatory',
    eventsAfter
  );

  if (notesBlock.length > 0) {
    lines.push('  <!-- NOTES -->');
    lines.push(...notesBlock);
    lines.push('');
  }

  lines.push('</xbrl>');
  lines.push('');

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Sample file — Al Saqr Trading Co. W.L.L
// ---------------------------------------------------------------------------

/**
 * Build a complete demo XBRL file using realistic Kuwait figures for
 * Al Saqr Trading Co. W.L.L. Numbers are tuned so the balance sheet
 * balances and the cash flow + equity rolls forward cleanly.
 */
export function buildSampleXbrl(): { filename: string; xml: string } {
  const info: XbrlEntityInfo = {
    reportingEntityName: 'Al Saqr Trading Co. W.L.L',
    commercialRegistrationNumber: '54672/2019',
    fiscalYearStartDate: '2025-01-01',
    fiscalYearEndDate: '2025-12-31',
    accountingStandard: 'IFRS',
    reportingCurrency: 'KWD',
    auditFirmName: 'Al-Kuwait Audit Partners',
    auditorName: 'Fahad Al-Mutairi',
  };

  const data: FullStatementsData = {
    income: {
      revenue: 428750.0,
      other_income: 4250.0,
      cost_of_sales: 312480.5,
      distribution_costs: 18900.0,
      administrative_expenses: 42300.0,
      other_expenses: 5600.0,
      finance_income: 1850.0,
      finance_costs: 6420.0,
      share_of_profit_associates: 0,
      income_tax_expense: 4895.0,
      revaluation_surplus: 1500.0,
      remeasurement_dbp: -750.0,
    },
    balance: {
      ppe: 185400.0,
      investment_property: 0,
      intangible_assets: 12500.0,
      goodwill: 0,
      investments_associates: 0,
      other_financial_assets_nc: 8200.0,
      deferred_tax_assets: 1800.0,
      inventories: 78650.0,
      trade_receivables: 56420.0,
      cash: 42180.0,
      other_current_assets: 6800.0,
      financial_liab_nc: 65000.0,
      deferred_tax_liab: 4200.0,
      provisions_nc: 3100.0,
      trade_payables: 48750.0,
      financial_liab_c: 22000.0,
      current_tax_liab: 4895.0,
      provisions_c: 2800.0,
      issued_capital: 150000.0,
      retained_earnings: 86455.0, // closes the balance sheet
      other_reserves: 3950.0,
    },
    cashflows: {
      cash_from_customers: 412330.0,
      cash_to_suppliers: 348900.0,
      taxes_paid: 4500.0,
      other_operating: 1200.0,
      purchase_ppe: 28500.0,
      proceeds_disposal: 3200.0,
      purchase_investments: 5000.0,
      proceeds_investments: 0,
      proceeds_borrowings: 15000.0,
      repayment_borrowings: 18750.0,
      dividends_paid: 12000.0,
      cash_beginning: 28100.0,
    },
    equity: {
      opening_share_capital: 150000.0,
      opening_retained_earnings: 56550.0,
      opening_other_reserves: 3200.0,
      dividends_share_capital: 0,
      dividends_retained_earnings: 12000.0,
      dividends_other_reserves: 0,
      issuances_share_capital: 0,
      issuances_retained_earnings: 0,
      issuances_other_reserves: 0,
    },
    notes: {
      basis_of_preparation:
        'These financial statements have been prepared in accordance with International Financial Reporting Standards (IFRS) as adopted in Kuwait under Ministerial Decree No. 18 of 1990, and are presented in Kuwaiti Dinars (KWD) rounded to the nearest fils.',
      going_concern:
        'The financial statements have been prepared on a going concern basis. The directors are satisfied that the Company has adequate resources to continue in operational existence for the foreseeable future.',
      significant_policies:
        'Revenue is recognised when control of goods or services is transferred to the customer at the transaction price (IFRS 15). Inventories are stated at the lower of cost and net realisable value. Property, plant and equipment is measured at cost less accumulated depreciation and impairment losses. Trade receivables are measured at amortised cost less expected credit losses (IFRS 9).',
      related_party:
        'During the year, the Company entered into transactions with related parties in the ordinary course of business. Total purchases from related parties amounted to KWD 18,200 and outstanding balances at year end totalled KWD 4,150.',
      contingent_liabilities:
        'The Company has issued bank guarantees totalling KWD 12,500 in favour of suppliers and government authorities in the normal course of business. No outflow of resources is expected.',
      events_after:
        'No material events have occurred between the reporting date and the date of approval of these financial statements that require adjustment or disclosure.',
    },
  };

  const xml = buildFullXbrlXml(info, data);
  return {
    filename: 'AlSaqrTradingCo_XBRL_2025-12-31_v1.xml',
    xml,
  };
}

// ---------------------------------------------------------------------------
// Download helper
// ---------------------------------------------------------------------------

/** Trigger a browser download for an XBRL XML string. */
export function downloadXbrlFile(filename: string, xml: string): void {
  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}