import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import { FolderOpen, Plus, Loader2 } from 'lucide-react';
import NewClientFileDialog from '@/components/NewClientFileDialog';
import ClientFileReadinessCard from '@/components/ClientFileReadinessCard';
import type { ClientReadinessRow } from '@/lib/allClientsReadiness';

interface Props {
  /** Fully-computed readiness rows from the parent dashboard. */
  rows: ClientReadinessRow[];
  loading: boolean;
  dialogOpen: boolean;
  onDialogOpenChange: (open: boolean) => void;
  onCreated: (id: number) => void;
}

/**
 * Dashboard section listing the accountant's client files as readiness
 * cards. The parent Dashboard owns the fetch (so the summary tiles and
 * Needs Attention table stay consistent with what's shown here) — this
 * component is now purely presentational plus the New Client File
 * dialog trigger it originally owned.
 */
export default function ClientFilesSection({
  rows,
  loading,
  dialogOpen,
  onDialogOpenChange,
  onCreated,
}: Props) {
  const navigate = useNavigate();
  const { t } = useI18n();

  return (
    <section className="mb-6">
      <div className="mb-4">
        <h2 className="text-xl font-heading font-bold text-navy">
          {t('clientFiles.heading')}
        </h2>
        <p className="font-body text-sm text-gray-500 mt-0.5">
          {t('clientFiles.subtitle')}
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] p-10 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-gold" />
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] p-10 text-center">
          <FolderOpen className="w-10 h-10 text-gold mx-auto mb-3" />
          <p className="font-body font-semibold text-navy mb-1">
            {t('clientFiles.emptyTitle')}
          </p>
          <p className="font-body text-sm text-gray-500 mb-4">
            {t('clientFiles.emptyBody')}
          </p>
          <Button
            onClick={() => onDialogOpenChange(true)}
            className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            {t('clientFiles.newClientFile')}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.map((r) => (
            <ClientFileReadinessCard
              key={r.client.id}
              id={r.client.id}
              name={r.client.name}
              readiness={r.readiness}
            />
          ))}
        </div>
      )}

      <NewClientFileDialog
        open={dialogOpen}
        onOpenChange={onDialogOpenChange}
        onCreated={(id) => {
          onCreated(id);
          navigate(`/clients/${id}`);
        }}
      />
    </section>
  );
}