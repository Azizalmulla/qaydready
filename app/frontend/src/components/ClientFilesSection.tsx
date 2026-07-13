import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import { FolderOpen, Plus, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import NewClientFileDialog from '@/components/NewClientFileDialog';
import ClientFileReadinessCard from '@/components/ClientFileReadinessCard';
import {
  listClientFiles,
  type ClientFileStats,
} from '@/lib/clientFilesApi';

interface Props {
  /**
   * Bumped by the parent whenever anything that could affect readiness may
   * have changed (invoice moves, entity info edits, statement saves).
   * Cascades into each card so it refetches its readiness snapshot.
   */
  refreshKey?: number;
}

/**
 * Dashboard section listing the accountant's client files as readiness
 * cards. Post-rebrand this component no longer surfaces invoice
 * counts, credit/debit/net figures, drag-and-drop reordering, or the
 * Mark Complete toggle. It simply lists client files and delegates the
 * readiness math to `ClientFileReadinessCard`, which computes each
 * client's XBRL filing readiness from the entity-info + financial-
 * statements APIs.
 */
export default function ClientFilesSection({ refreshKey = 0 }: Props) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientFileStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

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

  return (
    <section className="mb-8">
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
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
          {clients.map((c) => (
            <ClientFileReadinessCard
              key={c.id}
              id={c.id}
              name={c.name}
              refreshKey={refreshKey}
            />
          ))}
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
    </section>
  );
}