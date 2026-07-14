/**
 * Per-client "missing fields" derivation — powers the Needs Attention
 * table on the QaydReady dashboard.
 *
 * We reuse the same 18-field readiness contract from
 * `@/lib/clientReadiness` (6 entity + 4 income + 4 balance + 2 cash +
 * 2 notes = 18), but instead of returning aggregate counts we return
 * every individual missing field with:
 *
 *   - `sectionKey` — which of the 5 groups the field belongs to.
 *   - `sectionLabelKey` — i18n key for the section column.
 *   - `fieldLabelKey` — i18n key for the field name column.
 *   - `tab` — the ClientDetail tab id that owns this field, so the
 *     Needs Attention row's `Open →` link can deep-link straight to
 *     the right place. Entity fields open the "generate" tab because
 *     that's where the ClientDetail view surfaces Entity Information.
 */
import type { XbrlEntityInfoRecord } from '@/lib/xbrlEntityInfoApi';
import {
  BALANCE_REQUIRED_KEYS,
  CASH_REQUIRED_KEYS,
  ENTITY_REQUIRED_FIELDS,
  INCOME_REQUIRED_KEYS,
  NOTES_REQUIRED_KEYS,
  isEntityFieldFilled,
  isNumericFieldFilled,
  isTextFieldFilled,
  type StatementBundle,
} from '@/lib/clientReadiness';

/** ClientDetail tab id — kept as a string union to avoid a cyclic import. */
export type ClientDetailTab =
  | 'income'
  | 'balance'
  | 'cashflows'
  | 'equity'
  | 'notes'
  | 'generate';

export interface MissingField {
  /** Group this field belongs to. */
  sectionKey: 'entity' | 'income' | 'balance' | 'cash' | 'notes';
  /** i18n key for the section label. */
  sectionLabelKey: string;
  /** i18n key for the field's human-readable name. */
  fieldLabelKey: string;
  /** Which tab of ClientDetail owns this field. */
  tab: ClientDetailTab;
}

const ENTITY_LABEL_KEYS: Record<keyof XbrlEntityInfoRecord, string> = {
  reporting_entity_name: 'dashboard.field.reporting_entity_name',
  commercial_registration_number: 'dashboard.field.commercial_registration_number',
  audit_firm_name: 'dashboard.field.audit_firm_name',
  auditor_name: 'dashboard.field.auditor_name',
  fiscal_year_start_date: 'dashboard.field.fiscal_year_start_date',
  fiscal_year_end_date: 'dashboard.field.fiscal_year_end_date',
} as unknown as Record<keyof XbrlEntityInfoRecord, string>;

const INCOME_LABEL_KEYS: Record<string, string> = {
  revenue: 'dashboard.field.revenue',
  cost_of_sales: 'dashboard.field.cost_of_sales',
  distribution_costs: 'dashboard.field.distribution_costs',
  administrative_expenses: 'dashboard.field.administrative_expenses',
};

const BALANCE_LABEL_KEYS: Record<string, string> = {
  trade_receivables: 'dashboard.field.trade_receivables',
  cash: 'dashboard.field.cash',
  trade_payables: 'dashboard.field.trade_payables',
  issued_capital: 'dashboard.field.issued_capital',
};

const CASH_LABEL_KEYS: Record<string, string> = {
  cash_from_customers: 'dashboard.field.cash_from_customers',
  cash_beginning: 'dashboard.field.cash_beginning',
};

const NOTES_LABEL_KEYS: Record<string, string> = {
  basis_of_preparation: 'dashboard.field.basis_of_preparation',
  ifrs_compliance: 'dashboard.field.ifrs_compliance',
};

/**
 * Compute the full list of missing fields for a single client file.
 * The returned array is empty when the client file is at 18/18.
 */
export function computeMissingFields(
  entity: Partial<XbrlEntityInfoRecord> | null | undefined,
  statements: StatementBundle | null | undefined
): MissingField[] {
  const out: MissingField[] = [];

  for (const key of ENTITY_REQUIRED_FIELDS) {
    if (!isEntityFieldFilled(entity, key)) {
      out.push({
        sectionKey: 'entity',
        sectionLabelKey: 'dashboard.section.entity',
        fieldLabelKey: ENTITY_LABEL_KEYS[key],
        tab: 'generate',
      });
    }
  }

  for (const key of INCOME_REQUIRED_KEYS) {
    if (!isNumericFieldFilled(statements?.income, key)) {
      out.push({
        sectionKey: 'income',
        sectionLabelKey: 'dashboard.section.income',
        fieldLabelKey: INCOME_LABEL_KEYS[key],
        tab: 'income',
      });
    }
  }

  for (const key of BALANCE_REQUIRED_KEYS) {
    if (!isNumericFieldFilled(statements?.balance, key)) {
      out.push({
        sectionKey: 'balance',
        sectionLabelKey: 'dashboard.section.balance',
        fieldLabelKey: BALANCE_LABEL_KEYS[key],
        tab: 'balance',
      });
    }
  }

  for (const key of CASH_REQUIRED_KEYS) {
    if (!isNumericFieldFilled(statements?.cashflows, key)) {
      out.push({
        sectionKey: 'cash',
        sectionLabelKey: 'dashboard.section.cash',
        fieldLabelKey: CASH_LABEL_KEYS[key],
        tab: 'cashflows',
      });
    }
  }

  for (const key of NOTES_REQUIRED_KEYS) {
    if (!isTextFieldFilled(statements?.notes, key)) {
      out.push({
        sectionKey: 'notes',
        sectionLabelKey: 'dashboard.section.notes',
        fieldLabelKey: NOTES_LABEL_KEYS[key],
        tab: 'notes',
      });
    }
  }

  return out;
}