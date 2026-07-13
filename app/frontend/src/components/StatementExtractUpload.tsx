/**
 * StatementExtractUpload — AI-assisted document upload zone shown at the
 * top of each of the 5 IFRS financial-statement tabs.
 *
 * Behaviour (matches the spec in `paste-text (25).txt`):
 *   1. Dashed drop area accepts PDF, Excel (.xlsx), or images (JPG/PNG)
 *      up to 10 MB.
 *   2. After a file is chosen, a gold "Extract with AI" button triggers
 *      a call to POST /financial-statements/extract?statement=<slug>.
 *   3. Returned `{ fields, summary }` is forwarded to the parent via
 *      `onExtracted`. The parent owns the merge logic, conflict prompts,
 *      and confidence-dot rendering.
 *   4. A dismissible result banner is shown below the drop area
 *      summarising success / review / unmapped counts.
 *
 * The uploaded document is not stored anywhere (the backend processes
 * and discards). Re-uploading is allowed at any time.
 */
import { useRef, useState } from 'react';
import {
  Loader2,
  UploadCloud,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  X,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import {
  extractFinancialStatement,
  type ExtractResponse,
  type StatementSlug,
} from '@/lib/financialStatementsApi';

interface StatementExtractUploadProps {
  clientId: number;
  statement: StatementSlug;
  onExtracted: (result: ExtractResponse) => void;
}

const ACCEPTED_TYPES =
  'application/pdf,image/jpeg,image/jpg,image/png,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx';
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function StatementExtractUpload({
  clientId,
  statement,
  onExtracted,
}: StatementExtractUploadProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [lastSummary, setLastSummary] = useState<ExtractResponse['summary'] | null>(
    null
  );
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const validate = (f: File): string | null => {
    if (f.size > MAX_BYTES) {
      return t('fsExtract.errTooLarge', 'File is larger than 10 MB.');
    }
    const lower = f.name.toLowerCase();
    const allowedExt =
      lower.endsWith('.pdf') ||
      lower.endsWith('.xlsx') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.png');
    if (!allowedExt) {
      return t(
        'fsExtract.errBadType',
        'Unsupported file type. Use PDF, Excel (.xlsx), or an image (JPG/PNG).'
      );
    }
    return null;
  };

  const onPickFile = (f: File | null) => {
    if (!f) return;
    const err = validate(f);
    if (err) {
      toast.error(err);
      return;
    }
    setFile(f);
    setBannerDismissed(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0] ?? null;
    onPickFile(f);
  };

  const onExtract = async () => {
    if (!file || extracting) return;
    try {
      setExtracting(true);
      const dataUrl = await fileToDataUrl(file);
      const result = await extractFinancialStatement(
        clientId,
        statement,
        dataUrl,
        file.name
      );
      setLastSummary(result.summary);
      setBannerDismissed(false);
      onExtracted(result);
      const total =
        result.summary.success + result.summary.review + result.summary.unmapped;
      if (total === 0) {
        toast.warning(
          t(
            'fsExtract.toastNoFields',
            'AI did not identify any fields in this document.'
          )
        );
      } else {
        toast.success(
          t('fsExtract.toastExtracted', 'AI extraction complete.'),
          {
            style: {
              background: '#065f46',
              color: '#ffffff',
              border: '1px solid #059669',
            },
          }
        );
      }
    } catch (err) {
      console.error('AI extraction failed', err);
      const message =
        err instanceof Error
          ? err.message
          : t('fsExtract.errFailed', 'AI extraction failed. Please try again.');
      toast.error(message);
    } finally {
      setExtracting(false);
    }
  };

  const summaryNeedsAttention =
    lastSummary && lastSummary.review + lastSummary.unmapped > 0;

  return (
    <div className="mb-6">
      {/* Drop area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(false);
        }}
        onDrop={onDrop}
        className={`relative border-2 border-dashed rounded-sm p-5 sm:p-6 transition-colors ${
          dragActive
            ? 'border-gold bg-gold/5'
            : 'border-navy/25 bg-navy/[0.02] hover:bg-navy/[0.04]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          className="hidden"
          onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
        />

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-shrink-0 w-12 h-12 bg-gold/15 flex items-center justify-center">
            <UploadCloud className="w-6 h-6 text-gold" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="font-body text-sm text-navy font-semibold leading-snug">
              {t(
                'fsExtract.dropTitle',
                'Upload a document to auto-fill this statement — trial balance, financial statement PDF, or Excel schedule'
              )}
            </div>
            <div className="font-body text-xs text-gray-500 mt-1">
              {t(
                'fsExtract.dropFormats',
                'PDF, Excel (.xlsx), or image (JPG, PNG) — up to 10MB'
              )}
            </div>

            {file && (
              <div className="mt-2 flex items-center gap-2 font-body text-xs text-navy">
                <FileText className="w-4 h-4 text-navy/60" />
                <span className="truncate max-w-[260px]" title={file.name}>
                  {file.name}
                </span>
                <span className="text-gray-400">
                  {(file.size / (1024 * 1024)).toFixed(2)} MB
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="text-navy/40 hover:text-navy"
                  aria-label={t('fsExtract.removeFile', 'Remove file')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => inputRef.current?.click()}
              disabled={extracting}
              className="bg-white border-navy/20 text-navy hover:bg-navy/5 font-body font-semibold"
            >
              {t('fsExtract.chooseFile', 'Choose file')}
            </Button>
            <Button
              type="button"
              onClick={onExtract}
              disabled={!file || extracting}
              className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
            >
              {extracting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 mr-2" />
              )}
              {t('fsExtract.extractBtn', 'Extract with AI')}
            </Button>
          </div>
        </div>

        <div className="mt-3 font-body text-[11px] text-gray-500">
          {t(
            'fsExtract.helpNote',
            'AI will map figures to IFRS fields. Review all extracted values before saving.'
          )}
        </div>
      </div>

      {/* Result banner */}
      {lastSummary && !bannerDismissed && (
        <div
          className={`mt-3 flex items-start gap-3 px-4 py-3 border-l-4 ${
            summaryNeedsAttention
              ? 'bg-amber-50 border-amber-500'
              : 'bg-green-50 border-green-500'
          }`}
        >
          {summaryNeedsAttention ? (
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          )}
          <div className="flex-1 font-body text-sm">
            <span
              className={
                summaryNeedsAttention ? 'text-amber-900' : 'text-green-900'
              }
            >
              {t('fsExtract.summaryPart1', 'AI extracted')}{' '}
              <strong>{lastSummary.success}</strong>{' '}
              {t('fsExtract.summaryPart2', 'fields successfully.')}{' '}
              <strong>{lastSummary.review}</strong>{' '}
              {t('fsExtract.summaryPart3', 'fields need review.')}{' '}
              <strong>{lastSummary.unmapped}</strong>{' '}
              {t('fsExtract.summaryPart4', 'fields could not be mapped.')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            className="text-navy/40 hover:text-navy"
            aria-label={t('fsExtract.dismiss', 'Dismiss')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Render a small confidence indicator dot. Designed to sit inline next
 * to a form input. Use `null`/`undefined` to hide.
 */
export function ConfidenceDot({
  confidence,
}: {
  confidence: number | null | undefined;
}) {
  if (confidence === null || confidence === undefined) return null;
  let cls = '';
  let label = '';
  if (confidence >= 86) {
    cls = 'bg-green-500';
    label = `High confidence (${confidence}%)`;
  } else if (confidence >= 60) {
    cls = 'bg-amber-500';
    label = `Medium confidence (${confidence}%)`;
  } else {
    cls = 'bg-red-500';
    label = `Low confidence (${confidence}%)`;
  }
  return (
    <span
      title={label}
      aria-label={label}
      className={`inline-block w-2.5 h-2.5 rounded-full ${cls} flex-shrink-0`}
    />
  );
}