import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { client } from '@/lib/api';
import {
  Building2,
  FileText,
  Calendar,
  DollarSign,
  Tag,
  CheckCircle2,
  User,
  MapPin,
  CreditCard,
  ClipboardList,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  ShieldAlert,
  Phone,
  Hash,
} from 'lucide-react';
import { toast } from 'sonner';

export type FieldConfidence = 'High' | 'Medium' | 'Low';

export interface ExtractedInvoiceData {
  vendor_name: string | null;
  vendor_address: string | null;
  vendor_cr_number: string | null;
  vendor_contact: string | null;
  buyer_name: string | null;
  buyer_address: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  payment_terms: string | null;
  subtotal_kwd: number | null;
  total_amount: number | null;
  currency: string | null;
  debit_credit: string | null;
  category: string | null;
  payment_method: string | null;
  purchase_order_number: string | null;
  payment_status: string | null;
  notes: string | null;
  line_items: Array<{
    description: string | null;
    quantity: number | null;
    unit_price: number | null;
    total: number | null;
  }> | null;
  field_confidences?: Record<string, FieldConfidence> | null;
  // New in 2026-04: scoring computed in parallel with extraction via asyncio.gather.
  confidence_score?: number | null;
  confidence_color?: 'green' | 'amber' | 'red' | null;
  compliance_score?: number | null;
  compliance_color?: 'green' | 'amber' | 'red' | null;
  compliance_checks?: Array<{
    id: number;
    name: string;
    passed: boolean;
  }> | null;
}

interface InvoiceUploadOverlayProps {
  visible: boolean;
  file: File | null;
  onConfirm: (data: ExtractedInvoiceData) => void;
  onClose: () => void;
}

export default function InvoiceUploadOverlay({
  visible,
  file,
  onConfirm,
  onClose,
}: InvoiceUploadOverlayProps) {
  const [phase, setPhase] = useState<'loading' | 'results' | 'error'>('loading');
  const [extractedData, setExtractedData] = useState<ExtractedInvoiceData | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [showLineItems, setShowLineItems] = useState(false);

  useEffect(() => {
    if (visible && file) {
      setPhase('loading');
      setExtractedData(null);
      setErrorMessage('');
      extractInvoice(file);
    }
  }, [visible, file]);

  const fileToBase64 = (f: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(f);
    });
  };

  const extractInvoice = async (f: File) => {
    try {
      const base64 = await fileToBase64(f);

      const response = await client.apiCall.invoke({
        url: '/api/v1/invoices/extract',
        method: 'POST',
        data: {
          file_base64: base64,
          original_filename: f.name,
        },
        options: {
          timeout: 120000,
        },
      });

      const data = response.data as ExtractedInvoiceData;
      setExtractedData(data);
      setPhase('results');
    } catch (err: any) {
      console.error('AI extraction failed:', err);
      const detail = err?.data?.detail || err?.response?.data?.detail || err?.message || 'Extraction failed';
      setErrorMessage(detail);
      setPhase('error');
    }
  };

  const handleEditField = (field: keyof ExtractedInvoiceData, value: string) => {
    if (!extractedData) return;
    const numericFields = ['subtotal_kwd', 'total_amount'];
    if (numericFields.includes(field)) {
      setExtractedData({
        ...extractedData,
        [field]: value ? parseFloat(value) : null,
      });
    } else {
      setExtractedData({
        ...extractedData,
        [field]: value || null,
      });
    }
  };

  if (!visible) return null;

  const formatAmount = (val: number | null | undefined) => {
    if (val == null) return '—';
    return `KWD ${val.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
  };

  const isCrCompliant = extractedData?.vendor_cr_number != null && extractedData.vendor_cr_number.trim() !== '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/90 backdrop-blur-sm">
      {phase === 'loading' ? (
        <div className="flex flex-col items-center gap-6">
          {/* Pulsing Document Icon Animation */}
          <div
            className="relative flex items-center justify-center"
            style={{ width: 200, height: 200 }}
          >
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(196,168,100,0.25) 0%, transparent 70%)',
                animation: 'goldPulseOuter 2s ease-in-out infinite',
              }}
            />
            <div
              className="absolute rounded-full"
              style={{
                width: 140,
                height: 140,
                background: 'radial-gradient(circle, rgba(196,168,100,0.15) 0%, transparent 70%)',
                animation: 'goldPulseInner 2s ease-in-out infinite 0.3s',
              }}
            />
            <div
              className="relative z-10 flex items-center justify-center rounded-2xl"
              style={{
                width: 100,
                height: 100,
                background: 'linear-gradient(135deg, rgba(196,168,100,0.2) 0%, rgba(196,168,100,0.05) 100%)',
                border: '2px solid rgba(196,168,100,0.3)',
                animation: 'goldIconFloat 3s ease-in-out infinite',
              }}
            >
              <FileText
                className="text-gold"
                style={{
                  width: 48,
                  height: 48,
                  filter: 'drop-shadow(0 0 8px rgba(196,168,100,0.5))',
                  animation: 'goldIconSpin 4s ease-in-out infinite',
                }}
              />
            </div>
            <style>{`
              @keyframes goldPulseOuter {
                0%, 100% { transform: scale(0.85); opacity: 0.4; }
                50% { transform: scale(1.1); opacity: 0.8; }
              }
              @keyframes goldPulseInner {
                0%, 100% { transform: scale(0.9); opacity: 0.3; }
                50% { transform: scale(1.15); opacity: 0.7; }
              }
              @keyframes goldIconFloat {
                0%, 100% { transform: translateY(0); box-shadow: 0 0 20px rgba(196,168,100,0.2); }
                50% { transform: translateY(-8px); box-shadow: 0 8px 30px rgba(196,168,100,0.35); }
              }
              @keyframes goldIconSpin {
                0%, 100% { transform: rotate(0deg) scale(1); }
                25% { transform: rotate(-3deg) scale(1.05); }
                75% { transform: rotate(3deg) scale(1.05); }
              }
            `}</style>
          </div>

          <h2
            className="text-gold text-center"
            style={{
              fontFamily: "'Playfair Display', serif",
              fontSize: '24px',
              fontWeight: 700,
            }}
          >
            Crunching the numbers...
          </h2>

          <p
            className="text-center"
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: '14px',
              color: '#D1D5DB',
            }}
          >
            AI is carefully extracting your invoice data
          </p>

          <Button
            onClick={onClose}
            variant="ghost"
            className="text-gray-400 hover:text-white mt-2"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Cancel
          </Button>
        </div>
      ) : phase === 'error' ? (
        <div className="w-full max-w-md mx-4">
          <div className="bg-white border border-red-200 overflow-hidden">
            <div className="bg-navy px-6 py-4 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-red-400" />
              <h3
                className="text-red-400 font-semibold"
                style={{ fontFamily: "'Playfair Display', serif", fontSize: '20px' }}
              >
                Extraction Failed
              </h3>
            </div>
            <div className="px-6 py-6">
              <p className="font-body text-gray-600 text-sm mb-4">
                {errorMessage}
              </p>
              <p className="font-body text-gray-400 text-xs">
                Please try again or upload a clearer image of the invoice.
              </p>
            </div>
            <div className="px-6 py-4 flex gap-3 border-t border-gray-100">
              <Button
                onClick={() => {
                  if (file) {
                    setPhase('loading');
                    extractInvoice(file);
                  }
                }}
                className="flex-1 bg-gold text-navy font-semibold hover:bg-gold/90"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <Loader2 className="w-4 h-4 mr-2" />
                Retry
              </Button>
              <Button
                onClick={onClose}
                variant="outline"
                className="border-navy/20 text-navy font-semibold hover:bg-navy/5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
          <div className="bg-white border border-gold/30 overflow-hidden">
            {/* Header */}
            <div className="bg-navy px-6 py-4 flex items-center justify-between sticky top-0 z-10">
              <h3
                className="text-gold font-semibold"
                style={{ fontFamily: "'Playfair Display', serif", fontSize: '20px' }}
              >
                Extracted Invoice Data
              </h3>
              <span
                className="text-xs bg-green-400/15 text-green-400 px-2.5 py-1 font-semibold"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                ✓ Complete
              </span>
            </div>

            {/* Compliance Badge */}
            <div className="px-6 pt-4">
              {isCrCompliant ? (
                <div className="flex items-center gap-2 px-4 py-2.5 bg-green-50 border border-green-200">
                  <ShieldCheck className="w-5 h-5 text-green-600 flex-shrink-0" />
                  <span className="text-sm font-body font-semibold text-green-700">
                    ✓ Compliant — CR Number Found
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200">
                  <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0" />
                  <span className="text-sm font-body font-semibold text-amber-700">
                    ⚠ CR Number Missing — May not meet MOCI requirements
                  </span>
                </div>
              )}
            </div>

            {/* Data Fields */}
            <div className="px-6 py-5 space-y-4">
              {/* Vendor Info */}
              <DataField
                icon={Building2}
                label="Vendor"
                value={extractedData?.vendor_name}
                onChange={(v) => handleEditField('vendor_name', v)}
              />
              <DataField
                icon={MapPin}
                label="Vendor Address"
                value={extractedData?.vendor_address}
                onChange={(v) => handleEditField('vendor_address', v)}
              />
              <DataField
                icon={Hash}
                label="CR Number"
                value={extractedData?.vendor_cr_number}
                onChange={(v) => handleEditField('vendor_cr_number', v)}
              />
              <DataField
                icon={Phone}
                label="Vendor Contact"
                value={extractedData?.vendor_contact}
                onChange={(v) => handleEditField('vendor_contact', v)}
              />

              {/* Buyer Info */}
              <DataField
                icon={User}
                label="Buyer"
                value={extractedData?.buyer_name}
                onChange={(v) => handleEditField('buyer_name', v)}
              />
              <DataField
                icon={MapPin}
                label="Buyer Address"
                value={extractedData?.buyer_address}
                onChange={(v) => handleEditField('buyer_address', v)}
              />

              {/* Divider */}
              <div className="h-px bg-navy/10" />

              {/* Invoice Info */}
              <DataField
                icon={FileText}
                label="Invoice #"
                value={extractedData?.invoice_number}
                onChange={(v) => handleEditField('invoice_number', v)}
              />
              <DataField
                icon={Calendar}
                label="Invoice Date"
                value={extractedData?.invoice_date}
                onChange={(v) => handleEditField('invoice_date', v)}
              />
              <DataField
                icon={Calendar}
                label="Due Date"
                value={extractedData?.due_date}
                onChange={(v) => handleEditField('due_date', v)}
              />
              <DataField
                icon={ClipboardList}
                label="Payment Terms"
                value={extractedData?.payment_terms}
                onChange={(v) => handleEditField('payment_terms', v)}
              />
              <DataField
                icon={ClipboardList}
                label="PO Number"
                value={extractedData?.purchase_order_number}
                onChange={(v) => handleEditField('purchase_order_number', v)}
              />

              {/* Divider */}
              <div className="h-px bg-navy/10" />

              {/* Financial Info */}
              <DataField
                icon={DollarSign}
                label="Subtotal"
                value={extractedData?.subtotal_kwd != null ? String(extractedData.subtotal_kwd) : null}
                displayValue={formatAmount(extractedData?.subtotal_kwd)}
                onChange={(v) => handleEditField('subtotal_kwd', v)}
                type="number"
              />
              <DataField
                icon={DollarSign}
                label="Total"
                value={extractedData?.total_amount != null ? String(extractedData.total_amount) : null}
                displayValue={formatAmount(extractedData?.total_amount)}
                onChange={(v) => handleEditField('total_amount', v)}
                type="number"
                highlight
              />

              {/* Divider */}
              <div className="h-px bg-navy/10" />

              {/* Meta Info */}
              <DataField
                icon={Tag}
                label="Category"
                value={extractedData?.category}
                onChange={(v) => handleEditField('category', v)}
              />
              <DataField
                icon={CreditCard}
                label="Payment Method"
                value={extractedData?.payment_method}
                onChange={(v) => handleEditField('payment_method', v)}
              />
              <DataField
                icon={CheckCircle2}
                label="Payment Status"
                value={extractedData?.payment_status}
                onChange={(v) => handleEditField('payment_status', v)}
              />

              {/* Line Items */}
              {extractedData?.line_items && extractedData.line_items.length > 0 && (
                <>
                  <div className="h-px bg-navy/10" />
                  <button
                    onClick={() => setShowLineItems(!showLineItems)}
                    className="flex items-center gap-2 w-full text-left py-1"
                  >
                    <ClipboardList className="w-4 h-4 text-gold" />
                    <span className="text-xs uppercase tracking-wider text-gray-400 font-body">
                      Line Items ({extractedData.line_items.length})
                    </span>
                    {showLineItems ? (
                      <ChevronUp className="w-4 h-4 text-gray-400 ml-auto" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-400 ml-auto" />
                    )}
                  </button>
                  {showLineItems && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-navy/5">
                            <th className="text-left py-2 px-2 font-body font-semibold text-navy text-xs">Description</th>
                            <th className="text-right py-2 px-2 font-body font-semibold text-navy text-xs">Qty</th>
                            <th className="text-right py-2 px-2 font-body font-semibold text-navy text-xs">Unit Price</th>
                            <th className="text-right py-2 px-2 font-body font-semibold text-navy text-xs">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {extractedData.line_items.map((item, idx) => (
                            <tr key={idx} className={idx % 2 === 1 ? 'bg-light-grey' : ''}>
                              <td className="py-1.5 px-2 font-body text-navy text-xs">{item.description || '—'}</td>
                              <td className="py-1.5 px-2 font-mono text-navy/70 text-xs text-right">{item.quantity ?? '—'}</td>
                              <td className="py-1.5 px-2 font-mono text-navy/70 text-xs text-right">
                                {item.unit_price != null ? item.unit_price.toFixed(3) : '—'}
                              </td>
                              <td className="py-1.5 px-2 font-mono font-semibold text-navy text-xs text-right">
                                {item.total != null ? item.total.toFixed(3) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* Notes */}
              {extractedData?.notes && (
                <>
                  <div className="h-px bg-navy/10" />
                  <div className="flex items-start gap-4">
                    <div className="w-9 h-9 bg-gold/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <FileText className="w-4 h-4 text-gold" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs uppercase tracking-wider text-gray-400 font-body">
                        Notes
                      </div>
                      <div className="text-sm font-body text-navy/80 mt-0.5">
                        {extractedData.notes}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Gold divider */}
            <div className="mx-6 h-px bg-gold/30" />

            {/* Confirm Button */}
            <div className="px-6 py-5 flex gap-3 sticky bottom-0 bg-white">
              <Button
                onClick={() => extractedData && onConfirm(extractedData)}
                className="flex-1 bg-gold text-navy font-semibold hover:bg-gold/90 py-5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Confirm & Save
              </Button>
              <Button
                onClick={onClose}
                variant="outline"
                className="border-navy/20 text-navy font-semibold hover:bg-navy/5 py-5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* Inline editable data field component */
function DataField({
  icon: Icon,
  label,
  value,
  displayValue,
  onChange,
  type = 'text',
  highlight = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | null | undefined;
  displayValue?: string;
  onChange: (v: string) => void;
  type?: string;
  highlight?: boolean;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="flex items-center gap-4">
      <div className="w-9 h-9 bg-gold/10 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-gold" />
      </div>
      <div className="flex-1 min-w-0">
        <div
          className="text-xs uppercase tracking-wider"
          style={{ fontFamily: "'Inter', sans-serif", color: '#9CA3AF' }}
        >
          {label}
        </div>
        {editing ? (
          <Input
            type={type}
            step={type === 'number' ? '0.001' : undefined}
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => e.key === 'Enter' && setEditing(false)}
            autoFocus
            className="h-7 text-sm font-body text-navy border-gold/30 focus:border-gold focus:ring-gold mt-0.5"
          />
        ) : (
          <div
            onClick={() => setEditing(true)}
            className={`text-sm font-medium truncate cursor-pointer hover:bg-gold/5 px-1 -mx-1 py-0.5 transition-colors ${
              highlight ? 'text-navy font-bold' : 'text-navy'
            }`}
            style={{ fontFamily: "'Inter', sans-serif" }}
            title="Click to edit"
          >
            {displayValue || value || '—'}
          </div>
        )}
      </div>
    </div>
  );
}