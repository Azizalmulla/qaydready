import { client } from '@/lib/api';

export interface ClientFileStats {
  id: number;
  user_id: string;
  firm_id: number | null;
  name: string;
  notes: string | null;
  sort_order: number;
  is_complete: boolean;
  created_at: string | null;
  invoice_count: number;
  debit_total: number;
  credit_total: number;
  net_total: number;
}

export async function listClientFiles(): Promise<ClientFileStats[]> {
  const resp = await client.apiCall.invoke({
    url: '/api/v1/client-files',
    method: 'GET',
  });
  return (resp.data as { items: ClientFileStats[] }).items || [];
}

export async function createClientFile(
  name: string,
  notes?: string
): Promise<ClientFileStats> {
  const resp = await client.apiCall.invoke({
    url: '/api/v1/client-files',
    method: 'POST',
    data: { name, notes: notes || null },
  });
  return resp.data as ClientFileStats;
}

export async function getClientFile(id: number): Promise<ClientFileStats> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${id}`,
    method: 'GET',
  });
  return resp.data as ClientFileStats;
}

export async function updateClientFile(
  id: number,
  data: { name?: string; notes?: string }
): Promise<ClientFileStats> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${id}`,
    method: 'PATCH',
    data,
  });
  return resp.data as ClientFileStats;
}

export async function deleteClientFile(id: number): Promise<void> {
  await client.apiCall.invoke({
    url: `/api/v1/client-files/${id}`,
    method: 'DELETE',
  });
}

export async function moveInvoiceToClient(
  invoiceId: number,
  clientId: number | null
): Promise<void> {
  await client.apiCall.invoke({
    url: `/api/v1/client-files/invoices/${invoiceId}/move`,
    method: 'PATCH',
    data: { client_id: clientId },
  });
}

/** Persist a new client-card ordering. `orderedIds[0]` becomes the first card. */
export async function reorderClientFiles(
  orderedIds: number[]
): Promise<void> {
  await client.apiCall.invoke({
    url: '/api/v1/client-files/reorder',
    method: 'POST',
    data: { ordered_ids: orderedIds },
  });
}

/** Toggle the is_complete flag of a client file. */
export async function setClientFileComplete(
  id: number,
  isComplete: boolean
): Promise<ClientFileStats> {
  const resp = await client.apiCall.invoke({
    url: `/api/v1/client-files/${id}/complete`,
    method: 'PATCH',
    data: { is_complete: isComplete },
  });
  return resp.data as ClientFileStats;
}