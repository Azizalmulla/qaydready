import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import Header from '@/components/Header';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ArrowLeft,
  Save,
  Loader2,
  FileText,
  Download,
  Brain,
  Check,
  X,
  AlertTriangle,
  Plus,
  Trash2,
  ExternalLink,
  Pencil,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  exportSingleInvoice,
  type ExportFormat,
  type ExportInvoice,
} from '@/lib/invoiceExport';
import { toast } from 'sonner';
import {
  computeComplianceScore,
  getScoreColorClasses,
  type ComplianceResult,
} from '@/lib/compliance';
import {
  parseFieldConfidences,
  computeConfidenceSummary,
  type FieldConfidence,
} from '@/lib/confidence';

interface LineItem {
  description: string | null;
  quantity: number | null;
  unit_price: number | null;
  total: number | null;
}

interface InvoiceData {
  id: number;
  user_id: string;
  client_id: number | null;
  confidence_score: number | null;
  compliance_score: number | null;
  invoice_number: string | null;
  vendor_name: string | null;
  vendor_address: string | null;
  vendor_cr_number: string | null;
  vendor_contact: string | null;
  buyer_name: string | null;
  buyer_address: string | null;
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
  line_items: string | null;
  status: string;
  file_key: string | null;
  original_filename: string | null;
  has_bilingual: boolean | null;
  field_confidences: string | null;
}

/**
 * Percentage thresholds used to color the confidence dot shown on the right
 * edge of each field label. Mirrors the band definitions the user provided:
 *   High   >= 90  => green
 *   Medium 70-89  => amber
 *   Low    < 70   => red
 */
function confidenceToPercent(level: FieldConfidence | undefined): number | null {
  if (!level) return null;
  if (level === 'High') return 95;
  if (level === 'Medium') return 80;
  if (level === 'Low') return 50;
  return null;
}

function confidenceDotColor(percent: number | null): string | null {
  if (percent == null) return null;
  if (percent >= 90) return 'bg-green-500';
  if (percent >= 70) return 'bg-amber-500';
  return 'bg-red-500';
}

/**
 * MOCI field → requirement mapping. When a MOCI check fails, the matching
 * field label shows an amber ⚠️ with a tooltip containing the requirement.
 * Keys use the same string IDs we use for `fieldConfidences`, plus special
 * label keys for group-level headers (e.g. `line_items_header`).
 */
const MOCI_FIELD_REQUIREMENTS: Record<string, string[]> = {
  vendor_cr_number: ['Seller MOCI registration number present'],
  buyer_name: ['Buyer full name present'],
  buyer_address: ['Buyer address present'],
  invoice_date: ['Invoice date present'],
  due_date: ['Delivery date present'],
  invoice_number: ['Unique invoice number present'],
  line_items_header: [
    'Itemized product descriptions present',
    'Quantity present',
  ],
  total_amount: ['Price per item and total in KWD present'],
};

/**
 * Given a MOCI result and a field key, return the list of failing
 * requirement strings mapped to that field — if any. Empty array means
 * all mapped requirements pass (or the field has no MOCI mapping).
 */
function mociFailuresForField(
  result: ComplianceResult | null,
  fieldKey: string
): string[] {
  if (!result) return [];
  const mapped = MOCI_FIELD_REQUIREMENTS[fieldKey];
  if (!mapped || mapped.length === 0) return [];
  return result.checks
    .filter((c) => mapped.includes(c.name) && !c.passed)
    .map((c) => c.name);
}

/**
 * FieldLabel renders the field label with the new visual indicators:
 *  - An amber ⚠️ to the right when the corresponding MOCI check fails
 *    (tooltip shows the failing requirement description).
 *  - A colored confidence dot on the far right (green/amber/red) based on
 *    the extraction confidence percent band.
 *  - When BOTH MOCI compliant AND High confidence, render a single green
 *    ✓ instead of the dot.
 *  - If both MOCI failure and non-high confidence apply, render the
 *    warning triangle first, then the confidence dot, per the spec.
 *
 * Indicators render in both read-only and edit mode.
 */
function FieldLabel({
  children,
  confidence,
  mociFailures,
}: {
  children: ReactNode;
  confidence?: FieldConfidence;
  mociFailures?: string[];
}) {
  const percent = confidenceToPercent(confidence);
  const dotColor = confidenceDotColor(percent);
  const hasMociFailure = (mociFailures?.length ?? 0) > 0;
  const isHighConfidence = confidence === 'High';
  const hasMociMapping = mociFailures !== undefined;

  // Combined green-check case: MOCI mapping exists, all passing, and high
  // confidence. This replaces both the warning and the dot with a single
  // ✓ indicator to clearly signal "everything is good for this field".
  const showCombinedGreenCheck =
    hasMociMapping && !hasMociFailure && isHighConfidence;

  return (
    <div className="flex items-center gap-2">
      <Label className="font-body font-semibold text-navy">{children}</Label>
      {showCombinedGreenCheck ? (
        <span
          className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-green-500 text-white"
          title="MOCI compliant and high confidence"
          aria-label="MOCI compliant and high confidence"
        >
          <Check className="w-3 h-3" strokeWidth={3} />
        </span>
      ) : (
        <>
          {hasMociFailure && (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    className="inline-flex items-center text-amber-500 cursor-help"
                    aria-label={`MOCI warning: ${mociFailures!.join(', ')}`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs">
                  <div className="text-xs font-body">
                    <p className="font-semibold mb-1">MOCI requirement not met:</p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {mociFailures!.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {dotColor && (
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full ${dotColor}`}
              title={`${confidence} confidence`}
              aria-label={`${confidence} confidence`}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function InvoiceDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as
    | {
        from?: string;
        backTo?: {
          path: string;
          reopenFirmLog?: {
            memberId: string;
            memberName: string;
            group: { id: number; name: string } | null;
          };
        };
      }
    | null;
  const backTo = navState?.backTo?.path || navState?.from || '/dashboard';
  const backState = navState?.backTo?.reopenFirmLog
    ? { reopenFirmLog: navState.backTo.reopenFirmLog }
    : undefined;
  const handleBack = () => {
    if (backState) {
      navigate(backTo, { state: backState });
    } else {
      navigate(backTo);
    }
  };
  const { user, loading: authLoading, login } = useAuth();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reExtracting, setReExtracting] = useState(false);
  // Edit mode toggle — when false, all inputs are rendered as plain text
  // values with no borders; when true, inputs become editable and the
  // action buttons switch from Edit/View-Original to Save/Cancel.
  const [isEditing, setIsEditing] = useState(false);
  // Snapshot of form + line items when the user enters edit mode, used to
  // restore values on Cancel.
  const [editSnapshot, setEditSnapshot] = useState<{
    form: FormState;
    lineItems: LineItem[];
  } | null>(null);

  const [complianceResult, setComplianceResult] =
    useState<ComplianceResult | null>(null);

  type FormState = {
    vendor_name: string;
    vendor_address: string;
    vendor_cr_number: string;
    vendor_contact: string;
    buyer_name: string;
    buyer_address: string;
    invoice_number: string;
    invoice_date: string;
    due_date: string;
    payment_terms: string;
    subtotal_kwd: string;
    total_amount: string;
    currency: string;
    debit_credit: string;
    category: string;
    payment_method: string;
    purchase_order_number: string;
    payment_status: string;
    notes: string;
  };

  const [form, setForm] = useState<FormState>({
    vendor_name: '',
    vendor_address: '',
    vendor_cr_number: '',
    vendor_contact: '',
    buyer_name: '',
    buyer_address: '',
    invoice_number: '',
    invoice_date: '',
    due_date: '',
    payment_terms: '',
    subtotal_kwd: '',
    total_amount: '',
    currency: 'KWD',
    debit_credit: 'Debit',
    category: '',
    payment_method: '',
    purchase_order_number: '',
    payment_status: 'Pending',
    notes: '',
  });

  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [fieldConfidences, setFieldConfidences] = useState<
    Record<string, FieldConfidence>
  >({});

  useEffect(() => {
    if (!user || !id) return;

    const fetchInvoice = async () => {
      try {
        setLoading(true);
        const response = await client.entities.invoices.get({ id });
        const data = response.data as InvoiceData;
        setInvoice(data);
        setForm({
          vendor_name: data.vendor_name || '',
          vendor_address: data.vendor_address || '',
          vendor_cr_number: data.vendor_cr_number || '',
          vendor_contact: data.vendor_contact || '',
          buyer_name: data.buyer_name || '',
          buyer_address: data.buyer_address || '',
          invoice_number: data.invoice_number || '',
          invoice_date: data.invoice_date || '',
          due_date: data.due_date || '',
          payment_terms: data.payment_terms || '',
          subtotal_kwd:
            data.subtotal_kwd != null ? String(data.subtotal_kwd) : '',
          total_amount:
            data.total_amount != null ? String(data.total_amount) : '',
          currency: data.currency || 'KWD',
          debit_credit: data.debit_credit || 'Debit',
          category: data.category || '',
          payment_method: data.payment_method || '',
          purchase_order_number: data.purchase_order_number || '',
          payment_status: data.payment_status || 'Pending',
          notes: data.notes || '',
        });

        if (data.line_items) {
          try {
            const parsed = JSON.parse(data.line_items);
            if (Array.isArray(parsed)) {
              setLineItems(parsed);
            }
          } catch {
            setLineItems([]);
          }
        }

        setFieldConfidences(parseFieldConfidences(data.field_confidences));

        if (data.compliance_score != null) {
          const seeded = computeComplianceScore({
            vendor_cr_number: data.vendor_cr_number,
            vendor_name: data.vendor_name,
            vendor_address: data.vendor_address,
            buyer_name: data.buyer_name,
            buyer_address: data.buyer_address,
            invoice_date: data.invoice_date,
            invoice_number: data.invoice_number,
            total_amount: data.total_amount,
            currency: data.currency,
            line_items: data.line_items,
            has_bilingual: data.has_bilingual,
            due_date: data.due_date,
          });
          setComplianceResult(seeded);
        }
      } catch (err) {
        console.error('Failed to fetch invoice:', err);
        toast.error('Failed to load invoice');
      } finally {
        setLoading(false);
      }
    };

    fetchInvoice();
  }, [user, id]);

  useEffect(() => {
    if (!invoice) return;
    const result = computeComplianceScore({
      vendor_cr_number: form.vendor_cr_number,
      vendor_name: form.vendor_name,
      vendor_address: form.vendor_address,
      buyer_name: form.buyer_name,
      buyer_address: form.buyer_address,
      invoice_date: form.invoice_date,
      invoice_number: form.invoice_number,
      total_amount: form.total_amount ? parseFloat(form.total_amount) : null,
      currency: form.currency,
      line_items:
        lineItems.length > 0 ? JSON.stringify(lineItems) : invoice.line_items,
      has_bilingual: invoice.has_bilingual,
      due_date: form.due_date,
    });
    setComplianceResult(result);
  }, [form, lineItems, invoice]);

  const confidenceSummary = useMemo(
    () => computeConfidenceSummary(fieldConfidences),
    [fieldConfidences]
  );

  const overallConfidencePercent =
    invoice?.confidence_score ?? confidenceSummary.overallPercent ?? 0;

  const handleEdit = () => {
    setEditSnapshot({ form: { ...form }, lineItems: lineItems.map((x) => ({ ...x })) });
    setIsEditing(true);
  };

  const handleCancel = () => {
    if (editSnapshot) {
      setForm(editSnapshot.form);
      setLineItems(editSnapshot.lineItems);
    }
    setEditSnapshot(null);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!id) return;
    setSaving(true);
    try {
      await client.entities.invoices.update({
        id,
        data: {
          vendor_name: form.vendor_name || null,
          vendor_address: form.vendor_address || null,
          vendor_cr_number: form.vendor_cr_number || null,
          vendor_contact: form.vendor_contact || null,
          buyer_name: form.buyer_name || null,
          buyer_address: form.buyer_address || null,
          invoice_number: form.invoice_number || null,
          invoice_date: form.invoice_date || null,
          due_date: form.due_date || null,
          payment_terms: form.payment_terms || null,
          subtotal_kwd: form.subtotal_kwd
            ? parseFloat(form.subtotal_kwd)
            : null,
          total_amount: form.total_amount
            ? parseFloat(form.total_amount)
            : null,
          currency: form.currency || 'KWD',
          debit_credit: form.debit_credit || 'Debit',
          category: form.category || null,
          payment_method: form.payment_method || null,
          purchase_order_number: form.purchase_order_number || null,
          payment_status: form.payment_status || 'Pending',
          notes: form.notes || null,
          status: 'completed',
          line_items:
            lineItems.length > 0 ? JSON.stringify(lineItems) : null,
        },
      });
      setInvoice((prev) =>
        prev
          ? {
              ...prev,
              line_items:
                lineItems.length > 0 ? JSON.stringify(lineItems) : null,
            }
          : prev
      );
      // Green toast pinned bottom-right, auto-dismiss in 3s per spec.
      toast.success('Changes saved', {
        duration: 3000,
        position: 'bottom-right',
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
      setIsEditing(false);
      setEditSnapshot(null);
    } catch (err) {
      console.error('Save failed:', err);
      toast.error('Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleReExtract = async () => {
    if (!invoice?.file_key) {
      toast.error('No file attached to this invoice');
      return;
    }

    setReExtracting(true);
    try {
      const downloadResp = await client.storage.getDownloadUrl({
        bucket_name: 'invoices',
        object_key: invoice.file_key,
      });

      const fileResp = await fetch(downloadResp.data.download_url);
      const blob = await fileResp.blob();
      const base64 = await blobToBase64(blob);

      const extractResp = await client.apiCall.invoke({
        url: '/api/v1/invoices/extract',
        method: 'POST',
        data: {
          file_base64: base64,
          original_filename: invoice.original_filename || 'invoice',
        },
        options: { timeout: 120000 },
      });

      const extracted = extractResp.data;
      setForm({
        vendor_name: extracted.vendor_name || '',
        vendor_address: extracted.vendor_address || '',
        vendor_cr_number: extracted.vendor_cr_number || '',
        vendor_contact: extracted.vendor_contact || '',
        buyer_name: extracted.buyer_name || '',
        buyer_address: extracted.buyer_address || '',
        invoice_number: extracted.invoice_number || '',
        invoice_date: extracted.invoice_date || '',
        due_date: extracted.due_date || '',
        payment_terms: extracted.payment_terms || '',
        subtotal_kwd:
          extracted.subtotal_kwd != null
            ? String(extracted.subtotal_kwd)
            : '',
        total_amount:
          extracted.total_amount != null
            ? String(extracted.total_amount)
            : '',
        currency: extracted.currency || 'KWD',
        debit_credit: extracted.debit_credit || 'Debit',
        category: extracted.category || '',
        payment_method: extracted.payment_method || '',
        purchase_order_number: extracted.purchase_order_number || '',
        payment_status: extracted.payment_status || 'Pending',
        notes: extracted.notes || '',
      });

      if (extracted.line_items && Array.isArray(extracted.line_items)) {
        setLineItems(extracted.line_items);
      }

      if (extracted.has_bilingual != null) {
        setInvoice((prev) =>
          prev ? { ...prev, has_bilingual: extracted.has_bilingual } : prev
        );
      }

      const newConfidences = parseFieldConfidences(
        extracted.field_confidences || null
      );
      setFieldConfidences(newConfidences);

      if (id) {
        try {
          await client.entities.invoices.update({
            id,
            data: {
              field_confidences:
                Object.keys(newConfidences).length > 0
                  ? JSON.stringify(newConfidences)
                  : null,
            },
          });
          setInvoice((prev) =>
            prev
              ? {
                  ...prev,
                  field_confidences:
                    Object.keys(newConfidences).length > 0
                      ? JSON.stringify(newConfidences)
                      : null,
                }
              : prev
          );
        } catch (persistErr) {
          console.error('Failed to persist field_confidences:', persistErr);
        }
      }

      toast.success('Re-extraction complete. Review and save.');
    } catch (err) {
      console.error('Re-extraction failed:', err);
      toast.error('AI extraction failed. Please try again.');
    } finally {
      setReExtracting(false);
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  /**
   * Open the original invoice file in a new browser tab. Uses a signed
   * download URL from storage and opens it with `target="_blank"` and
   * `rel="noopener noreferrer"` per the spec.
   */
  const handleViewOriginal = async () => {
    if (!invoice?.file_key) {
      toast.error('No original file attached to this invoice');
      return;
    }
    try {
      const resp = await client.storage.getDownloadUrl({
        bucket_name: 'invoices',
        object_key: invoice.file_key,
      });
      const url = resp.data.download_url;
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
    } catch (err) {
      console.error('Failed to open original file:', err);
      toast.error('Could not open original file');
    }
  };

  const handleExport = async (format: ExportFormat) => {
    if (!invoice) return;
    try {
      const exportRow: ExportInvoice = {
        id: invoice.id,
        vendor_name: form.vendor_name || null,
        invoice_number: form.invoice_number || null,
        invoice_date: form.invoice_date || null,
        category: form.category || null,
        total_amount: form.total_amount
          ? parseFloat(form.total_amount)
          : null,
        debit_credit: form.debit_credit || null,
        compliance_score:
          invoice.compliance_score ?? complianceResult?.score ?? null,
        confidence_score: invoice.confidence_score ?? null,
        status: invoice.status,
        line_items:
          lineItems.length > 0 ? JSON.stringify(lineItems) : null,
      };
      await exportSingleInvoice(exportRow, format);
      const label = format === 'csv' ? 'CSV' : format === 'xlsx' ? 'Excel' : 'PDF';
      toast.success(`Invoice exported as ${label}`, {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Export failed. Please try again.');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-light-grey">
        <Header />
        <div className="flex flex-col items-center justify-center min-h-[80vh] gap-6">
          <div className="bg-white p-10 premium-shadow-md text-center max-w-md">
            <FileText className="w-12 h-12 mx-auto mb-4 text-gold" />
            <h2 className="text-2xl font-heading font-bold text-navy mb-2">
              Sign In Required
            </h2>
            <p className="font-body text-gray-500 mb-6">
              Please sign in to view invoice details.
            </p>
            <Button
              onClick={login}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90 w-full"
            >
              Sign In
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="min-h-screen bg-light-grey">
        <Header />
        <div className="max-w-7xl mx-auto px-4 py-12 text-center">
          <p className="font-body text-gray-400">Invoice not found.</p>
          <Button
            variant="outline"
            onClick={handleBack}
            className="mt-4 border-navy/20 text-navy font-body"
          >
            Back
          </Button>
        </div>
      </div>
    );
  }

  const categories = [
    'Office Supplies',
    'Professional Services',
    'Utilities',
    'Equipment',
    'Travel',
    'Food & Beverage',
    'IT',
    'Marketing',
    'Maintenance',
    'Consulting',
    'Other',
  ];

  const paymentStatuses = ['Pending', 'Paid', 'Overdue', 'Partial'];
  const paymentMethods = [
    'Bank Transfer',
    'Cash',
    'Credit Card',
    'Cheque',
    'Other',
  ];
  const debitCreditOptions = ['Debit', 'Credit'];

  const scoreColors = complianceResult
    ? getScoreColorClasses(complianceResult.color)
    : null;

  // --- Helpers for read-only vs editable rendering ----------------------
  // In read-only mode, values render as plain text (no borders). In edit
  // mode, they render as inputs with visible borders and a gold focus
  // ring. Confidence/MOCI indicators remain visible in both modes.

  const inputClass =
    'border-navy/25 bg-white font-body focus:border-gold focus:ring-2 focus:ring-gold/30';
  const monoInputClass =
    'border-navy/25 bg-white font-mono focus:border-gold focus:ring-2 focus:ring-gold/30';

  // Read-only value display: compact, no top/bottom padding, sits tight
  // under the label (4px gap is controlled on the field wrapper).
  const readOnlyText = (v: string, opts?: { mono?: boolean; placeholder?: string }) => (
    <div
      className={`min-h-[22px] flex items-center text-navy ${
        opts?.mono ? 'font-mono' : 'font-body'
      }`}
    >
      {v && v.trim() !== '' ? (
        v
      ) : (
        <span className="text-gray-400">{opts?.placeholder || '—'}</span>
      )}
    </div>
  );

  const confidenceDisplay = (() => {
    const p = overallConfidencePercent;
    if (p >= 90) return { color: 'text-green-600', label: 'High' };
    if (p >= 70) return { color: 'text-amber-600', label: 'Medium' };
    return { color: 'text-red-600', label: 'Low' };
  })();

  // Pre-compute MOCI failure arrays for each mapped field so we can pass
  // them to FieldLabel consistently.
  const mociFail = (key: string) => mociFailuresForField(complianceResult, key);

  // Simple stat card
  const StatCard = ({
    label,
    value,
    sub,
    valueClass,
  }: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    valueClass?: string;
  }) => (
    <div className="bg-white premium-shadow-md p-5 flex flex-col">
      <p className="text-xs font-body uppercase tracking-wide text-gray-500 mb-2">
        {label}
      </p>
      <div className={`text-2xl font-heading font-bold ${valueClass || 'text-navy'}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs font-body text-gray-500">{sub}</div>}
    </div>
  );

  const statusDisplay = (() => {
    const s = (invoice.status || 'pending').toLowerCase();
    if (s === 'completed')
      return { label: 'Completed', color: 'text-green-600' };
    if (s === 'processing')
      return { label: 'Processing', color: 'text-blue-600' };
    return { label: 'Pending', color: 'text-gray-500' };
  })();

  return (
    <div className="min-h-screen bg-light-grey">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Top row: Back link (left) + Edit/View Original or Save/Cancel (right) */}
        <div
          className="sticky top-0 z-40 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 mb-6 bg-white border-b border-[#E5E7EB] flex items-center justify-between"
          style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
        >
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 font-body font-semibold text-navy hover:text-gold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Invoices
          </button>

          <div className="flex items-center gap-2">
            {isEditing ? (
              <>
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="bg-gold text-navy font-body font-bold hover:bg-gold/90"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  Save
                </Button>
                <Button
                  variant="outline"
                  onClick={handleCancel}
                  disabled={saving}
                  className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy text-navy font-body font-semibold hover:bg-navy/5"
                >
                  Cancel
                </Button>
                {invoice.file_key && (
                  <Button
                    variant="outline"
                    onClick={handleViewOriginal}
                    className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy text-navy font-body font-semibold hover:bg-navy/5"
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    View Original
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={handleEdit}
                  className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy text-navy font-body font-semibold hover:bg-navy/5"
                >
                  <Pencil className="w-4 h-4 mr-2" />
                  Edit
                </Button>
                {invoice.file_key && (
                  <Button
                    variant="outline"
                    onClick={handleViewOriginal}
                    className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy text-navy font-body font-semibold hover:bg-navy/5"
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    View Original
                  </Button>
                )}
                {/* Secondary actions kept accessible but out of the primary row */}
                <Button
                  variant="outline"
                  onClick={handleReExtract}
                  disabled={reExtracting || !invoice.file_key}
                  className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy/40 text-navy font-body font-semibold hover:bg-navy/5"
                  title="Re-extract with AI"
                >
                  {reExtracting ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Brain className="w-4 h-4 mr-2" />
                  )}
                  Re-Extract
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy/40 text-navy font-body font-semibold hover:bg-navy/5"
                      title="Export this invoice"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Export
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => handleExport('csv')}>
                      <Download className="w-4 h-4 mr-2" />
                      CSV (UTF-8)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport('xlsx')}>
                      <Download className="w-4 h-4 mr-2" />
                      Excel (.xlsx)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleExport('pdf')}>
                      <Download className="w-4 h-4 mr-2" />
                      PDF
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>

        {/* Title row */}
        <div className="mb-6">
          <h1 className="text-2xl font-heading font-bold text-navy">
            Invoice Details
          </h1>
          <p className="text-sm font-body text-gray-500 mt-1">
            {invoice.original_filename || `Invoice #${invoice.id}`}
          </p>
        </div>

        {/* === Top stat cards (4 columns on desktop) === */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard
            label="Confidence Score"
            value={`${overallConfidencePercent}%`}
            valueClass={confidenceDisplay.color}
            sub={confidenceDisplay.label}
          />
          <StatCard
            label="MOCI Score"
            value={complianceResult ? `${complianceResult.score}/10` : '—'}
            valueClass={
              complianceResult?.color === 'green'
                ? 'text-green-600'
                : complianceResult?.color === 'amber'
                  ? 'text-amber-600'
                  : 'text-red-700'
            }
            sub={
              complianceResult?.color === 'green'
                ? 'Compliant'
                : complianceResult?.color === 'amber'
                  ? 'Partially Compliant'
                  : complianceResult
                    ? 'Non-Compliant'
                    : undefined
            }
          />
          <StatCard
            label="Status"
            value={statusDisplay.label}
            valueClass={statusDisplay.color}
          />
          <StatCard
            label="Invoice Date"
            value={form.invoice_date || '—'}
            valueClass="text-navy"
          />
        </div>

        {/* === Two columns: Left = Extracted Fields, Right = Checks stacked === */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* Left column — Extracted Fields.
              Compact/info-dense spacing per spec:
                - 16px vertical gap between field sections (mb-4)
                - 8px vertical padding inside each field group (py-2)
                - 4px gap between label and value (gap-1)
                - Section headers: 12px above (mt-3), 8px below (mb-2)
            */}
          <div className="lg:col-span-2 bg-white premium-shadow-md p-5 sm:p-6">
            <h2 className="text-lg font-heading font-bold text-navy mb-4">
              Extracted Fields
            </h2>

            {/* Vendor */}
            <div className="mb-4">
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Vendor
              </h3>
              <div className="grid sm:grid-cols-2 gap-x-5 gap-y-2">
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.vendor_name}>
                    Vendor Name
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.vendor_name}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, vendor_name: e.target.value }))
                      }
                      placeholder="e.g. ABC Corporation"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.vendor_name)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.vendor_address}>
                    Vendor Address
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.vendor_address}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          vendor_address: e.target.value,
                        }))
                      }
                      placeholder="Full vendor address"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.vendor_address)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.vendor_cr_number}
                    mociFailures={mociFail('vendor_cr_number')}
                  >
                    CR Number
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.vendor_cr_number}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          vendor_cr_number: e.target.value,
                        }))
                      }
                      placeholder="e.g. 12345/2020"
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.vendor_cr_number, { mono: true })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.vendor_contact}>
                    Vendor Contact
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.vendor_contact}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          vendor_contact: e.target.value,
                        }))
                      }
                      placeholder="Phone / Email"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.vendor_contact)
                  )}
                </div>
              </div>
            </div>

            {/* Buyer */}
            <div className="mb-4">
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Buyer
              </h3>
              <div className="grid sm:grid-cols-2 gap-x-5 gap-y-2">
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.buyer_name}
                    mociFailures={mociFail('buyer_name')}
                  >
                    Buyer Name
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.buyer_name}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, buyer_name: e.target.value }))
                      }
                      placeholder="e.g. Your Company"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.buyer_name)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.buyer_address}
                    mociFailures={mociFail('buyer_address')}
                  >
                    Buyer Address
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.buyer_address}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          buyer_address: e.target.value,
                        }))
                      }
                      placeholder="Full buyer address"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.buyer_address)
                  )}
                </div>
              </div>
            </div>

            {/* Invoice info */}
            <div className="mb-4">
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Invoice
              </h3>
              <div className="grid sm:grid-cols-2 gap-x-5 gap-y-2">
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.invoice_number}
                    mociFailures={mociFail('invoice_number')}
                  >
                    Invoice Number
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.invoice_number}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          invoice_number: e.target.value,
                        }))
                      }
                      placeholder="e.g. INV-2026-001"
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.invoice_number, { mono: true })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.purchase_order_number}>
                    PO Number
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.purchase_order_number}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          purchase_order_number: e.target.value,
                        }))
                      }
                      placeholder="e.g. PO-2026-100"
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.purchase_order_number, { mono: true })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.invoice_date}
                    mociFailures={mociFail('invoice_date')}
                  >
                    Invoice Date
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      type="date"
                      value={form.invoice_date}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          invoice_date: e.target.value,
                        }))
                      }
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.invoice_date, { mono: true })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.due_date}
                    mociFailures={mociFail('due_date')}
                  >
                    Due Date
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      type="date"
                      value={form.due_date}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, due_date: e.target.value }))
                      }
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.due_date, { mono: true })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.payment_terms}>
                    Payment Terms
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.payment_terms}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          payment_terms: e.target.value,
                        }))
                      }
                      placeholder="e.g. Net 30"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.payment_terms)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.currency}>
                    Currency
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      value={form.currency}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, currency: e.target.value }))
                      }
                      placeholder="KWD"
                      className={inputClass}
                    />
                  ) : (
                    readOnlyText(form.currency)
                  )}
                </div>
              </div>
            </div>

            {/* Financials */}
            <div className="mb-4">
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Financial
              </h3>
              <div className="grid sm:grid-cols-2 gap-x-5 gap-y-2">
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.subtotal_kwd}>
                    Subtotal (KWD)
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      type="number"
                      step="0.001"
                      value={form.subtotal_kwd}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          subtotal_kwd: e.target.value,
                        }))
                      }
                      placeholder="0.000"
                      className={monoInputClass}
                    />
                  ) : (
                    readOnlyText(form.subtotal_kwd, { mono: true, placeholder: '0.000' })
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel
                    confidence={fieldConfidences.total_amount}
                    mociFailures={mociFail('total_amount')}
                  >
                    Total Amount (KWD)
                  </FieldLabel>
                  {isEditing ? (
                    <Input
                      type="number"
                      step="0.001"
                      value={form.total_amount}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          total_amount: e.target.value,
                        }))
                      }
                      placeholder="0.000"
                      className={monoInputClass + ' font-bold'}
                    />
                  ) : (
                    <div className="min-h-[38px] flex items-center font-mono font-bold text-navy py-1.5">
                      {form.total_amount || <span className="text-gray-400 font-normal">0.000</span>}
                    </div>
                  )}
                </div>
              </div>

              {/* Debit/Credit toggle + Payment Method + Payment Status dropdowns */}
              <div className="grid sm:grid-cols-3 gap-x-5 gap-y-2 mt-4">
                <div className="py-2 flex flex-col gap-1">
                  <Label className="font-body font-semibold text-navy">
                    Debit / Credit
                  </Label>
                  {isEditing ? (
                    <div className="inline-flex bg-light-grey p-1 rounded-md">
                      {debitCreditOptions.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, debit_credit: opt }))
                          }
                          className={`px-4 py-1.5 text-sm font-body rounded transition-colors ${
                            form.debit_credit === opt
                              ? 'bg-gold text-navy font-semibold shadow-sm'
                              : 'text-navy/60 hover:text-navy'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    readOnlyText(form.debit_credit)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.payment_method}>
                    Payment Method
                  </FieldLabel>
                  {isEditing ? (
                    <Select
                      value={form.payment_method || undefined}
                      onValueChange={(v) =>
                        setForm((prev) => ({ ...prev, payment_method: v }))
                      }
                    >
                      <SelectTrigger className="border-navy/25 bg-white font-body focus:border-gold focus:ring-2 focus:ring-gold/30">
                        <SelectValue placeholder="Select payment method" />
                      </SelectTrigger>
                      <SelectContent>
                        {paymentMethods.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    readOnlyText(form.payment_method)
                  )}
                </div>
                <div className="py-2 flex flex-col gap-1">
                  <FieldLabel confidence={fieldConfidences.payment_status}>
                    Payment Status
                  </FieldLabel>
                  {isEditing ? (
                    <Select
                      value={form.payment_status || undefined}
                      onValueChange={(v) =>
                        setForm((prev) => ({ ...prev, payment_status: v }))
                      }
                    >
                      <SelectTrigger className="border-navy/25 bg-white font-body focus:border-gold focus:ring-2 focus:ring-gold/30">
                        <SelectValue placeholder="Select payment status" />
                      </SelectTrigger>
                      <SelectContent>
                        {paymentStatuses.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    readOnlyText(form.payment_status)
                  )}
                </div>
              </div>
            </div>

            {/* Category dropdown */}
            <div className="mb-4">
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Category
              </h3>
              <div className="py-2 flex flex-col gap-1 max-w-md">
                <FieldLabel confidence={fieldConfidences.category}>
                  Category
                </FieldLabel>
                {isEditing ? (
                  <Select
                    value={form.category || undefined}
                    onValueChange={(v) =>
                      setForm((prev) => ({ ...prev, category: v }))
                    }
                  >
                    <SelectTrigger className="border-navy/25 bg-white font-body focus:border-gold focus:ring-2 focus:ring-gold/30">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  readOnlyText(form.category)
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <h3 className="text-sm font-heading font-bold text-navy/70 uppercase tracking-wide mt-3 mb-2">
                Notes
              </h3>
              {isEditing ? (
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Additional notes or comments..."
                  rows={3}
                  className="w-full border border-navy/25 rounded-md px-3 py-2 font-body text-sm focus:border-gold focus:ring-2 focus:ring-gold/30 focus:outline-none resize-none bg-white"
                />
              ) : (
                <div className="min-h-[38px] font-body text-navy whitespace-pre-wrap py-1.5">
                  {form.notes || <span className="text-gray-400">—</span>}
                </div>
              )}
            </div>
          </div>

          {/* Right column — Confidence Check + MOCI Compliance stacked */}
          <div className="space-y-6">
            {/* Confidence Check card */}
            {(() => {
              const p = overallConfidencePercent;
              const lvl = p >= 90 ? 'High' : p >= 70 ? 'Medium' : 'Low';
              const tone =
                lvl === 'High'
                  ? {
                      bg: 'bg-green-50',
                      border: 'border-green-200',
                      text: 'text-green-700',
                      badge: 'bg-green-100 text-green-800',
                    }
                  : lvl === 'Medium'
                    ? {
                        bg: 'bg-amber-50',
                        border: 'border-amber-200',
                        text: 'text-amber-700',
                        badge: 'bg-amber-100 text-amber-800',
                      }
                    : {
                        bg: 'bg-red-50',
                        border: 'border-red-200',
                        text: 'text-red-800',
                        badge: 'bg-red-100 text-red-800',
                      };

              const rowFields: { key: string; label: string }[] = [
                { key: 'vendor_name', label: 'Vendor Name' },
                { key: 'invoice_number', label: 'Invoice Number' },
                { key: 'invoice_date', label: 'Invoice Date' },
                { key: 'total_amount', label: 'Total Amount' },
                { key: 'line_items', label: 'Line Items' },
              ];
              const fieldLevel = (k: string): FieldConfidence => {
                if (k === 'line_items') {
                  if (lineItems.length === 0) return 'Low';
                  if (p >= 80) return 'High';
                  if (p >= 50) return 'Medium';
                  return 'Low';
                }
                if (fieldConfidences[k]) return fieldConfidences[k];
                if (k === 'total_amount') {
                  const v = form.total_amount;
                  return v && !Number.isNaN(parseFloat(v)) ? 'High' : 'Low';
                }
                const v = (form as unknown as Record<string, string>)[k];
                return typeof v === 'string' && v.trim() !== '' ? 'High' : 'Low';
              };

              return (
                <div className={`${tone.bg} border ${tone.border} p-5`}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className={`text-base font-heading font-bold ${tone.text}`}>
                        Confidence Check
                      </h3>
                      <p className="text-xs font-body text-gray-500 mt-0.5">
                        Per-field AI extraction
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 text-sm font-body font-bold ${tone.badge}`}
                    >
                      {p}% {lvl}
                    </span>
                  </div>
                  <div className="py-2 flex flex-col gap-1">
                    {rowFields.map((f) => {
                      const lv = fieldLevel(f.key);
                      const iconColor =
                        lv === 'High'
                          ? 'bg-green-500'
                          : lv === 'Medium'
                            ? 'bg-amber-500'
                            : 'bg-red-600';
                      return (
                        <div
                          key={f.key}
                          className="flex items-center gap-2 py-1.5 px-2.5 bg-white/70 rounded"
                        >
                          <div
                            className={`w-4 h-4 flex items-center justify-center flex-shrink-0 rounded-full ${iconColor}`}
                          >
                            {lv === 'High' ? (
                              <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                            ) : (
                              <AlertTriangle className="w-2.5 h-2.5 text-white" />
                            )}
                          </div>
                          <span className="text-xs font-body text-navy flex-1">
                            {f.label}
                          </span>
                          <span className="text-xs font-body font-semibold text-navy/60">
                            {lv}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* MOCI Compliance card */}
            {complianceResult && scoreColors && (
              <div className={`${scoreColors.bg} border ${scoreColors.border} p-5`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3
                      className={`text-base font-heading font-bold ${
                        complianceResult.color === 'red' ? '' : scoreColors.text
                      }`}
                      style={
                        complianceResult.color === 'red'
                          ? { color: '#8B1A1A' }
                          : undefined
                      }
                    >
                      MOCI Compliance
                    </h3>
                    <p className="text-xs font-body text-gray-500 mt-0.5">
                      Kuwait MOCI requirements
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 text-sm font-body font-bold ${scoreColors.badgeBg}`}
                    style={
                      complianceResult.color === 'red'
                        ? { color: '#8B1A1A' }
                        : undefined
                    }
                  >
                    {complianceResult.score}/10
                  </span>
                </div>
                <div className="py-2 flex flex-col gap-1">
                  {complianceResult.checks.map((check) => (
                    <div
                      key={check.id}
                      className="flex items-center gap-2 py-1.5 px-2.5 bg-white/70 rounded"
                    >
                      {check.passed ? (
                        <div className="w-4 h-4 flex items-center justify-center bg-green-500 flex-shrink-0 rounded-full">
                          <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                        </div>
                      ) : (
                        <div
                          className="w-4 h-4 flex items-center justify-center flex-shrink-0 rounded-full"
                          style={{ backgroundColor: '#8B1A1A' }}
                        >
                          <X className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                        </div>
                      )}
                      <span
                        className="text-xs font-body flex-1"
                        style={{
                          color: check.passed ? undefined : '#8B1A1A',
                        }}
                      >
                        {check.name}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-body text-gray-400 mt-3">
                  MOCI registration number is not verified against official registry.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* === Line Items — full width below both columns === */}
        <div className="bg-white premium-shadow-md p-6 sm:p-8 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-heading font-bold text-navy">
                Line Items
              </h2>
              {(() => {
                const failures = mociFail('line_items_header');
                if (failures.length === 0) return null;
                return (
                  <TooltipProvider delayDuration={150}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center text-amber-500 cursor-help">
                          <AlertTriangle className="w-4 h-4" />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        <div className="text-xs font-body">
                          <p className="font-semibold mb-1">MOCI requirement not met:</p>
                          <ul className="list-disc list-inside space-y-0.5">
                            {failures.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                );
              })()}
            </div>
            {isEditing && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setLineItems((prev) => [
                    ...prev,
                    {
                      description: '',
                      quantity: 1,
                      unit_price: 0,
                      total: 0,
                    },
                  ])
                }
                className="!bg-transparent !hover:bg-transparent border-[1.5px] border-navy text-navy hover:bg-navy/10 font-body font-semibold"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Line Item
              </Button>
            )}
          </div>

          {lineItems.length === 0 ? (
            <div className="py-8 text-center bg-light-grey">
              <p className="font-body text-gray-500 text-sm">
                {isEditing
                  ? 'No line items yet. Click "Add Line Item" to create one.'
                  : 'No line items on this invoice.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-navy/5">
                    <TableHead className="font-body font-semibold text-navy">
                      Description
                    </TableHead>
                    <TableHead className="font-body font-semibold text-navy text-right w-24">
                      Qty
                    </TableHead>
                    <TableHead className="font-body font-semibold text-navy text-right w-36">
                      Unit Price (KWD)
                    </TableHead>
                    <TableHead className="font-body font-semibold text-navy text-right w-36">
                      Total (KWD)
                    </TableHead>
                    {isEditing && <TableHead className="w-12" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lineItems.map((item, idx) => {
                    const updateItem = (patch: Partial<LineItem>) => {
                      setLineItems((prev) =>
                        prev.map((it, i) => {
                          if (i !== idx) return it;
                          const merged: LineItem = { ...it, ...patch };
                          const q =
                            typeof merged.quantity === 'number' &&
                            !Number.isNaN(merged.quantity)
                              ? merged.quantity
                              : 0;
                          const u =
                            typeof merged.unit_price === 'number' &&
                            !Number.isNaN(merged.unit_price)
                              ? merged.unit_price
                              : 0;
                          merged.total = Number((q * u).toFixed(3));
                          return merged;
                        })
                      );
                    };
                    return (
                      <TableRow
                        key={idx}
                        className={idx % 2 === 1 ? 'bg-light-grey' : ''}
                      >
                        <TableCell className="font-body text-navy">
                          {isEditing ? (
                            <Input
                              value={item.description || ''}
                              onChange={(e) =>
                                updateItem({ description: e.target.value })
                              }
                              placeholder="Item description"
                              className={`${inputClass} h-9`}
                            />
                          ) : (
                            <span>{item.description || <span className="text-gray-400">—</span>}</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-navy/70 text-right">
                          {isEditing ? (
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={item.quantity ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                updateItem({
                                  quantity: v === '' ? null : parseFloat(v),
                                });
                              }}
                              placeholder="0"
                              className={`${monoInputClass} text-right h-9`}
                            />
                          ) : (
                            <span>{item.quantity ?? '—'}</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-navy/70 text-right">
                          {isEditing ? (
                            <Input
                              type="number"
                              min="0"
                              step="0.001"
                              value={item.unit_price ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                updateItem({
                                  unit_price: v === '' ? null : parseFloat(v),
                                });
                              }}
                              placeholder="0.000"
                              className={`${monoInputClass} text-right h-9`}
                            />
                          ) : (
                            <span>
                              {item.unit_price != null
                                ? item.unit_price.toLocaleString('en-US', {
                                    minimumFractionDigits: 3,
                                    maximumFractionDigits: 3,
                                  })
                                : '—'}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono font-semibold text-navy text-right">
                          {item.total != null
                            ? item.total.toLocaleString('en-US', {
                                minimumFractionDigits: 3,
                                maximumFractionDigits: 3,
                              })
                            : '—'}
                        </TableCell>
                        {isEditing && (
                          <TableCell className="text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setLineItems((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              title="Remove line item"
                              aria-label="Remove line item"
                              className="p-1.5 text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {(() => {
                const lineSum = lineItems.reduce(
                  (acc, it) =>
                    acc +
                    (typeof it.total === 'number' && !Number.isNaN(it.total)
                      ? it.total
                      : 0),
                  0
                );
                const formatted = lineSum.toLocaleString('en-US', {
                  minimumFractionDigits: 3,
                  maximumFractionDigits: 3,
                });
                const currentTotal = form.total_amount
                  ? parseFloat(form.total_amount)
                  : 0;
                const mismatch = Math.abs(currentTotal - lineSum) > 0.001;
                return (
                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 px-4 bg-navy/5">
                    <span className="font-body text-sm text-navy">
                      Line items subtotal:{' '}
                      <span className="font-mono font-bold ml-1">
                        KWD {formatted}
                      </span>
                    </span>
                    {isEditing && mismatch && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            total_amount: lineSum.toFixed(3),
                          }))
                        }
                        className="text-xs font-body font-semibold text-gold hover:text-gold/80 underline underline-offset-2"
                      >
                        Sync to Total Amount field
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}