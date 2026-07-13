/**
 * Client-side wrapper around the XBRL Entity Information endpoints.
 *
 * Each client file has at most one persisted entity-info row. The form on
 * the XBRL Export tab loads it on mount, lets the user edit, and saves
 * via PUT. Returned shape mirrors the backend response.
 */
import { client } from '@/lib/api';

export interface XbrlEntityInfoRecord {
  id: number;
  client_id: number;
  reporting_entity_name: string;
  commercial_registration_number: string;
  fiscal_year_start_date: string;
  fiscal_year_end_date: string;
  audit_firm_name: string;
  auditor_name: string;
  updated_at: string | null;
}

export interface XbrlEntityInfoBody {
  reporting_entity_name?: string;
  commercial_registration_number?: string;
  fiscal_year_start_date?: string;
  fiscal_year_end_date?: string;
  audit_firm_name?: string;
  auditor_name?: string;
}

/** GET the persisted Entity Information for a client file, or null. */
export async function getXbrlEntityInfo(
  clientId: number
): Promise<XbrlEntityInfoRecord | null> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-entity-info`,
    method: 'GET',
  });
  // Backend returns null when nothing saved yet.
  if (!resp.data) return null;
  return resp.data as XbrlEntityInfoRecord;
}

/** PUT (upsert) the Entity Information for a client file. */
export async function upsertXbrlEntityInfo(
  clientId: number,
  body: XbrlEntityInfoBody
): Promise<XbrlEntityInfoRecord> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${clientId}/xbrl-entity-info`,
    method: 'PUT',
    data: {
      reporting_entity_name: body.reporting_entity_name ?? '',
      commercial_registration_number: body.commercial_registration_number ?? '',
      fiscal_year_start_date: body.fiscal_year_start_date ?? '',
      fiscal_year_end_date: body.fiscal_year_end_date ?? '',
      audit_firm_name: body.audit_firm_name ?? '',
      auditor_name: body.auditor_name ?? '',
    },
  });
  return resp.data as XbrlEntityInfoRecord;
}