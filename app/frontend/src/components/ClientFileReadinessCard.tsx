/**
 * ClientFileReadinessCard — dashboard card that renders XBRL filing
 * readiness for a single client file.
 *
 * Replaces the previous invoice/credit/debit/net stat trio. Layout:
 *
 *   [Client Name]                     [✓ QAYD READY | QAYD PENDING]
 *   18 / 18 required fields
 *   [gold progress bar]
 *   Entity 6/6 · Income 4/4 · Balance 4/4 · Cash 2/2 · Notes 2/2
 *   [Open Client File]
 *
 * Data source: the readiness breakdown comes from
 * `computeReadiness()` in `@/lib/clientReadiness`, which merges the
 * persisted entity-info row with the persisted financial-statements
 * record for the client. Both sources are fetched here so the card
 * stays authoritative even when a card is rendered outside the
 * ClientDetail view.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock3, FolderOpen, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/contexts/I18nContext';
import { getXbrlEntityInfo } from '@/lib/xbrlEntityInfoApi';
import { getFinancialStatements } from '@/lib/financialStatementsApi';
import {
  computeReadiness,
  type ReadinessBreakdown,
} from '@/lib/clientReadiness';

interface Props {
  id: number;
  name: string;
  /**
   * Bumped by the parent (dashboard) whenever the underlying client
   * file changed — e.g. after reorder / delete / rename. When it
   * changes we refetch the readiness sources for this card.
   */
  refreshKey?: number;
}

export default function ClientFileReadinessCard({
  id,
  name,
  refreshKey = 0,
}: Props) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [readiness, setReadiness] = useState<ReadinessBreakdown | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const [entity, statements] = await Promise.all([
          getXbrlEntityInfo(id).catch(() => null),
          getFinancialStatements(id).catch(() => null),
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
        console.error(`Failed to load readiness for client ${id}`, err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, refreshKey]);

  const pct = readiness ? (readiness.filled / readiness.total) * 100 : 0;
  const isReady = readiness?.isReady === true;

  return (
    <div className="group relative bg-white premium-shadow p-5 border border-transparent hover:premium-shadow-md hover:-translate-y-0.5 hover:border-gold/40 transition-all">
      {/* Header row: folder icon + client name + status badge */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 bg-gold/15 flex items-center justify-center flex-shrink-0">
            <FolderOpen className="w-5 h-5 text-gold" />
          </div>
          <h3 className="font-heading font-bold text-navy truncate">{name}</h3>
        </div>
        {loading ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm bg-gray-50 text-gray-500 border-gray-200 whitespace-nowrap">
            <Loader2 className="w-3 h-3 animate-spin" />
            {t('common.loading')}
          </span>
        ) : isReady ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" />
            {t('readiness.qaydReady')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap">
            <Clock3 className="w-3 h-3" />
            {t('readiness.qaydPending')}
          </span>
        )}
      </div>

      {/* Progress summary */}
      <div className="mb-3">
        <div
          className="font-mono font-semibold text-navy text-sm"
          dir="ltr"
          style={{ unicodeBidi: 'isolate' }}
        >
          {readiness?.filled ?? 0} / {readiness?.total ?? 18}
        </div>
        <div className="text-xs font-body text-gray-500">
          {t('readiness.requiredFields')}
        </div>
      </div>

      {/* Gold progress bar */}
      <div className="h-2 w-full bg-navy/10 rounded-sm overflow-hidden mb-3">
        <div
          className="h-full bg-gold transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Per-group breakdown */}
      <div className="text-[11px] font-body text-navy/70 leading-relaxed mb-4">
        {readiness ? (
          <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
            {t('readiness.groupEntity')} {readiness.entity.filled}/
            {readiness.entity.total}
            {' · '}
            {t('readiness.groupIncome')} {readiness.income.filled}/
            {readiness.income.total}
            {' · '}
            {t('readiness.groupBalance')} {readiness.balance.filled}/
            {readiness.balance.total}
            {' · '}
            {t('readiness.groupCash')} {readiness.cash.filled}/
            {readiness.cash.total}
            {' · '}
            {t('readiness.groupNotes')} {readiness.notes.filled}/
            {readiness.notes.total}
          </span>
        ) : (
          <span>&nbsp;</span>
        )}
      </div>

      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          onClick={() => navigate(`/clients/${id}`)}
          className="bg-navy text-white hover:bg-navy/90 font-body font-semibold"
        >
          {t('readiness.openClientFile')}
        </Button>
      </div>
    </div>
  );
}