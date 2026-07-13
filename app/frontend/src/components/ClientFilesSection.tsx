import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import {
  FolderOpen,
  Plus,
  Loader2,
  ArrowUpRight,
  RefreshCw,
  CheckCircle2,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import NewClientFileDialog from '@/components/NewClientFileDialog';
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
  listClientFiles,
  reorderClientFiles,
  setClientFileComplete,
  type ClientFileStats,
} from '@/lib/clientFilesApi';

interface Props {
  /** Bumped by the parent whenever invoice moves may have changed totals. */
  refreshKey?: number;
}

/**
 * Dashboard section showing the accountant's client files as draggable cards.
 *
 * - Cards can be reordered via HTML5 drag-and-drop; the new order is persisted
 *   to the backend so it survives reloads and works across devices.
 * - Each card can be toggled between "Active" and "Complete" (green badge +
 *   button label flips to "Mark Incomplete"), gated by a confirmation prompt.
 */
export default function ClientFilesSection({ refreshKey = 0 }: Props) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientFileStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Drag-and-drop state. We only track the id being dragged so we can style it
  // while the user moves it over sibling cards.
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  // Confirmation dialog state for Mark Complete / Mark Incomplete.
  const [pendingToggle, setPendingToggle] = useState<ClientFileStats | null>(
    null
  );
  const [toggling, setToggling] = useState(false);

  const fetchClients = useCallback(async () => {
    try {
      setLoading(true);
      const items = await listClientFiles();
      setClients(items);
    } catch (err) {
      console.error('Failed to fetch client files:', err);
      toast.error(t('clientFiles.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients, refreshKey]);

  const formatKwd = (n: number) =>
    n.toLocaleString('en-US', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });

  // ---------- Drag and drop ----------

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    id: number
  ) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    // Firefox requires data to be set for the drag to actually start.
    try {
      e.dataTransfer.setData('text/plain', String(id));
    } catch {
      // no-op for browsers that block setData
    }
  };

  const handleDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    overId: number
  ) => {
    if (draggingId === null || draggingId === overId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverId !== overId) setDragOverId(overId);
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = async (
    e: React.DragEvent<HTMLDivElement>,
    targetId: number
  ) => {
    e.preventDefault();
    const sourceId = draggingId;
    setDraggingId(null);
    setDragOverId(null);
    if (sourceId === null || sourceId === targetId) return;

    const fromIndex = clients.findIndex((c) => c.id === sourceId);
    const toIndex = clients.findIndex((c) => c.id === targetId);
    if (fromIndex < 0 || toIndex < 0) return;

    const next = clients.slice();
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    // Optimistic update so the UI stays responsive while the request flies.
    const previous = clients;
    setClients(next);
    try {
      await reorderClientFiles(next.map((c) => c.id));
    } catch (err) {
      console.error('Failed to persist new client order:', err);
      toast.error(t('clientFiles.orderSaveError'));
      setClients(previous);
    }
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  // ---------- Mark Complete ----------

  const confirmToggleComplete = async () => {
    if (!pendingToggle) return;
    const target = pendingToggle;
    const nextComplete = !target.is_complete;
    setToggling(true);
    try {
      await setClientFileComplete(target.id, nextComplete);
      setClients((prev) =>
        prev.map((c) =>
          c.id === target.id ? { ...c, is_complete: nextComplete } : c
        )
      );
      toast.success(
        (nextComplete
          ? t('clientFiles.toastMarked')
          : t('clientFiles.toastReopened')
        ).replace('{name}', target.name)
      );
      setPendingToggle(null);
    } catch (err) {
      console.error('Failed to toggle complete state:', err);
      toast.error(t('clientFiles.toggleError'));
    } finally {
      setToggling(false);
    }
  };

  return (
    <section className="mb-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-navy">
            {t('clientFiles.heading')}
          </h2>
          <p className="font-body text-sm text-gray-500 mt-0.5">
            {t('clientFiles.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchClients}
            disabled={loading}
            className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
            />
            {t('dashboard.refresh')}
          </Button>
          <Button
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="bg-navy text-white font-body font-semibold hover:bg-navy/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            {t('clientFiles.newClientFile')}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white premium-shadow p-10 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-gold" />
        </div>
      ) : clients.length === 0 ? (
        <div className="bg-white premium-shadow p-10 text-center">
          <FolderOpen className="w-10 h-10 text-gold mx-auto mb-3" />
          <p className="font-body font-semibold text-navy mb-1">
            {t('clientFiles.emptyTitle')}
          </p>
          <p className="font-body text-sm text-gray-500 mb-4">
            {t('clientFiles.emptyBody')}
          </p>
          <Button
            onClick={() => setDialogOpen(true)}
            className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            {t('clientFiles.newClientFile')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clients.map((c) => {
            const isDragging = draggingId === c.id;
            const isDragOver = dragOverId === c.id && draggingId !== c.id;
            return (
              <div
                key={c.id}
                draggable
                onDragStart={(e) => handleDragStart(e, c.id)}
                onDragOver={(e) => handleDragOver(e, c.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, c.id)}
                onDragEnd={handleDragEnd}
                className={[
                  'group relative bg-white premium-shadow p-5 text-left transition-all border',
                  'hover:premium-shadow-md hover:-translate-y-0.5 hover:border-gold/40',
                  isDragging
                    ? 'opacity-50 border-gold/60'
                    : isDragOver
                      ? 'border-gold ring-2 ring-gold/30'
                      : 'border-transparent',
                  c.is_complete ? 'bg-green-50/40' : '',
                ].join(' ')}
              >
                {/* Completion badge — solid opaque bg + high z-index so no
                    sibling icon (e.g. the ArrowUpRight inside the nav button)
                    bleeds through. Sized/positioned so it fully covers the
                    arrow icon area in the card's top-right corner. */}
                {c.is_complete && (
                  <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5 bg-green-600 text-white px-3 py-1.5 text-xs font-body font-semibold tracking-wide uppercase shadow-sm rounded-sm">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t('clientFiles.completeBadge')}
                  </div>
                )}

                {/* Drag handle hint */}
                <div
                  className="absolute top-3 left-3 text-gray-300 group-hover:text-gray-500 transition-colors cursor-grab active:cursor-grabbing"
                  aria-hidden="true"
                >
                  <GripVertical className="w-4 h-4" />
                </div>

                {/* Clickable area — navigates to detail. Uses a button inside
                    the draggable wrapper so dragging still works but the card
                    body remains accessible via keyboard + click. */}
                <button
                  type="button"
                  onClick={() => navigate(`/clients/${c.id}`)}
                  className="w-full text-left pl-6 pr-6"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 bg-gold/15 flex items-center justify-center flex-shrink-0">
                        <FolderOpen className="w-5 h-5 text-gold" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-heading font-bold text-navy truncate">
                          {c.name}
                        </h3>
                        <p className="text-xs font-body text-gray-400">
                          {/* Count stays in Western numerals, label is
                              localized. AR uses the same singular form
                              "فاتورة" for any count, so no pluralization
                              branch is needed there. */}
                          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                            {c.invoice_count}
                          </span>{' '}
                          {c.invoice_count === 1
                            ? t('clientFiles.invoiceCount')
                            : t('clientFiles.invoicesCount')}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-gray-300 group-hover:text-gold transition-colors flex-shrink-0 mt-1" />
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-navy/5">
                    <div>
                      <div className="text-[11px] font-body text-gray-500 uppercase tracking-wide">
                        {t('clientFiles.credit')}
                      </div>
                      <div className="text-sm font-mono font-semibold text-green-700 mt-0.5">
                        {formatKwd(c.credit_total)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-body text-gray-500 uppercase tracking-wide">
                        {t('clientFiles.debit')}
                      </div>
                      <div
                        className="text-sm font-mono font-semibold mt-0.5"
                        style={{ color: '#8B2E2E' }}
                      >
                        {formatKwd(c.debit_total)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-body text-gray-500 uppercase tracking-wide">
                        {t('clientFiles.net')}
                      </div>
                      {/* Net = Credit - Debit (computed on backend).
                          > 0  => GREEN
                          < 0  => RED (color alone signals negative)
                          == 0 => NAVY (neutral)
                          Minus sign is intentionally omitted — the red color
                          is sufficient to communicate a negative value. */}
                      <div
                        className="text-sm font-mono font-semibold mt-0.5"
                        style={{
                          color:
                            c.net_total > 0
                              ? '#2D7A4F'
                              : c.net_total < 0
                                ? '#8B2E2E'
                                : '#1B2A4A',
                        }}
                      >
                        {formatKwd(Math.abs(c.net_total))}
                      </div>
                    </div>
                  </div>
                </button>

                {/* Mark Complete / Mark Incomplete action */}
                <div className="mt-4 pt-3 border-t border-navy/5 flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingToggle(c);
                    }}
                    className={
                      c.is_complete
                        ? 'border-navy/20 text-navy font-body font-semibold hover:bg-navy/5'
                        : 'border-green-600/30 text-green-700 font-body font-semibold hover:bg-green-50'
                    }
                  >
                    {c.is_complete ? (
                      <>
                        <RotateCcw className="w-4 h-4 mr-1.5" />
                        {t('clientFiles.markIncomplete')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 mr-1.5" />
                        {t('clientFiles.markComplete')}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <NewClientFileDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={(id) => {
          fetchClients();
          navigate(`/clients/${id}`);
        }}
      />

      {/* Confirmation dialog for Mark Complete / Mark Incomplete */}
      <AlertDialog
        open={pendingToggle !== null}
        onOpenChange={(open) => {
          if (!open && !toggling) setPendingToggle(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingToggle?.is_complete
                ? t('clientFiles.reopenQuestion')
                : t('clientFiles.markCompleteQuestion')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingToggle?.is_complete ? (
                <>
                  "{pendingToggle?.name}" will be reopened and the Complete
                  badge will be removed. You can mark it complete again at any
                  time.
                </>
              ) : (
                <>
                  "{pendingToggle?.name}" will be marked complete and a green
                  badge will appear on the card. Its invoices stay intact and
                  you can reopen it later.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={toggling}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={toggling}
              onClick={(e) => {
                e.preventDefault();
                confirmToggleComplete();
              }}
              className={
                pendingToggle?.is_complete
                  ? 'bg-navy text-white hover:bg-navy/90'
                  : 'bg-green-600 text-white hover:bg-green-700'
              }
            >
              {toggling
                ? 'Saving…'
                : pendingToggle?.is_complete
                  ? t('clientFiles.reopen')
                  : t('clientFiles.markComplete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}