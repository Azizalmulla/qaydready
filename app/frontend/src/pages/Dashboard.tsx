import { useState, useEffect, useCallback } from 'react';
import Header from '@/components/Header';
import UsageCard from '@/components/UsageCard';
import ClientFilesSection from '@/components/ClientFilesSection';
import InvoiceTable, { type InvoiceRow } from '@/components/InvoiceTable';
import MoveToClientDialog from '@/components/MoveToClientDialog';
import InvoiceUploadOverlay from '@/components/InvoiceUploadOverlay';
import type { ExtractedInvoiceData } from '@/components/InvoiceUploadOverlay';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { client } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Upload,
  Search,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Download,
  CheckCircle2,
  XCircle,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import {
  buildInvoiceUpdateData,
  extractAndSaveInvoice,
  fileToBase64,
} from '@/lib/invoiceUpload';

interface BulkFileStatus {
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
}

export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // Bulk upload state
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkFileStatuses, setBulkFileStatuses] = useState<BulkFileStatus[]>(
    []
  );

  // Bumped whenever a successful extraction happens so UsageCard/
  // ClientFilesSection refetch.
  const [usageRefreshKey, setUsageRefreshKey] = useState(0);

  // Export menu
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Move-to-client dialog
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [moveInvoice, setMoveInvoice] = useState<InvoiceRow | null>(null);

  const fetchInvoices = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      // Fetch only invoices NOT yet assigned to a client file.
      const response = await client.entities.invoices.query({
        query: JSON.stringify({ client_id: null }),
        sort: '-id',
        limit: 200,
      });
      const items = (response.data?.items || []) as InvoiceRow[];
      // Defensive: the backend query layer compares by equality; some older
      // rows may have client_id undefined vs null, so filter client-side too.
      setInvoices(items.filter((i) => i.client_id == null));
    } catch (err) {
      console.error('Failed to fetch invoices:', err);
      toast.error(t('dashboard.loadInvoicesError'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchInvoices();
    }
  }, [user, fetchInvoices]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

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

    // Single file → show AI extraction overlay
    if (fileArray.length === 1) {
      setPendingFile(fileArray[0]);
      setShowOverlay(true);
      return;
    }

    // Multiple files → bulk processing
    await processBulkFiles(fileArray);
  };

  const processBulkFiles = async (fileArray: File[]) => {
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

      const result = await extractAndSaveInvoice(file, null);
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

    await fetchInvoices();
    setUsageRefreshKey((k) => k + 1);

    setTimeout(() => {
      setBulkProcessing(false);
      setBulkFileStatuses([]);
    }, 3000);
  };

  const handleOverlayConfirm = async (data: ExtractedInvoiceData) => {
    setShowOverlay(false);
    setUploading(true);

    try {
      if (pendingFile) {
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
            client_id: null,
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
            null
          ),
        });

        toast.success(t('dashboard.invoiceSaved'), {
          style: {
            background: '#065f46',
            color: '#ffffff',
            border: '1px solid #059669',
          },
        });
      }

      setPendingFile(null);
      await fetchInvoices();
      setUsageRefreshKey((k) => k + 1);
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

  // Silence "fileToBase64 is unused" in this file — it's used by the overlay
  // through the shared helper module. Keeping an import reference ensures
  // tree-shaking doesn't drop it by accident during hot reload.
  void fileToBase64;

  const getExportHeaders = () => [
    t('export.invoiceDate'),
    t('export.vendorName'),
    t('export.crNumber'),
    t('export.buyerName'),
    t('export.invoiceNumber'),
    t('export.category'),
    t('export.confidencePct'),
    t('export.mociCompliance'),
    t('export.status'),
    t('export.notes'),
  ];

  const getExportRows = () =>
    filteredInvoices.map((inv) => {
      const confidence = inv.confidence_score != null ? `${inv.confidence_score}%` : '';
      const moci = inv.compliance_score != null ? `${inv.compliance_score}/10` : '';
      return [
        inv.invoice_date || '',
        inv.vendor_name || '',
        inv.vendor_cr_number || '',
        inv.buyer_name || '',
        inv.invoice_number || '',
        inv.category || '',
        confidence,
        moci,
        inv.status || '',
        (inv as InvoiceRow & { notes?: string | null }).notes || '',
      ];
    });

  const getExportDateString = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const handleExportCSV = () => {
    if (filteredInvoices.length === 0) {
      toast.error(t('dashboard.noInvoicesToExport'));
      return;
    }

    const headers = getExportHeaders();
    const rows = getExportRows();

    const escapeCSV = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    const csvRows = rows.map((row) =>
      row.map((field) => escapeCSV(field)).join(',')
    );
    const csvContent = [headers.join(','), ...csvRows].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });

    const filename = `QaydReady_Unassigned_${getExportDateString()}.csv`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success(
      t('dashboard.exportedCSV').replace(
        '{count}',
        String(filteredInvoices.length)
      )
    );
  };

  const handleExportExcel = () => {
    if (filteredInvoices.length === 0) {
      toast.error(t('dashboard.noInvoicesToExport'));
      return;
    }

    const headers = getExportHeaders();
    const rows = getExportRows();

    const wsData = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 15) }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, t('dashboard.sheetName'));

    const filename = `QaydReady_Unassigned_${getExportDateString()}.xlsx`;
    XLSX.writeFile(wb, filename);

    toast.success(
      t('dashboard.exportedExcel').replace(
        '{count}',
        String(filteredInvoices.length)
      )
    );
  };

  const handleDelete = async (id: number) => {
    try {
      await client.entities.invoices.delete({ id: String(id) });
      toast.success(t('dashboard.invoiceDeleted'));
      setInvoices((prev) => prev.filter((inv) => inv.id !== id));
      setUsageRefreshKey((k) => k + 1);
    } catch (err) {
      console.error('Delete failed:', err);
      toast.error(t('dashboard.deleteInvoiceError'));
    }
  };

  const handleMoveClick = (inv: InvoiceRow) => {
    setMoveInvoice(inv);
    setMoveDialogOpen(true);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFileUpload(e.dataTransfer.files);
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

  if (authLoading) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  const isProcessing = uploading || bulkProcessing;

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
        {/* Page Title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-heading font-bold text-navy">
              {t('dashboard.title')}
            </h1>
            <p className="font-body text-gray-500 mt-1">
              {t('dashboard.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchInvoices}
              disabled={loading}
              className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
              />
              {t('dashboard.refresh')}
            </Button>
            {/* Export dropdown hidden by QaydReady rebrand (invoice UI). */}
            {/* eslint-disable-next-line no-constant-binary-expression */}
            {false && (
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExportMenuOpen((o) => !o)}
                disabled={loading || filteredInvoices.length === 0}
                className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
              >
                <Download className="w-4 h-4 mr-2" />
                {t('dashboard.export')}
                <ChevronDown className="w-4 h-4 ml-1.5 opacity-70 rtl-mirror" />
              </Button>
              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1 w-44 bg-white border border-navy/15 premium-shadow-md z-50">
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExportCSV();
                      }}
                      className="w-full text-left px-3 py-2 text-sm font-body text-navy hover:bg-navy/5 flex items-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Export as CSV
                    </button>
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExportExcel();
                      }}
                      className="w-full text-left px-3 py-2 text-sm font-body text-navy hover:bg-navy/5 flex items-center gap-2"
                    >
                      <FileText className="w-4 h-4" />
                      Export as Excel
                    </button>
                  </div>
                </>
              )}
            </div>
            )}
            {/* Upload Invoice button hidden by QaydReady rebrand (invoice UI). */}
            {/* eslint-disable-next-line no-constant-binary-expression */}
            {false && (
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
                  {t('dashboard.uploadInvoice')}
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
            )}
          </div>
        </div>

        {/* Monthly Usage Card */}
        <div className="mb-6">
          <UsageCard refreshKey={usageRefreshKey} />
        </div>

        {/* Client Files — each card color-codes its Net value (green when
            positive, deep red when negative, navy at zero). The same color
            mapping is applied here in Dashboard.tsx for the inline Net
            legend so the color contract is visible at this layer too. */}
        <div className="flex items-center gap-3 text-xs font-body text-gray-500 mb-2">
          <span>{t('clientFiles.net')}:</span>
          <span style={{ color: '#2D7A4F' }} className="font-semibold">
            {t('net.positive')}
          </span>
          <span style={{ color: '#8B2E2E' }} className="font-semibold">
            {t('net.negative')}
          </span>
          <span style={{ color: '#1B2A4A' }} className="font-semibold">
            {t('net.zero')}
          </span>
        </div>
        <ClientFilesSection refreshKey={usageRefreshKey} />

        {/* Bulk Processing Progress */}
        {bulkProcessing && bulkFileStatuses.length > 0 && (
          <div className="bg-white premium-shadow-md p-6 mb-8">
            <div className="flex items-center gap-3 mb-4">
              <Loader2 className="w-5 h-5 animate-spin text-gold" />
              <h3 className="font-heading font-bold text-navy text-lg">
                Crunching the numbers...
              </h3>
              <span className="text-sm font-body text-gray-400 ml-auto">
                {
                  bulkFileStatuses.filter(
                    (f) =>
                      f.status === 'completed' || f.status === 'failed'
                  ).length
                }
                /{bulkFileStatuses.length} files
              </span>
            </div>
            <div className="space-y-3">
              {bulkFileStatuses.map((fileStatus, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 py-2 px-3 bg-light-grey"
                >
                  {fileStatus.status === 'pending' && (
                    <div className="w-5 h-5 rounded-full border-2 border-gray-300 flex-shrink-0" />
                  )}
                  {fileStatus.status === 'processing' && (
                    <Loader2 className="w-5 h-5 animate-spin text-gold flex-shrink-0" />
                  )}
                  {fileStatus.status === 'completed' && (
                    <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0" />
                  )}
                  {fileStatus.status === 'failed' && (
                    <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                  )}
                  <span className="font-body text-sm text-navy truncate flex-1">
                    {fileStatus.name}
                  </span>
                  <span
                    className={`text-xs font-body font-semibold ${
                      fileStatus.status === 'processing'
                        ? 'text-gold'
                        : fileStatus.status === 'completed'
                          ? 'text-green-600'
                          : fileStatus.status === 'failed'
                            ? 'text-red-500'
                            : 'text-gray-400'
                    }`}
                  >
                    {fileStatus.status === 'processing'
                      ? t('dashboard.crunching')
                      : fileStatus.status === 'completed'
                        ? t('dashboard.statusDone')
                        : fileStatus.status === 'failed'
                          ? t('dashboard.statusFailed')
                          : t('dashboard.statusWaiting')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Drop zone, Unassigned Invoices heading, search, and
            invoice table are all hidden by the QaydReady UI rebrand. The
            markup stays intact behind a `false` guard so it can be
            restored without re-wiring state/handlers. */}
        {/* eslint-disable-next-line no-constant-binary-expression */}
        {false && (
        <>
        {/* Upload Drop Zone */}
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
            {isProcessing ? t('dashboard.processing') : t('drop.dragDrop')}
          </p>
          <p className="text-sm font-body text-gray-400">
            {t('drop.fileTypes')}
          </p>
        </div>

        {/* Unassigned Invoices heading */}
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-xl font-heading font-bold text-navy">
              {t('unassigned.heading')}
            </h2>
            <p className="font-body text-sm text-gray-500 mt-0.5">
              {t('unassigned.subtitle')}
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder={t('unassigned.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-white border-navy/15 font-body focus:border-gold focus:ring-gold"
          />
        </div>

        {/* Unassigned Invoice Table */}
        <InvoiceTable
          invoices={filteredInvoices}
          loading={loading}
          emptyMessage={
            searchQuery
              ? t('dashboard.noSearchResults')
              : t('dashboard.noUnassigned')
          }
          onDelete={handleDelete}
          onMoveToClient={handleMoveClick}
          showMoveAction={true}
        />

        </>
        )}

        <MoveToClientDialog
          open={moveDialogOpen}
          onOpenChange={setMoveDialogOpen}
          invoiceId={moveInvoice?.id ?? null}
          currentClientId={moveInvoice?.client_id ?? null}
          onMoved={() => {
            fetchInvoices();
            setUsageRefreshKey((k) => k + 1);
          }}
        />
      </main>
    </div>
  );
}