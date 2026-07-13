import { useEffect, useState, useCallback } from 'react';
import { client } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { Loader2, Gauge, Crown, AlertTriangle } from 'lucide-react';

interface MyUsage {
  invoices_used: number;
  monthly_limit: number | null;
  tier: string;
  percentage: number;
  is_unlimited: boolean;
}

interface UsageCardProps {
  /** Bump this when the user completes an action that should refresh usage
   * (e.g. after uploading an invoice). */
  refreshKey?: number;
  className?: string;
}

/**
 * Compact usage card that shows "X / Y invoices used this month" plus a
 * progress bar. Used on the regular user Dashboard.
 */
export default function UsageCard({ refreshKey, className }: UsageCardProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [usage, setUsage] = useState<MyUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);
      const resp = await client.apiCall.invoke({
        url: '/api/usage/me',
        method: 'GET',
        data: {},
      });
      setUsage(resp.data as MyUsage);
    } catch {
      setError('Could not load usage');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (loading && !usage) {
    return (
      <div
        className={`bg-white premium-shadow-md p-5 flex items-center gap-3 ${className || ''}`}
      >
        <Loader2 className="w-4 h-4 animate-spin text-gold" />
        <span className="text-sm font-body text-gray-500">
          Loading usage...
        </span>
      </div>
    );
  }

  if (error || !usage) {
    return null;
  }

  // Compute percentage defensively. The backend field `usage.percentage`
  // can be null / undefined / NaN (e.g. when `monthly_limit` is null for
  // unlimited tiers, or when the API response shape changes). A naive
  // `Math.min(Math.max(undefined, 0), 100)` yields NaN, which then bubbles
  // into the rendered "NaN% used" label. Derive percentage here from the
  // two underlying numeric fields so it is always a finite number.
  const rawPct =
    typeof usage.percentage === 'number' && Number.isFinite(usage.percentage)
      ? usage.percentage
      : usage.monthly_limit && usage.monthly_limit > 0
        ? (usage.invoices_used / usage.monthly_limit) * 100
        : 0;
  const safePct = Number.isFinite(rawPct) ? rawPct : 0;
  const pct = Math.min(Math.max(safePct, 0), 100);
  const nearLimit = !usage.is_unlimited && pct >= 80 && pct < 100;
  const atLimit = !usage.is_unlimited && pct >= 100;

  // Non-compliant / at-limit indicators use deep muted burgundy #8B1A1A
  // (applied via inline style for exact shade consistency).
  const barColor = atLimit
    ? ''
    : nearLimit
      ? 'bg-amber-500'
      : 'bg-gold';
  const barStyle: React.CSSProperties = atLimit
    ? { backgroundColor: '#8B1A1A' }
    : {};

  return (
    <div className={`bg-white premium-shadow-md p-5 ${className || ''}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-navy/5 flex items-center justify-center">
            <Gauge className="w-4 h-4 text-navy" />
          </div>
          <div>
            <div className="text-[11px] font-body text-gray-500 uppercase tracking-wide">
              {t('usage.monthlyUsage')}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-heading font-bold text-navy">
                {t('usage.premium')}
              </span>
              {usage.is_unlimited && (
                <Crown className="w-3.5 h-3.5 text-gold" />
              )}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-heading font-bold text-navy">
            {usage.invoices_used}
            <span className="text-sm font-body text-gray-400 font-normal">
              {usage.is_unlimited
                ? ' / ∞'
                : ` / ${usage.monthly_limit ?? 0}`}
            </span>
          </div>
          <div className="text-[11px] font-body text-gray-500">
            {t('usage.invoicesThisMonth')}
          </div>
        </div>
      </div>

      {!usage.is_unlimited && (
        <>
          <div className="h-2 bg-navy/5 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${barColor}`}
              style={{ width: `${pct}%`, ...barStyle }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[11px] font-body text-gray-500">
              {/* Render as "<N>% used" (EN) / "مستخدم <N>%" (AR). The
                  percentage number stays in Western numerals and is wrapped
                  in dir="ltr" so the digit + % composite never flips in
                  RTL. `pct` is always finite thanks to the safeguard
                  above, so this never shows "NaN%". */}
              <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {pct.toFixed(0)}%
              </span>{' '}
              {t('usage.used')}
            </span>
            {atLimit && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-body font-semibold"
                style={{ color: '#8B1A1A' }}
              >
                <AlertTriangle className="w-3 h-3" />
                Limit reached
              </span>
            )}
            {nearLimit && (
              <span className="inline-flex items-center gap-1 text-[11px] font-body font-semibold text-amber-600">
                <AlertTriangle className="w-3 h-3" />
                Near limit
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}