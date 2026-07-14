/**
 * Batch loader that pulls readiness + missing-field data for every
 * client file the accountant sees on the dashboard.
 *
 * The dashboard needs three things and they must be internally
 * consistent:
 *
 *   1. Summary stat cards (Total / Qayd Ready / Qayd Pending).
 *   2. Per-client readiness cards.
 *   3. The Needs Attention table listing every unfilled field.
 *
 * All three are derived from the same underlying (entity_info,
 * financial_statements) tuple per client, so we fetch them once here
 * and hand every consumer the same snapshot. Failures are silently
 * downgraded to "unknown" so one broken client can never take down
 * the whole dashboard.
 */
import { getFinancialStatements } from '@/lib/financialStatementsApi';
import { getXbrlEntityInfo } from '@/lib/xbrlEntityInfoApi';
import {
  computeReadiness,
  type ReadinessBreakdown,
} from '@/lib/clientReadiness';
import type { ClientFileStats } from '@/lib/clientFilesApi';
import {
  computeMissingFields,
  type MissingField,
} from '@/lib/missingFields';

export interface ClientReadinessRow {
  client: ClientFileStats;
  readiness: ReadinessBreakdown;
  missing: MissingField[];
}

/**
 * Fetch entity-info + financial-statements for every client in the
 * given list and produce a fully-computed readiness row per client.
 * Errors on individual clients are swallowed (they render as 0/18).
 */
export async function loadAllClientsReadiness(
  clients: ClientFileStats[]
): Promise<ClientReadinessRow[]> {
  const rows = await Promise.all(
    clients.map(async (c) => {
      const [entity, statements] = await Promise.all([
        getXbrlEntityInfo(c.id).catch(() => null),
        getFinancialStatements(c.id).catch(() => null),
      ]);
      const bundle = {
        income: statements?.income_statement,
        balance: statements?.balance_sheet,
        cashflows: statements?.cash_flows,
        notes: statements?.notes,
      };
      const readiness = computeReadiness(entity, bundle);
      const missing = computeMissingFields(entity, bundle);
      return { client: c, readiness, missing };
    })
  );
  return rows;
}