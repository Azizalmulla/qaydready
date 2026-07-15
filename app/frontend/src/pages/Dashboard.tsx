import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import UsageCard from '@/components/UsageCard';
import ClientFilesSection from '@/components/ClientFilesSection';
import DashboardSummaryTiles from '@/components/DashboardSummaryTiles';
import NeedsAttentionSection from '@/components/NeedsAttentionSection';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { Loader2, Plus, RefreshCw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { listClientFiles } from '@/lib/clientFilesApi';
import {
  loadAllClientsReadiness,
  type ClientReadinessRow,
} from '@/lib/allClientsReadiness';

/**
 * Accountant dashboard — QaydReady rebuild.
 *
 * Layout, top to bottom:
 *   1. Header (nav bar).
 *   2. Page title + action buttons: New Client File (navy),
 *      Upload Trial Balance (gold, primary), Refresh (outline).
 *   3. Monthly usage card.
 *   4. Summary tiles: Total Client Files / Qayd Ready / Qayd Pending —
 *      each with a coloured left border and a large Playfair number.
 *   5. Client Files section — one weighty readiness card per file.
 *   6. Needs Attention section — table of every missing field across
 *      all client files, with a gold "Open →" deep-link into the
 *      relevant ClientDetail tab.
 *
 * The dashboard owns the readiness fetch so the summary tiles, the
 * per-card counts, and the Needs Attention table all render from the
 * same snapshot.
 */
export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [rows, setRows] = useState<ClientReadinessRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      const clients = await listClientFiles();
      const enriched = await loadAllClientsReadiness(clients);
      setRows(enriched);
    } catch (err) {
      console.error('Failed to load dashboard readiness:', err);
      toast.error(t('clientFiles.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!user) return;
    fetchAll();
  }, [user, fetchAll]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    await fetchAll();
    // Small delay so the spinner is visible even on cache hits.
    window.setTimeout(() => setRefreshing(false), 300);
  };

  const summary = useMemo(() => {
    const total = rows.length;
    const ready = rows.filter((r) => r.readiness.isReady).length;
    const pending = total - ready;
    return { total, ready, pending };
  }, [rows]);

  const handleUploadTrialBalance = () => {
    // The trial-balance importer lives on the Income Statement tab
    // inside each client file. From the firm-wide dashboard we can't
    // know which client the accountant means, so we nudge them to
    // open a client file first.
    if (rows.length === 0) {
      // No client files yet — nudge accountant to create one first.
      setDialogOpen(true);
      return;
    }
    if (rows.length === 1) {
      navigate(`/clients/${rows[0].client.id}?tab=income`);
      return;
    }
    // With multiple clients we can't know which one — send them to
    // the first pending file's income tab (that's where the trial-
    // balance importer lives).
    const pendingFirst = rows.find((r) => !r.readiness.isReady) ?? rows[0];
    navigate(`/clients/${pendingFirst.client.id}?tab=income`);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-light-grey">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Title row + action buttons */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-heading font-bold text-navy">
              {t('dashboard.title')}
            </h1>
            <p className="font-body text-gray-500 mt-1">
              {t('dashboard.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => setDialogOpen(true)}
              className="bg-navy text-white font-body font-semibold hover:bg-navy/90"
            >
              <Plus className="w-4 h-4 mr-2" />
              {t('dashboard.newClientFile')}
            </Button>
            <Button
              size="sm"
              onClick={handleUploadTrialBalance}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              <Upload className="w-4 h-4 mr-2" />
              {t('dashboard.uploadTrialBalance')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing || loading}
              className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${
                  refreshing || loading ? 'animate-spin' : ''
                }`}
              />
              {t('dashboard.refresh')}
            </Button>
          </div>
        </div>

        {/* Client file allowance — replaces the old monthly usage card.
            Uses the number of client files vs. the firm's annual
            allowance. No invoice / monthly / Premium language. */}
        <div className="mb-6">
          <UsageCard refreshKey={refreshKey} used={rows.length} />
        </div>

        {/* Summary tiles */}
        <DashboardSummaryTiles
          total={summary.total}
          ready={summary.ready}
          pending={summary.pending}
        />

        {/* Client Files */}
        <ClientFilesSection
          rows={rows}
          loading={loading}
          dialogOpen={dialogOpen}
          onDialogOpenChange={setDialogOpen}
          onCreated={() => fetchAll()}
        />

        {/* Needs Attention — only render once we have data. */}
        {!loading && rows.length > 0 && <NeedsAttentionSection rows={rows} />}
      </main>
    </div>
  );
}