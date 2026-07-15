import { FolderOpen, AlertTriangle } from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';

/**
 * ClientFileAllowanceCard (exported as UsageCard for backward compat).
 *
 * Replaces the old monthly-invoice usage strip. Shows:
 *
 *   CLIENT FILE ALLOWANCE                       X / N client files
 *   Annual plan                                 [progress bar]
 *   (N - X) client files remaining
 *
 * Colour semantics (matches the calm palette used across the app):
 *   < 80%  → gold  `#C9A84C`
 *   80-99% → bronze `#B08D3F`
 *   100%   → deep red `#8B2E2E` with "contact support" line
 *
 * Backend allowance field: `annual_client_file_allowance` (per firm). Until
 * that column is surfaced by the API, the card falls back to a default
 * allowance so the UI ships today. The parent Dashboard passes the current
 * count of client files as `used`.
 */

// Palette (Fix 4)
const COLOR_GOLD = '#C9A84C';
const COLOR_BRONZE = '#B08D3F';
const COLOR_RED = '#8B2E2E';

// Fallback allowance when the backend firm record does not yet expose the
// per-firm `annual_client_file_allowance` column. Platform Admin will set
// the real value per firm in a follow-up wiring pass.
const FALLBACK_ANNUAL_ALLOWANCE = 50;

interface UsageCardProps {
  /** Number of client files currently owned by the accountant / firm. */
  used?: number;
  /** Per-firm annual allowance. Falls back to `FALLBACK_ANNUAL_ALLOWANCE`. */
  allowance?: number | null;
  /** Bump this to force a re-render alongside dashboard refresh. */
  refreshKey?: number;
  className?: string;
}

export default function UsageCard({
  used = 0,
  allowance,
  className,
}: UsageCardProps) {
  const { t } = useI18n();

  const total = allowance && allowance > 0 ? allowance : FALLBACK_ANNUAL_ALLOWANCE;
  const safeUsed = Math.max(0, Math.floor(used));
  const pct = total > 0 ? Math.min(100, (safeUsed / total) * 100) : 0;
  const atLimit = safeUsed >= total;
  const nearLimit = !atLimit && pct >= 80;
  const remaining = Math.max(0, total - safeUsed);

  const barColor = atLimit ? COLOR_RED : nearLimit ? COLOR_BRONZE : COLOR_GOLD;

  return (
    <div
      className={`bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] p-5 ${
        className || ''
      }`}
    >
      <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 bg-navy/5 flex items-center justify-center rounded">
            <FolderOpen className="w-4 h-4 text-navy" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-body text-gray-500 uppercase tracking-[0.14em]">
              {t('usage.clientFileAllowance', 'Client File Allowance')}
            </div>
            <div className="text-sm font-heading font-bold text-navy">
              {t('usage.annualPlan', 'Annual plan')}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div
            className="text-xl font-heading font-bold text-navy tabular-nums"
            dir="ltr"
            style={{ unicodeBidi: 'isolate' }}
          >
            {safeUsed}
            <span className="text-sm font-body text-gray-400 font-normal">
              {' '}
              / {total}
            </span>
          </div>
          <div className="text-[11px] font-body text-gray-500">
            {t('usage.clientFiles', 'client files')}
          </div>
        </div>
      </div>

      <div className="h-2 bg-navy/5 overflow-hidden rounded-full">
        <div
          className="h-full transition-all duration-500 rounded-full"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
        {atLimit ? (
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-body font-semibold"
            style={{ color: COLOR_RED }}
          >
            <AlertTriangle className="w-3 h-3" />
            {t(
              'usage.atLimit',
              'You have used all client files in your plan. Contact support to add more.'
            )}
          </span>
        ) : (
          <span
            className="text-[11px] font-body"
            style={{ color: nearLimit ? COLOR_BRONZE : '#6B7280' }}
          >
            <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
              {remaining}
            </span>{' '}
            {t('usage.remaining', 'client files remaining')}
          </span>
        )}
      </div>
    </div>
  );
}