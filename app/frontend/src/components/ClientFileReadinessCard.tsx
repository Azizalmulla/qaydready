/**
 * ClientFileReadinessCard — dashboard card that renders XBRL filing
 * readiness for a single client file.
 *
 * QaydReady visual rebuild adds weight and clear hierarchy:
 *
 *   [Client Name]                           [QAYD READY | PENDING]
 *   [X / 18]  large Playfair navy
 *      required fields
 *   [progress bar — 8px, gold partial / green complete]
 *   Entity 6/6 · Income 4/4 · ...  (amber for incomplete, grey for complete)
 *   [Open Client File →]  (gold text link)
 *
 * The card accepts a pre-computed `readiness` prop so the parent can
 * keep the summary tiles, per-card counts, and Needs Attention table
 * consistent. It falls back to fetching its own readiness (legacy
 * behaviour) when nothing is passed — preserving compatibility with
 * older call sites while the dashboard migration is in progress.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  FolderOpen,
  Loader2,
} from 'lucide-react';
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
  /** Bumped by the parent to force a refetch of the readiness sources. */
  refreshKey?: number;
  /** Optional pre-computed readiness. When passed we skip the fetch. */
  readiness?: ReadinessBreakdown | null;
}

export default function ClientFileReadinessCard({
  id,
  name,
  refreshKey = 0,
  readiness: readinessProp = null,
}: Props) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [readinessState, setReadinessState] =
    useState<ReadinessBreakdown | null>(readinessProp);
  const [loading, setLoading] = useState(readinessProp == null);

  // When the parent passes a pre-computed readiness, keep it in sync.
  useEffect(() => {
    if (readinessProp) {
      setReadinessState(readinessProp);
      setLoading(false);
    }
  }, [readinessProp]);

  // Fallback: fetch our own readiness only when the parent didn't
  // supply one. This keeps ClientFileReadinessCard reusable outside
  // the batched dashboard flow.
  useEffect(() => {
    if (readinessProp) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const [entity, statements] = await Promise.all([
          getXbrlEntityInfo(id).catch(() => null),
          getFinancialStatements(id).catch(() => null),
        ]);
        if (cancelled) return;
        setReadinessState(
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
  }, [id, refreshKey, readinessProp]);

  const readiness = readinessState;
  const pct = readiness ? (readiness.filled / readiness.total) * 100 : 0;
  const isReady = readiness?.isReady === true;

  return (
    <div
      className="group relative bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] hover:shadow-[0_10px_24px_rgba(27,42,74,0.14)] hover:-translate-y-1 border border-transparent hover:border-gold/50 transition-all p-6 flex flex-col cursor-pointer"
      onClick={() => navigate(`/clients/${id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate(`/clients/${id}`);
        }
      }}
      role="button"
      tabIndex={0}
    >
      {/* Header — icon + name + status badge */}
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-gold/15 rounded-md flex items-center justify-center flex-shrink-0">
            <FolderOpen className="w-5 h-5 text-gold" />
          </div>
          <h3 className="font-heading font-bold text-navy text-lg truncate leading-tight">
            {name}
          </h3>
        </div>
        {loading ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm bg-gray-50 text-gray-500 border-gray-200 whitespace-nowrap">
            <Loader2 className="w-3 h-3 animate-spin" />
            {t('common.loading')}
          </span>
        ) : isReady ? (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm whitespace-nowrap"
            style={{
              backgroundColor: '#E6F1EA',
              color: '#2E6B4F',
              borderColor: '#B7D6C3',
            }}
          >
            <CheckCircle2 className="w-3 h-3" />
            {t('readiness.qaydReady')}
          </span>
        ) : (
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-body font-bold uppercase tracking-wider border rounded-sm whitespace-nowrap"
            style={{
              backgroundColor: '#F5EEDC',
              color: '#B08D3F',
              borderColor: '#E1CDA0',
            }}
          >
            <Clock3 className="w-3 h-3" />
            {t('readiness.qaydPending')}
          </span>
        )}
      </div>

      {/* Big X/18 count in Playfair navy */}
      <div className="mb-3">
        <div
          className="font-heading font-bold text-navy leading-none"
          style={{ fontSize: '2.5rem', unicodeBidi: 'isolate' }}
          dir="ltr"
        >
          {readiness?.filled ?? 0}
          <span className="text-navy/40"> / {readiness?.total ?? 18}</span>
        </div>
        <div className="text-xs font-body text-gray-500 mt-1">
          {t('readiness.requiredFields')}
        </div>
      </div>

      {/* Progress bar — 8px thick, gold partial / deep green when 18/18 */}
      <div className="h-2 w-full bg-navy/10 rounded-full overflow-hidden mb-4">
        <div
          className="h-full transition-all duration-500 rounded-full"
          style={{
            width: `${pct}%`,
            backgroundColor: isReady ? '#2E6B4F' : '#C9A84C',
          }}
        />
      </div>

      {/* Per-group breakdown — incomplete = amber, complete = grey */}
      <div className="text-xs font-body leading-relaxed mb-5">
        {readiness ? (
          <span
            className="flex flex-wrap gap-x-2 gap-y-1"
            dir="ltr"
            style={{ unicodeBidi: 'isolate' }}
          >
            <GroupCount
              label={t('readiness.groupEntity')}
              filled={readiness.entity.filled}
              total={readiness.entity.total}
            />
            <span className="text-navy/30">·</span>
            <GroupCount
              label={t('readiness.groupIncome')}
              filled={readiness.income.filled}
              total={readiness.income.total}
            />
            <span className="text-navy/30">·</span>
            <GroupCount
              label={t('readiness.groupBalance')}
              filled={readiness.balance.filled}
              total={readiness.balance.total}
            />
            <span className="text-navy/30">·</span>
            <GroupCount
              label={t('readiness.groupCash')}
              filled={readiness.cash.filled}
              total={readiness.cash.total}
            />
            <span className="text-navy/30">·</span>
            <GroupCount
              label={t('readiness.groupNotes')}
              filled={readiness.notes.filled}
              total={readiness.notes.total}
            />
          </span>
        ) : (
          <span>&nbsp;</span>
        )}
      </div>

      {/* Gold "Open Client File" text link */}
      <div className="mt-auto pt-2 border-t border-navy/5 flex items-center justify-end">
        <span className="inline-flex items-center gap-1 text-sm font-body font-semibold text-gold group-hover:gap-2 transition-all">
          {t('readiness.openClientFile')}
          <ArrowRight className="w-4 h-4 rtl-mirror" />
        </span>
      </div>
    </div>
  );
}

/** Coloured group count — grey when incomplete, deep green when complete.
 *  Semantics: grey = neutral/incomplete, green = done. NEVER orange/amber. */
function GroupCount({
  label,
  filled,
  total,
}: {
  label: string;
  filled: number;
  total: number;
}) {
  const complete = filled === total;
  return (
    <span
      className="font-semibold"
      style={{ color: complete ? '#2E6B4F' : '#6B7280' }}
    >
      {label} {filled}/{total}
    </span>
  );
}