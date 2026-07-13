import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import UsageCard from '@/components/UsageCard';
import ClientFilesSection from '@/components/ClientFilesSection';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Accountant dashboard — QaydReady rebrand focused entirely on filing
 * readiness. The invoice-centric UI (drag-and-drop upload zone, the
 * "Unassigned Invoices" section, the Net colour legend, the Export
 * dropdown, and the Upload Invoice button) has been retired. What
 * remains is:
 *
 *   1. Header + page title.
 *   2. Monthly usage card (unchanged).
 *   3. Client Files section — each card shows XBRL readiness
 *      (delegated to `ClientFileReadinessCard`), not invoice metrics.
 *
 * The backend invoice API, extraction pipeline, and database tables
 * are all left untouched. This is a UI-only retirement.
 */
export default function Dashboard() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  // Bumped after any action that could invalidate readiness for a client.
  // Currently just the manual Refresh button; kept as a hook so future
  // triggers (entity-info save from a modal, etc.) can piggyback on it.
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Placeholder for future dashboard-level side effects.
  }, [user]);

  const handleRefresh = () => {
    setLoading(true);
    setRefreshKey((k) => k + 1);
    // Cards manage their own loading states; the top-level spinner just
    // pulses briefly so the user sees feedback on the button.
    window.setTimeout(() => setLoading(false), 400);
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
        {/* Page title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-heading font-bold text-navy">
              {t('dashboard.title')}
            </h1>
            <p className="font-body text-gray-500 mt-1">
              {t('dashboard.subtitle')}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={loading}
            className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
          >
            <RefreshCw
              className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
            />
            {t('dashboard.refresh')}
          </Button>
        </div>

        {/* Monthly usage card */}
        <div className="mb-6">
          <UsageCard refreshKey={refreshKey} />
        </div>

        {/* Client Files — readiness cards */}
        <ClientFilesSection refreshKey={refreshKey} />
      </main>
    </div>
  );
}