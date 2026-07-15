import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import InvoiceTable, { type InvoiceRow } from '@/components/InvoiceTable';
import MoveToClientDialog from '@/components/MoveToClientDialog';
import InvoiceUploadOverlay from '@/components/InvoiceUploadOverlay';
import FinancialStatements, {
  type FinancialStatementsSubTab,
} from '@/components/FinancialStatements';
import { useI18n } from '@/contexts/I18nContext';
import {
  FileBarChart2,
  TrendingUp,
  Scale,
  Banknote,
  PieChart,
  StickyNote,
} from 'lucide-react';
import type { ExtractedInvoiceData } from '@/components/InvoiceUploadOverlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft,
  Upload,
  Search,
  Loader2,
  Plus,
  RefreshCw,
  FolderOpen,
  Trash2,
  CheckCircle2,
  XCircle,
  Pencil,
  Check as CheckIcon,
  X as XIcon,
  MoreVertical,
  Download,
} from 'lucide-react';
import {
  exportInvoicesAll,
  exportSingleInvoice,
  type ExportFormat,
  type ExportInvoice,
} from '@/lib/invoiceExport';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { client } from '@/lib/api';
import {
  getClientFile,
  deleteClientFile,
  updateClientFile,
  type ClientFileStats,
} from '@/lib/clientFilesApi';
import {
  buildInvoiceUpdateData,
  extractAndSaveInvoice,
} from '@/lib/invoiceUpload';
import { getXbrlEntityInfo } from '@/lib/xbrlEntityInfoApi';
import { getFinancialStatements } from '@/lib/financialStatementsApi';
import {
  computeReadiness,
  type ReadinessBreakdown,
} from '@/lib/clientReadiness';

interface BulkFileStatus {
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const clientId = id ? Number(id) : null;
  const { t } = useI18n();

  // Active tab on the client file detail view. The first tab is the
  // existing Invoices upload + list UI; the remaining six are the IFRS
  // Financial Statements module (which replaces the previous single
  // "XBRL Export" tab). The "generate" sub-tab still owns the actual
  // XBRL filing flow (Entity Info + Generate buttons + history).
  type ClientTab =
    | 'invoices'
    | 'income'
    | 'balance'
    | 'cashflows'
    | 'equity'
    | 'notes'
    | 'generate';
  // QaydReady rebrand: land on the Financial Statements module by
  // default. The 'invoices' tab remains reachable in code but is
  // hidden from the tab bar below.
  //
  // Deep-link support: the dashboard "Needs Attention" table links
  // straight into a specific tab via `?tab=<id>`, so we honour that
  // param on first render.
  const initialTab: ClientTab = (() => {
    try {
      const raw = new URLSearchParams(window.location.search).get('tab');
      const allowed: ClientTab[] = [
        'income',
        'balance',
        'cashflows',
        'equity',
        'notes',
        'generate',
      ];
      if (raw && (allowed as string[]).includes(raw)) {
        return raw as ClientTab;
      }
    } catch {
      // ignore
    }
    return 'income';
  })();
  const [activeTab, setActiveTab] = useState<ClientTab>(initialTab);

  const [clientInfo, setClientInfo] = useState<ClientFileStats | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkFileStatuses, setBulkFileStatuses] = useState<BulkFileStatus[]>(
    []
  );

  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveInvoice, setMoveInvoice] = useState<InvoiceRow | null>(null);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Live 18-field readiness for the header badge. Recomputed on every
  // refresh so the header, dashboard card, and Generate XBRL tab all
  // stay in agreement.
  const [readiness, setReadiness] = useState<ReadinessBreakdown | null>(null);
  const [readinessKey, setReadinessKey] = useState(0);

  // Inline rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    if (clientId == null || Number.isNaN(clientId)) return;
    try {
      setLoading(true);
      const [info, resp] = await Promise.all([
        getClientFile(clientId),
        client.entities.invoices.query({
          query: JSON.stringify({ client_id: clientId }),
          sort: '-id',
          limit: 500,
        }),
      ]);
      setClientInfo(info);
      const items = (resp.data?.items || []) as InvoiceRow[];
      setInvoices(items.filter((i) => i.client_id === clientId));
      // Bump readinessKey so the header 18-field indicator refreshes
      // in step with the client-file data.
      setReadinessKey((k) => k + 1);
    } catch (err) {
      console.error('Failed to load client detail', err);
      toast.error('Failed to load client file');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Load 18-field readiness whenever the client file changes or an
  // explicit refresh is requested (via `readinessKey`).
  useEffect(() => {
    if (clientId == null || Number.isNaN(clientId)) return;
    let cancelled = false;
    (async () => {
      try {
        const [entity, statements] = await Promise.all([
          getXbrlEntityInfo(clientId).catch(() => null),
          getFinancialStatements(clientId).catch(() => null),
        ]);
        if (cancelled) return;
        setReadiness(
          computeReadiness(entity, {
            income: statements?.income_statement,
            balance: statements?.balance_sheet,
            cashflows: statements?.cash_flows,
            notes: statements?.notes,
          })
        );
      } catch (err) {
        console.error('Failed to load readiness', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, readinessKey]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || clientId == null) return;

    const fileArray = Array.from(files);
    for (const file of fileArray) {
      const validTypes = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/jpg',
      ];
      if (!validTypes.includes(file.type)) {
        toast.error(
          `Invalid file type: ${file.name}. Use PDF, JPG, or PNG.`
        );
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`File too large: ${file.name}. Max 10MB.`);
        return;
      }
    }

    if (fileArray.length === 1) {
      setPendingFile(fileArray[0]);
      setShowOverlay(true);
      return;
    }

    await processBulkFiles(fileArray);
  };

  const processBulkFiles = async (fileArray: File[]) => {
    if (clientId == null) return;
    setBulkProcessing(true);
    const statuses: BulkFileStatus[] = fileArray.map((f) => ({
      name: f.name,
      status: 'pending' as const,
    }));
    setBulkFileStatuses([...statuses]);

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      statuses[i].status = 'processing';
      setBulkFileStatuses([...statuses]);

      const result = await extractAndSaveInvoice(file, clientId);
      if (result.success) {
        statuses[i].status = 'completed';
        successCount++;
      } else {
        statuses[i].status = 'failed';
        failCount++;
      }
      setBulkFileStatuses([...statuses]);
    }

    if (failCount === 0) {
      toast.success(
        `${successCount} invoice${successCount !== 1 ? 's' : ''} processed successfully`,
        {
          style: {
            background: '#065f46',
            color: '#ffffff',
            border: '1px solid #059669',
          },
        }
      );
    } else {
      toast.warning(
        `${successCount} processed, ${failCount} failed. Check failed invoices and retry.`
      );
    }

    await fetchAll();

    setTimeout(() => {
      setBulkProcessing(false);
      setBulkFileStatuses([]);
    }, 3000);
  };

  const handleOverlayConfirm = async (data: ExtractedInvoiceData) => {
    setShowOverlay(false);
    setUploading(true);

    try {
      if (pendingFile && clientId != null) {
        const objectKey = `${Date.now()}_${pendingFile.name}`;

        const uploadResp = await client.storage.getUploadUrl({
          bucket_name: 'invoices',
          object_key: objectKey,
        });

        await fetch(uploadResp.data.upload_url, {
          method: 'PUT',
          body: pendingFile,
          headers: { 'Content-Type': pendingFile.type },
        });

        const createResp = await client.entities.invoices.create({
          data: {
            status: 'processing',
            file_key: objectKey,
            original_filename: pendingFile.name,
            client_id: clientId,
          },
        });

        const invoiceId = createResp.data?.id;
        await client.entities.invoices.update({
          id: String(invoiceId),
          data: buildInvoiceUpdateData(
            data as ExtractedInvoiceData & {
              confidence_score?: number | null;
              compliance_score?: number | null;
            },
            clientId
          ),
        });

        toast.success('Invoice saved successfully', {
          style: {
            background: '#065f46',
            color: '#ffffff',
            border: '1px solid #059669',
          },
        });
      }

      setPendingFile(null);
      await fetchAll();
    } catch (err) {
      console.error('Upload failed:', err);
      toast.error('Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const handleOverlayClose = () => {
    setShowOverlay(false);
    setPendingFile(null);
  };

  const handleDelete = async (invId: number) => {
    try {
      await client.entities.invoices.delete({ id: String(invId) });
      toast.success('Invoice deleted');
      setInvoices((prev) => prev.filter((inv) => inv.id !== invId));
      fetchAll();
    } catch (err) {
      console.error('Delete failed:', err);
      toast.error('Failed to delete invoice');
    }
  };

  const handleMoveClick = (inv: InvoiceRow) => {
    setMoveInvoice(inv);
    setMoveDialogOpen(true);
  };

  /**
   * Navigate to an invoice detail page while preserving the current client
   * file as the return path. Used so that InvoiceDetail's Back button can
   * return to this specific client file instead of always going to the
   * dashboard. `InvoiceTable` applies this same pattern internally via its
   * `fromPath` prop; this helper exposes it for any direct callers on this
   * page (e.g. future inline invoice links in summary widgets).
   */
  const openInvoiceWithOrigin = (invoiceId: number) => {
    navigate(`/invoices/${invoiceId}`, {
      state: { from: `/clients/${clientId}` },
    });
  };
  // Silence unused-var lint if no inline caller yet — the helper is part of
  // the navigation contract and kept for upcoming summary-widget usage.
  void openInvoiceWithOrigin;

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFileUpload(e.dataTransfer.files);
  };

  const startRename = () => {
    if (!clientInfo) return;
    setRenameValue(clientInfo.name || '');
    setIsRenaming(true);
  };

  const cancelRename = () => {
    setIsRenaming(false);
    setRenameValue('');
  };

  const commitRename = async () => {
    if (!clientInfo || clientId == null) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error('Client name cannot be empty');
      return;
    }
    if (trimmed === clientInfo.name) {
      setIsRenaming(false);
      return;
    }
    try {
      setRenameSaving(true);
      const updated = await updateClientFile(clientId, { name: trimmed });
      setClientInfo(updated);
      setIsRenaming(false);
      toast.success('Client file renamed');
    } catch (err) {
      console.error('Rename failed', err);
      toast.error('Failed to rename client file');
    } finally {
      setRenameSaving(false);
    }
  };

  // Map an InvoiceRow from the table into the shape expected by the export
  // lib. Kept as a local helper because both the "export all" and
  // "export single invoice" paths need the same projection.
  const toExportInvoice = (inv: InvoiceRow): ExportInvoice => ({
    id: inv.id,
    vendor_name: inv.vendor_name ?? null,
    invoice_number: inv.invoice_number ?? null,
    invoice_date: inv.invoice_date ?? null,
    category: inv.category ?? null,
    total_amount: inv.total_amount ?? null,
    debit_credit: null,
    compliance_score: inv.compliance_score ?? null,
    confidence_score: inv.confidence_score ?? null,
    status: inv.status,
    line_items: inv.line_items ?? null,
  });

  const formatLabel = (f: ExportFormat): string =>
    f === 'csv' ? 'CSV' : f === 'xlsx' ? 'Excel' : 'PDF';

  const handleExportAll = async (format: ExportFormat) => {
    if (!clientInfo || invoices.length === 0) {
      toast.error('No invoices to export');
      return;
    }
    try {
      await exportInvoicesAll(
        clientInfo.name || 'client',
        invoices.map(toExportInvoice),
        format
      );
      toast.success(
        `Exported ${invoices.length} invoice${invoices.length === 1 ? '' : 's'} as ${formatLabel(format)}`,
        {
          style: {
            background: '#065f46',
            color: '#ffffff',
            border: '1px solid #059669',
          },
        }
      );
    } catch (err) {
      console.error('Export failed', err);
      toast.error('Export failed. Please try again.');
    }
  };

  const handleExportInvoice = async (
    inv: InvoiceRow,
    format: ExportFormat
  ) => {
    try {
      await exportSingleInvoice(toExportInvoice(inv), format);
      toast.success(`Invoice exported as ${formatLabel(format)}`, {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err) {
      console.error('Export failed', err);
      toast.error('Export failed. Please try again.');
    }
  };

  const handleDeleteClientFile = async () => {
    if (clientId == null) return;
    try {
      await deleteClientFile(clientId);
      toast.success('Client file deleted. Invoices moved to Unassigned.');
      navigate('/dashboard');
    } catch (err) {
      console.error('Delete client failed', err);
      toast.error('Failed to delete client file');
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      inv.vendor_name?.toLowerCase().includes(q) ||
      inv.invoice_number?.toLowerCase().includes(q) ||
      inv.category?.toLowerCase().includes(q) ||
      inv.original_filename?.toLowerCase().includes(q) ||
      inv.buyer_name?.toLowerCase().includes(q) ||
      inv.vendor_cr_number?.toLowerCase().includes(q)
    );
  });

  const isProcessing = uploading || bulkProcessing;
  const formatKwd = (n: number) =>
    n.toLocaleString('en-US', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });

  return (
    <div className="min-h-screen bg-light-grey">
      <Header />

      <InvoiceUploadOverlay
        visible={showOverlay}
        file={pendingFile}
        onConfirm={handleOverlayConfirm}
        onClose={handleOverlayClose}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Back link + title */}
        <div className="mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/dashboard')}
            className="text-navy/70 hover:text-navy hover:bg-navy/5 font-body -ml-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {t('clientDetail.backToDashboard')}
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 bg-gold/15 flex items-center justify-center flex-shrink-0">
              <FolderOpen className="w-6 h-6 text-gold" />
            </div>
            <div className="min-w-0">
              {isRenaming ? (
                <div className="flex items-center gap-2">
                  <Input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRename();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        cancelRename();
                      }
                    }}
                    disabled={renameSaving}
                    className="h-10 text-lg sm:text-xl font-heading font-bold text-navy border-navy/20 focus:border-gold focus:ring-gold max-w-md"
                  />
                  <button
                    type="button"
                    onClick={commitRename}
                    disabled={renameSaving}
                    className="w-9 h-9 flex items-center justify-center bg-gold text-navy hover:bg-gold/90 disabled:opacity-50"
                    title="Save (Enter)"
                    aria-label="Save new name"
                  >
                    {renameSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckIcon className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={cancelRename}
                    disabled={renameSaving}
                    className="w-9 h-9 flex items-center justify-center bg-light-grey text-navy hover:bg-navy/5 disabled:opacity-50"
                    title="Cancel (Esc)"
                    aria-label="Cancel rename"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-heading font-bold text-navy truncate">
                    {clientInfo?.name || 'Client File'}
                  </h1>
                  {clientInfo && (
                    <>
                      <button
                        type="button"
                        onClick={startRename}
                        className="p-1.5 text-navy/50 hover:text-navy hover:bg-navy/5 transition-colors"
                        title="Rename client file"
                        aria-label="Rename client file"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {/* 3-dots overflow menu. Contains the Delete Client File
                          action (previously a header button) so the header
                          stays focused on Refresh + Upload. */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="p-1.5 text-navy/50 hover:text-navy hover:bg-navy/5 transition-colors"
                            title="More actions"
                            aria-label="More actions"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem
                            onClick={() => setConfirmDeleteOpen(true)}
                            className="text-red-600 focus:text-red-700 focus:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete Client File
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                </div>
              )}
              {/* QaydReady header readiness indicator — CALCULATED from
                  the 18-field breakdown, never hardcoded. Same numbers as
                  the dashboard card and the Generate XBRL tab. */}
              <p className="font-body text-sm mt-0.5 flex items-center gap-2">
                {clientInfo && readiness ? (
                  <>
                    <span
                      className="font-semibold text-navy"
                      dir="ltr"
                      style={{ unicodeBidi: 'isolate' }}
                    >
                      {readiness.filled}/{readiness.total}
                    </span>
                    <span className="text-navy/40">·</span>
                    {readiness.isReady ? (
                      <span
                        className="inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border rounded-sm"
                        style={{
                          backgroundColor: '#E6F1EA',
                          color: '#2E6B4F',
                          borderColor: '#B7D6C3',
                        }}
                      >
                        {t('readiness.qaydReady', 'Qayd Ready')}
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border rounded-sm"
                        style={{
                          backgroundColor: '#F5EEDC',
                          color: '#B08D3F',
                          borderColor: '#E1CDA0',
                        }}
                      >
                        {t('readiness.qaydPending', 'Qayd Pending')}
                      </span>
                    )}
                  </>
                ) : loading ? (
                  <span className="text-gray-500">{t('common.loading')}</span>
                ) : null}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {/* Bolder outline (border-2) to match the visual weight of the
                primary Upload Invoice button on the same row. */}
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAll}
              disabled={loading}
              className="border-[1.5px] border-[#1B2A4A] text-[#1B2A4A] bg-transparent hover:bg-[#1B2A4A]/10 font-body font-semibold"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
              />
              {t('dashboard.refresh')}
            </Button>
            {/* Export dropdown hidden by QaydReady rebrand — the
                invoice-level CSV/Excel/PDF export is no longer surfaced
                on client-file pages. Kept in the tree behind `false` for
                easy restoration. */}
            {/* eslint-disable-next-line no-constant-binary-expression */}
            {false && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading || invoices.length === 0}
                  className="border-[1.5px] border-[#1B2A4A] text-[#1B2A4A] bg-transparent hover:bg-[#1B2A4A]/10 font-body font-semibold disabled:opacity-50"
                  title="Export all invoices with line items"
                >
                  <Download className="w-4 h-4 mr-2" />
                  {t('dashboard.export')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => handleExportAll('csv')}>
                  <Download className="w-4 h-4 mr-2" />
                  CSV (UTF-8)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExportAll('xlsx')}>
                  <Download className="w-4 h-4 mr-2" />
                  Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExportAll('pdf')}>
                  <Download className="w-4 h-4 mr-2" />
                  PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            )}
            <label>
              <Button
                size="sm"
                disabled={isProcessing}
                className="bg-gold text-navy font-body font-semibold hover:bg-gold/90 cursor-pointer"
                asChild
              >
                <span>
                  {isProcessing ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4 mr-2" />
                  )}
                  {/* QaydReady rebrand: rename button label. */}
                  {t('dashboard.uploadTrialBalance')}
                </span>
              </Button>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png"
                multiple
                onChange={(e) => handleFileUpload(e.target.files)}
                disabled={isProcessing}
              />
            </label>
          </div>
        </div>

        {/* Stat summary — hidden by QaydReady rebrand. The invoice /
            credit / debit / net numbers are still stored on
            clientInfo and used by downstream reports, but the top-of-
            page cards no longer surface them. */}
        {/* eslint-disable-next-line no-constant-binary-expression */}
        {false && clientInfo && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <div className="bg-white p-4 premium-shadow">
              <div className="text-sm font-body text-gray-500">{t('clientDetail.stat.invoices')}</div>
              <div className="text-xl font-heading font-bold text-navy mt-1">
                {clientInfo.invoice_count}
              </div>
            </div>
            <div className="bg-white p-4 premium-shadow">
              <div className="text-sm font-body text-gray-500">{t('clientDetail.stat.credit')}</div>
              <div className="text-xl font-heading font-bold text-green-700 mt-1">
                KWD {formatKwd(clientInfo.credit_total)}
              </div>
            </div>
            <div className="bg-white p-4 premium-shadow">
              <div className="text-sm font-body text-gray-500">{t('clientDetail.stat.debit')}</div>
              <div
                className="text-xl font-heading font-bold mt-1"
                style={{ color: '#8B2E2E' }}
              >
                KWD {formatKwd(clientInfo.debit_total)}
              </div>
            </div>
            <div className="bg-white p-4 premium-shadow">
              <div className="text-sm font-body text-gray-500">{t('clientDetail.stat.net')}</div>
              {/* Net = Credit - Debit.
                  > 0  => GREEN
                  < 0  => RED (color alone signals negative)
                  == 0 => NAVY (neutral)
                  Minus sign is intentionally omitted — the red color is
                  sufficient to communicate a negative value. */}
              <div
                className="text-xl font-heading font-bold mt-1"
                style={{
                  color:
                    clientInfo.net_total > 0
                      ? '#2D7A4F'
                      : clientInfo.net_total < 0
                        ? '#8B2E2E'
                        : '#1B2A4A',
                }}
              >
                KWD {formatKwd(Math.abs(clientInfo.net_total))}
              </div>
            </div>
          </div>
        )}

        {/* Tab bar — Invoices + 5 IFRS statements + Generate XBRL.
            Implemented as plain buttons so Tab focus / keyboard nav and
            Arabic RTL alignment stay consistent with the rest of the page
            without pulling in a new component. The bar scrolls
            horizontally on narrow viewports rather than wrapping so the
            tab order stays linear and predictable. */}
        <div
          role="tablist"
          aria-label={t('xbrl.tabs.ariaLabel') || 'Client file sections'}
          className="flex items-center gap-1 mb-6 border-b border-navy/10 overflow-x-auto"
        >
          {(
            [
              // Invoices tab hidden by QaydReady rebrand — the tab id
              // stays in the ClientTab union so downstream code that
              // switches on activeTab still type-checks.
              { id: 'income', label: t('fs.tab.income'), Icon: TrendingUp },
              { id: 'balance', label: t('fs.tab.balance'), Icon: Scale },
              { id: 'cashflows', label: t('fs.tab.cashflows'), Icon: Banknote },
              { id: 'equity', label: t('fs.tab.equity'), Icon: PieChart },
              { id: 'notes', label: t('fs.tab.notes'), Icon: StickyNote },
              { id: 'generate', label: t('fs.tab.generate'), Icon: FileBarChart2 },
            ] as { id: ClientTab; label: string; Icon: typeof FolderOpen }[]
          ).map(({ id: tabId, label, Icon }) => (
            <button
              key={tabId}
              role="tab"
              type="button"
              aria-selected={activeTab === tabId}
              onClick={() => setActiveTab(tabId)}
              className={`inline-flex items-center gap-2 px-3 sm:px-4 py-2 font-body font-semibold text-sm whitespace-nowrap transition-colors ${
                activeTab === tabId
                  ? 'text-navy border-b-2 border-gold'
                  : 'text-navy/60 hover:text-navy border-b-2 border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {activeTab !== 'invoices' && clientInfo && clientId != null && (
          <FinancialStatements
            clientId={clientId}
            clientName={clientInfo.name}
            invoices={invoices}
            totals={{
              credit_total: clientInfo.credit_total,
              debit_total: clientInfo.debit_total,
            }}
            activeSubTab={activeTab as FinancialStatementsSubTab}
          />
        )}

        {/* Invoices sub-view hidden by QaydReady rebrand. */}
        {/* eslint-disable-next-line no-constant-binary-expression */}
        {false && activeTab === 'invoices' && (
          <>

        {/* Bulk progress */}
        {bulkProcessing && bulkFileStatuses.length > 0 && (
          <div className="bg-white premium-shadow-md p-6 mb-8">
            <div className="flex items-center gap-3 mb-4">
              <Loader2 className="w-5 h-5 animate-spin text-gold" />
              <h3 className="font-heading font-bold text-navy text-lg">
                Crunching the numbers...
              </h3>
            </div>
            <div className="space-y-3">
              {bulkFileStatuses.map((fs, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 py-2 px-3 bg-light-grey"
                >
                  {fs.status === 'pending' && (
                    <div className="w-5 h-5 rounded-full border-2 border-gray-300 flex-shrink-0" />
                  )}
                  {fs.status === 'processing' && (
                    <Loader2 className="w-5 h-5 animate-spin text-gold flex-shrink-0" />
                  )}
                  {fs.status === 'completed' && (
                    <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                  )}
                  {fs.status === 'failed' && (
                    <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                  )}
                  <span className="font-body text-sm text-navy truncate flex-1">
                    {fs.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Upload drop zone for this client */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`bg-white p-10 mb-8 text-center premium-shadow transition-colors ${
            dragOver
              ? 'border-2 border-dashed border-gold'
              : 'border-2 border-dashed border-navy/20'
          } ${isProcessing ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <Upload className="w-10 h-10 mx-auto mb-3 text-gold" />
          <p className="font-body font-semibold text-navy mb-1">
            {isProcessing
              ? t('dashboard.processing')
              : clientInfo?.name
                ? t('clientDetail.dropTitle').replace(
                    '{clientName}',
                    clientInfo.name
                  )
                : t('clientDetail.dropTitleFallback')}
          </p>
          <p className="text-sm font-body text-gray-400">
            {t('clientDetail.dropSubtitle')}
          </p>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder={t('clientDetail.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-white border-navy/15 font-body focus:border-gold focus:ring-gold"
          />
        </div>

        <InvoiceTable
          invoices={filteredInvoices}
          loading={loading}
          emptyMessage={
            searchQuery
              ? 'No invoices match your search.'
              : 'No invoices in this client file yet. Upload or move some in.'
          }
          onDelete={handleDelete}
          onMoveToClient={handleMoveClick}
          onExport={handleExportInvoice}
          showMoveAction={true}
          // Row clicks inside this client file should remember the origin
          // so InvoiceDetail's Back button returns here. InvoiceTable reads
          // `fromPath` and internally calls
          // navigate(`/invoice/${id}`, { state: { from: fromPath } }).
          fromPath={clientId != null ? `/clients/${clientId}` : undefined}
        />
          </>
        )}

        <MoveToClientDialog
          open={moveDialogOpen}
          onOpenChange={setMoveDialogOpen}
          invoiceId={moveInvoice?.id ?? null}
          currentClientId={moveInvoice?.client_id ?? null}
          onMoved={fetchAll}
        />

        <AlertDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="font-heading text-navy">
                Delete Client File?
              </AlertDialogTitle>
              <AlertDialogDescription className="font-body text-gray-600">
                This will remove the client file "{clientInfo?.name}".
                Invoices inside will be moved to Unassigned — they will NOT
                be deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="font-body">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteClientFile}
                className="bg-red-600 text-white hover:bg-red-700 font-body"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}