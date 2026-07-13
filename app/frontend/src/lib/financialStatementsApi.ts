/**
 * Frontend wrapper around the per-client Financial Statements REST API.
 *
 * Only the five line-item / notes JSON blobs are persisted server-side.
 * The frontend is the single source of truth for line-item shape — the
 * server stores whatever dictionary we send under each statement and
 * returns it verbatim. That keeps the UI free to evolve without
 * requiring a fresh backend migration each time the IFRS line list
 * changes.
 */
import { client } from '@/lib/api';

export type FinStatementMap = Record<string, number | string | null | undefined>;

export interface FinancialStatementsRecord {
  id: number;
  client_id: number;
  income_statement: FinStatementMap;
  balance_sheet: FinStatementMap;
  cash_flows: FinStatementMap;
  equity: FinStatementMap;
  notes: FinStatementMap;
}

export interface FinancialStatementsUpdate {
  income_statement?: FinStatementMap;
  balance_sheet?: FinStatementMap;
  cash_flows?: FinStatementMap;
  equity?: FinStatementMap;
  notes?: FinStatementMap;
}

export type StatementSlug = 'income' | 'balance' | 'cashflows' | 'equity' | 'notes';

export interface FieldExtraction {
  value: number | string | null;
  confidence: number; // 0–100
}

export interface ExtractSummary {
  success: number;
  review: number;
  unmapped: number;
}

export interface ExtractResponse {
  fields: Record<string, FieldExtraction>;
  summary: ExtractSummary;
}

/**
 * Send a document (PDF / image / Excel) to the backend for AI-assisted
 * IFRS extraction. The backend processes and discards the file —
 * nothing is persisted.
 */
export async function extractFinancialStatement(
  clientId: number,
  statement: StatementSlug,
  fileBase64: string,
  originalFilename: string
): Promise<ExtractResponse> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/financial-statements/extract?statement=${statement}`,
    method: 'POST',
    data: {
      file_base64: fileBase64,
      original_filename: originalFilename,
    },
  });
  return resp.data as ExtractResponse;
}

/** GET the saved record for a client. Returns null when nothing has been saved yet. */
export async function getFinancialStatements(
  clientId: number
): Promise<FinancialStatementsRecord | null> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/financial-statements`,
    method: 'GET',
  });
  if (!resp.data) return null;
  return resp.data as FinancialStatementsRecord;
}

/**
 * Partial-update a client's financial statements. Only keys present in
 * `payload` are persisted; the rest are left untouched server-side.
 */
export async function saveFinancialStatements(
  clientId: number,
  payload: FinancialStatementsUpdate
): Promise<FinancialStatementsRecord> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/financial-statements`,
    method: 'PUT',
    data: payload,
  });
  return resp.data as FinancialStatementsRecord;
}