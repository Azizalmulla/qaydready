/**
 * Client-side wrapper around the XBRL submission-history endpoints.
 *
 * Every time the accountant clicks "Generate XBRL File" the frontend logs
 * the metadata + XML payload here so the history table stays in sync
 * across reloads and devices. Users download the XML manually via the
 * Download button in the history row.
 */
import { client } from '@/lib/api';

export interface XbrlSubmission {
  id: number;
  client_id: number;
  filename: string;
  fiscal_year_start: string | null;
  fiscal_year_end: string | null;
  readiness_score: number;
  generated_at: string | null;
}

/** GET the submission history for a client file, newest first. */
export async function listXbrlSubmissions(
  clientId: number
): Promise<XbrlSubmission[]> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-submissions`,
    method: 'GET',
  });
  return (resp.data as { items: XbrlSubmission[] }).items || [];
}

/**
 * GET the next incremental version number for a generated XBRL file.
 * Versions are scoped per (client_file, fiscal_year_end).
 */
export async function getNextXbrlSubmissionVersion(
  clientId: number,
  fiscalYearEnd: string | null
): Promise<number> {
  const params = new URLSearchParams();
  if (fiscalYearEnd) params.set('fiscal_year_end', fiscalYearEnd);
  const suffix = params.toString() ? `?${params.toString()}` : '';
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-submissions/next-version${suffix}`,
    method: 'GET',
  });
  const next = (resp.data as { next_version?: number }).next_version;
  return typeof next === 'number' && next > 0 ? next : 1;
}

/** GET the stored XML payload for a single submission row. */
export async function getXbrlSubmissionXml(
  clientId: number,
  submissionId: number
): Promise<{ filename: string; xml_content: string }> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-submissions/${submissionId}/xml`,
    method: 'GET',
  });
  const d = resp.data as { filename: string; xml_content: string };
  return { filename: d.filename, xml_content: d.xml_content || '' };
}

/** POST a new submission-history entry for the given client file. */
export async function createXbrlSubmission(
  clientId: number,
  data: {
    filename: string;
    fiscal_year_start?: string | null;
    fiscal_year_end?: string | null;
    readiness_score: number;
    xml_content?: string;
  }
): Promise<XbrlSubmission> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-submissions`,
    method: 'POST',
    data: {
      filename: data.filename,
      fiscal_year_start: data.fiscal_year_start ?? null,
      fiscal_year_end: data.fiscal_year_end ?? null,
      readiness_score: data.readiness_score,
      xml_content: data.xml_content ?? null,
    },
  });
  return resp.data as XbrlSubmission;
}

/** DELETE a submission-history entry by id. */
export async function deleteXbrlSubmission(
  clientId: number,
  submissionId: number
): Promise<void> {
  await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-submissions/${submissionId}`,
    method: 'DELETE',
  });
}