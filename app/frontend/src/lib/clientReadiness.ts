/**
 * Client-file XBRL filing readiness calculator.
 *
 * Per the QaydReady spec, a client file is "QAYD READY" once all 18
 * required filing fields are filled. The 18 fields are split across five
 * groups so the UI can show progress per group:
 *
 *   - Entity Information (6): reporting entity name, CR number, audit
 *     firm name, auditor name, fiscal year start date, fiscal year end
 *     date.
 *   - Income Statement (4): revenue, cost_of_sales, distribution_costs,
 *     administrative_expenses.
 *   - Balance Sheet (4): trade_receivables, cash, trade_payables,
 *     issued_capital.
 *   - Cash Flows (2): cash_from_customers, cash_beginning.
 *   - Notes (2): basis_of_preparation, ifrs_compliance.
 *
 * The keys above match the keys already persisted by the Financial
 * Statements module (see `FinancialStatements.tsx` and the
 * `financial_statements` backend model) so no schema changes are
 * required.
 *
 * A group is considered "complete" when every one of its required keys
 * has a non-empty value (non-zero for numeric fields, non-blank for
 * text fields). The readiness card and stat tiles use this to switch
 * between the green ("complete") and amber ("incomplete") states.
 */

import type { FinStatementMap } from '@/lib/financialStatementsApi';
import type { XbrlEntityInfoRecord } from '@/lib/xbrlEntityInfoApi';

/** Required entity-info keys (6 fields). */
export const ENTITY_REQUIRED_FIELDS: (keyof XbrlEntityInfoRecord)[] = [
  'reporting_entity_name',
  'commercial_registration_number',
  'audit_firm_name',
  'auditor_name',
  'fiscal_year_start_date',
  'fiscal_year_end_date',
];

/** Required income-statement keys (4 numeric fields). */
export const INCOME_REQUIRED_KEYS = [
  'revenue',
  'cost_of_sales',
  'distribution_costs',
  'administrative_expenses',
];

/** Required balance-sheet keys (4 numeric fields). */
export const BALANCE_REQUIRED_KEYS = [
  'trade_receivables',
  'cash',
  'trade_payables',
  'issued_capital',
];

/** Required cash-flows keys (2 numeric fields). */
export const CASH_REQUIRED_KEYS = ['cash_from_customers', 'cash_beginning'];

/** Required notes keys (2 text fields). */
export const NOTES_REQUIRED_KEYS = ['basis_of_preparation', 'ifrs_compliance'];

export const REQUIRED_TOTALS = {
  entity: ENTITY_REQUIRED_FIELDS.length,
  income: INCOME_REQUIRED_KEYS.length,
  balance: BALANCE_REQUIRED_KEYS.length,
  cash: CASH_REQUIRED_KEYS.length,
  notes: NOTES_REQUIRED_KEYS.length,
  total:
    ENTITY_REQUIRED_FIELDS.length +
    INCOME_REQUIRED_KEYS.length +
    BALANCE_REQUIRED_KEYS.length +
    CASH_REQUIRED_KEYS.length +
    NOTES_REQUIRED_KEYS.length,
} as const;

export interface ReadinessBreakdown {
  entity: { filled: number; total: number };
  income: { filled: number; total: number };
  balance: { filled: number; total: number };
  cash: { filled: number; total: number };
  notes: { filled: number; total: number };
  /** Sum of filled counts across all 5 groups. */
  filled: number;
  /** Total required fields (18). */
  total: number;
  /** True when filled === total. */
  isReady: boolean;
  /** Statements-only aggregate (Income + Balance + Cash). Excludes Notes. */
  statementsFilled: number;
  statementsTotal: number;
}

/** Non-empty text check for entity-info string fields. */
export function isEntityFieldFilled(
  entity: Partial<XbrlEntityInfoRecord> | null | undefined,
  key: keyof XbrlEntityInfoRecord
): boolean {
  if (!entity) return false;
  const v = entity[key];
  if (v === null || v === undefined) return false;
  return String(v).trim().length > 0;
}

/**
 * Non-empty numeric check for financial-statement map entries.
 * A numeric field is "filled" when it parses to a finite non-zero
 * number. Zero (0 / "0" / "0.000") counts as not filled so a client
 * file that only has placeholder zeros does not appear QAYD-ready.
 */
export function isNumericFieldFilled(
  map: FinStatementMap | null | undefined,
  key: string
): boolean {
  if (!map) return false;
  const v = map[key];
  if (v === null || v === undefined || v === '') return false;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) && n !== 0;
}

/** Non-empty text check for free-text statement fields (Notes). */
export function isTextFieldFilled(
  map: FinStatementMap | null | undefined,
  key: string
): boolean {
  if (!map) return false;
  const v = map[key];
  if (v === null || v === undefined) return false;
  return typeof v === 'string' && v.trim().length > 0;
}

export interface StatementBundle {
  income?: FinStatementMap | null;
  balance?: FinStatementMap | null;
  cashflows?: FinStatementMap | null;
  notes?: FinStatementMap | null;
}

/**
 * Compute the full 18-field readiness breakdown for a client file.
 *
 * Callers pass whatever they have loaded — missing sections simply
 * report 0 filled. This keeps the calculation cheap so the dashboard
 * card grid can call it on every render without a network round-trip.
 */
export function computeReadiness(
  entity: Partial<XbrlEntityInfoRecord> | null | undefined,
  statements: StatementBundle | null | undefined
): ReadinessBreakdown {
  const entityFilled = ENTITY_REQUIRED_FIELDS.filter((k) =>
    isEntityFieldFilled(entity, k)
  ).length;
  const incomeFilled = INCOME_REQUIRED_KEYS.filter((k) =>
    isNumericFieldFilled(statements?.income, k)
  ).length;
  const balanceFilled = BALANCE_REQUIRED_KEYS.filter((k) =>
    isNumericFieldFilled(statements?.balance, k)
  ).length;
  const cashFilled = CASH_REQUIRED_KEYS.filter((k) =>
    isNumericFieldFilled(statements?.cashflows, k)
  ).length;
  const notesFilled = NOTES_REQUIRED_KEYS.filter((k) =>
    isTextFieldFilled(statements?.notes, k)
  ).length;

  const filled =
    entityFilled + incomeFilled + balanceFilled + cashFilled + notesFilled;
  const total = REQUIRED_TOTALS.total;

  return {
    entity: { filled: entityFilled, total: REQUIRED_TOTALS.entity },
    income: { filled: incomeFilled, total: REQUIRED_TOTALS.income },
    balance: { filled: balanceFilled, total: REQUIRED_TOTALS.balance },
    cash: { filled: cashFilled, total: REQUIRED_TOTALS.cash },
    notes: { filled: notesFilled, total: REQUIRED_TOTALS.notes },
    filled,
    total,
    isReady: filled === total,
    statementsFilled: incomeFilled + balanceFilled + cashFilled,
    statementsTotal:
      REQUIRED_TOTALS.income + REQUIRED_TOTALS.balance + REQUIRED_TOTALS.cash,
  };
}