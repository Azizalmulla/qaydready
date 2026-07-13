import { client } from '@/lib/api';
import type { ExtractedInvoiceData } from '@/components/InvoiceUploadOverlay';

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Build the entity update payload from an extracted invoice result.
 *  Pulls confidence + compliance scores from the extract response if present.
 */
export function buildInvoiceUpdateData(
  extracted: ExtractedInvoiceData & {
    confidence_score?: number | null;
    compliance_score?: number | null;
  },
  clientId: number | null = null
) {
  return {
    invoice_number: extracted.invoice_number || null,
    vendor_name: extracted.vendor_name || null,
    vendor_address: extracted.vendor_address || null,
    vendor_cr_number: extracted.vendor_cr_number || null,
    vendor_contact: extracted.vendor_contact || null,
    buyer_name: extracted.buyer_name || null,
    buyer_address: extracted.buyer_address || null,
    invoice_date: extracted.invoice_date || null,
    due_date: extracted.due_date || null,
    payment_terms: extracted.payment_terms || null,
    subtotal_kwd: extracted.subtotal_kwd ?? null,
    total_amount: extracted.total_amount ?? null,
    currency: extracted.currency || 'KWD',
    debit_credit: extracted.debit_credit || 'Debit',
    category: extracted.category || null,
    payment_method: extracted.payment_method || null,
    purchase_order_number: extracted.purchase_order_number || null,
    payment_status: extracted.payment_status || 'Pending',
    notes: extracted.notes || null,
    line_items: extracted.line_items
      ? JSON.stringify(extracted.line_items)
      : null,
    has_bilingual:
      (extracted as Record<string, unknown>).has_bilingual ?? null,
    field_confidences: extracted.field_confidences
      ? JSON.stringify(extracted.field_confidences)
      : null,
    confidence_score: extracted.confidence_score ?? null,
    compliance_score: extracted.compliance_score ?? null,
    client_id: clientId,
    status: 'completed',
  };
}

export interface ExtractAndSaveResult {
  success: boolean;
  invoiceId?: number;
}

/** Upload a file to storage, create an invoice row, call /extract, and persist. */
export async function extractAndSaveInvoice(
  file: File,
  clientId: number | null = null
): Promise<ExtractAndSaveResult> {
  const base64 = await fileToBase64(file);
  const objectKey = `${Date.now()}_${file.name}`;

  const uploadResp = await client.storage.getUploadUrl({
    bucket_name: 'invoices',
    object_key: objectKey,
  });

  await fetch(uploadResp.data.upload_url, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  });

  const createResp = await client.entities.invoices.create({
    data: {
      status: 'processing',
      file_key: objectKey,
      original_filename: file.name,
      client_id: clientId,
    },
  });

  const invoiceId = createResp.data?.id;

  try {
    const extractResp = await client.apiCall.invoke({
      url: '/api/v1/invoices/extract',
      method: 'POST',
      data: {
        file_base64: base64,
        original_filename: file.name,
      },
      options: { timeout: 120000 },
    });

    const extracted = extractResp.data as ExtractedInvoiceData & {
      confidence_score?: number | null;
      compliance_score?: number | null;
    };

    await client.entities.invoices.update({
      id: String(invoiceId),
      data: buildInvoiceUpdateData(extracted, clientId),
    });

    return { success: true, invoiceId };
  } catch (err) {
    console.error('Extract failed for', file.name, err);
    await client.entities.invoices.update({
      id: String(invoiceId),
      data: { status: 'pending' },
    });
    return { success: false, invoiceId };
  }
}