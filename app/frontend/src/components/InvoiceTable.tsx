import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Eye,
  Trash2,
  Loader2,
  MoreHorizontal,
  FolderInput,
  ShieldCheck,
  CheckCircle2,
  Download,
} from 'lucide-react';
import type { ExportFormat } from '@/lib/invoiceExport';
import {
  computeConfidenceScore,
  parseFieldConfidences,
  CONFIDENCE_HEX,
  type ConfidenceColor,
} from '@/lib/confidence';
import {
  computeComplianceScore,
  getScoreColorClasses,
  COMPLIANCE_RED,
} from '@/lib/compliance';

export interface InvoiceRow {
  id: number;
  user_id: string;
  client_id?: number | null;
  invoice_number: string | null;
  vendor_name: string | null;
  vendor_cr_number: string | null;
  vendor_address: string | null;
  buyer_name: string | null;
  buyer_address: string | null;
  invoice_date: string | null;
  category: string | null;
  total_amount: number | null;
  payment_method: string | null;
  line_items: string | null;
  has_bilingual: boolean | null;
  file_key: string | null;
  field_confidences: string | null;
  confidence_score?: number | null;
  compliance_score?: number | null;
  status: string;
  original_filename: string | null;
}

interface Props {
  invoices: InvoiceRow[];
  loading: boolean;
  emptyMessage: string;
  onDelete: (id: number) => void;
  onMoveToClient?: (invoice: InvoiceRow) => void;
  /**
   * Per-row export callback. When provided, each row's overflow menu shows
   * an "Export" sub-menu with CSV / Excel / PDF options for that single
   * invoice. When omitted, the sub-menu is hidden.
   */
  onExport?: (invoice: InvoiceRow, format: ExportFormat) => void;
  showMoveAction?: boolean;
  /**
   * Path to return to when the user clicks the Back button on the invoice
   * detail page. Passed through react-router navigation `state.from`. When
   * omitted, invoice detail falls back to `/dashboard`.
   */
  fromPath?: string;
}

// Map the raw backend status string to an i18n key. Unknown values fall
// back to "pending" styling and label, matching the previous behavior.
function useStatusBadge() {
  const { t } = useI18n();
  return (status: string) => {
    const styles: Record<string, string> = {
      completed: 'bg-gold/15 text-gold border-gold/30',
      processing: 'bg-blue-50 text-blue-700 border-blue-200',
      pending: 'bg-gray-100 text-gray-600 border-gray-200',
    };
    const labelKey =
      status === 'completed' || status === 'processing' || status === 'pending'
        ? `status.${status}`
        : 'status.pending';
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold border ${styles[status] || styles.pending}`}
      >
        {t(labelKey)}
      </span>
    );
  };
}

function confidenceBadge(inv: InvoiceRow) {
  // Prefer the stored numeric score; otherwise compute from field_confidences.
  let score: number | null = null;
  let color: ConfidenceColor = 'red';
  if (inv.confidence_score != null) {
    score = inv.confidence_score;
    color = score >= 90 ? 'green' : score >= 70 ? 'amber' : 'red';
  } else {
    const parsed = parseFieldConfidences(inv.field_confidences);
    if (!parsed) {
      return (
        <span className="text-xs font-body text-gray-400 italic">—</span>
      );
    }
    const result = computeConfidenceScore(parsed);
    score = result.score;
    color = result.color;
  }
  const hex = CONFIDENCE_HEX[color];
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-body font-bold border"
      style={{
        color: hex,
        borderColor: hex,
        backgroundColor: `${hex}14`,
      }}
    >
      <CheckCircle2 className="w-3 h-3" />
      {score}%
    </span>
  );
}

function complianceBadge(inv: InvoiceRow) {
  // Prefer stored score; else compute from invoice fields.
  let score: number | null = null;
  let color: 'green' | 'amber' | 'red' = 'red';
  if (inv.compliance_score != null) {
    score = inv.compliance_score;
    if (score >= 8) color = 'green';
    else if (score >= 5) color = 'amber';
    else color = 'red';
  } else {
    const result = computeComplianceScore(inv);
    score = result.score;
    color = result.color;
  }
  const classes = getScoreColorClasses(color);
  const isRed = color === 'red';
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-body font-bold ${classes.badgeBg} border ${classes.border} ${isRed ? '' : classes.badgeText}`}
      style={isRed ? { color: COMPLIANCE_RED } : undefined}
    >
      <ShieldCheck className="w-3 h-3" />
      {score}/10
    </span>
  );
}

export default function InvoiceTable({
  invoices,
  loading,
  emptyMessage,
  onDelete,
  onMoveToClient,
  onExport,
  showMoveAction = true,
  fromPath,
}: Props) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const statusBadge = useStatusBadge();
  // Build a react-router nav options object with `state.from` set to the
  // current page path so the invoice detail page's Back button can return
  // to the exact origin (e.g. a specific client file page).
  const navOptions = fromPath ? { state: { from: fromPath } } : undefined;

  return (
    <div className="bg-white premium-shadow overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-navy">
              <TableHead className="font-body font-semibold text-white">
                {t('table.vendor')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.invoiceNumber')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.date')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.category')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.confidenceCheck')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.mociCompliance')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white">
                {t('table.status')}
              </TableHead>
              <TableHead className="font-body font-semibold text-white text-right">
                {t('table.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-gold" />
                </TableCell>
              </TableRow>
            ) : invoices.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center py-12 font-body text-gray-400"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              invoices.map((inv, idx) => (
                <TableRow
                  key={inv.id}
                  className={`${
                    idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'
                  } hover:bg-gold/5 transition-colors cursor-pointer`}
                  onClick={() => navigate(`/invoice/${inv.id}`, navOptions)}
                >
                  <TableCell className="font-body font-medium text-navy">
                    {inv.vendor_name || '—'}
                  </TableCell>
                  <TableCell className="font-mono text-sm text-navy/70">
                    {inv.invoice_number || '—'}
                  </TableCell>
                  <TableCell className="font-mono text-sm text-navy/70">
                    {inv.invoice_date || '—'}
                  </TableCell>
                  <TableCell>
                    {inv.category ? (
                      <span className="inline-flex items-center px-2 py-0.5 text-xs font-body font-medium bg-navy/5 text-navy border border-navy/10">
                        {inv.category}
                      </span>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell>{confidenceBadge(inv)}</TableCell>
                  <TableCell>{complianceBadge(inv)}</TableCell>
                  <TableCell>{statusBadge(inv.status)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/invoice/${inv.id}`, navOptions);
                        }}
                        title="View details"
                        className="text-navy/60 hover:text-navy hover:bg-navy/5"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      {((showMoveAction && onMoveToClient) || onExport) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => e.stopPropagation()}
                              title="More"
                              className="text-navy/60 hover:text-navy hover:bg-navy/5"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {showMoveAction && onMoveToClient && (
                              <DropdownMenuItem
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveToClient(inv);
                                }}
                              >
                                <FolderInput className="w-4 h-4 mr-2" />
                                Move to client…
                              </DropdownMenuItem>
                            )}
                            {onExport && (
                              <>
                                {showMoveAction && onMoveToClient && (
                                  <DropdownMenuSeparator />
                                )}
                                {/* Per-row export sub-menu. Nested so one row
                                    can offer CSV / Excel / PDF without
                                    bloating the primary overflow list. */}
                                <DropdownMenuSub>
                                  <DropdownMenuSubTrigger>
                                    <Download className="w-4 h-4 mr-2" />
                                    Export invoice
                                  </DropdownMenuSubTrigger>
                                  <DropdownMenuSubContent>
                                    <DropdownMenuItem
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onExport(inv, 'csv');
                                      }}
                                    >
                                      CSV (UTF-8)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onExport(inv, 'xlsx');
                                      }}
                                    >
                                      Excel (.xlsx)
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onExport(inv, 'pdf');
                                      }}
                                    >
                                      PDF
                                    </DropdownMenuItem>
                                  </DropdownMenuSubContent>
                                </DropdownMenuSub>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(inv.id);
                        }}
                        title="Delete"
                        className="text-red-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}