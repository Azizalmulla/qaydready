/**
 * DashboardSummaryTiles — the three weighty summary cards that sit at
 * the top of the QaydReady accountant dashboard.
 *
 *   [ Total Client Files ]  [ Qayd Ready ]  [ Qayd Pending ]
 *      navy left border      green border    amber border
 *
 * Layout requirements (per spec):
 *   - Large Playfair Display number (48px+), navy.
 *   - Inter uppercase, letter-spaced label.
 *   - White card, 4px coloured left border, subtle drop shadow.
 *   - Larger icon in the card's accent colour.
 *
 * The component is presentational — it accepts pre-computed counts so
 * the summary always matches the readiness rows the Needs Attention
 * table also consumes.
 */
import { FolderOpen, ShieldCheck, Clock3 } from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';

interface Props {
  total: number;
  ready: number;
  pending: number;
}

export default function DashboardSummaryTiles({
  total,
  ready,
  pending,
}: Props) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <SummaryTile
        label={t('dashboard.summary.totalClients')}
        value={total}
        accent="navy"
        icon={<FolderOpen className="w-7 h-7 text-navy" />}
      />
      <SummaryTile
        label={t('dashboard.summary.qaydReady')}
        value={ready}
        accent="green"
        icon={<ShieldCheck className="w-7 h-7 text-emerald-600" />}
      />
      <SummaryTile
        label={t('dashboard.summary.qaydPending')}
        value={pending}
        accent="amber"
        icon={<Clock3 className="w-7 h-7 text-amber-600" />}
      />
    </div>
  );
}

function SummaryTile({
  label,
  value,
  accent,
  icon,
}: {
  label: string;
  value: number;
  accent: 'navy' | 'green' | 'amber';
  icon: React.ReactNode;
}) {
  const borderClass =
    accent === 'navy'
      ? 'border-l-[#1B2A4A]'
      : accent === 'green'
      ? 'border-l-emerald-600'
      : 'border-l-amber-500';
  const numberClass =
    accent === 'navy'
      ? 'text-navy'
      : accent === 'green'
      ? 'text-emerald-600'
      : 'text-amber-600';

  return (
    <div
      className={`bg-white rounded-md border-l-4 ${borderClass} shadow-[0_2px_8px_rgba(27,42,74,0.06)] hover:shadow-[0_4px_14px_rgba(27,42,74,0.1)] transition-shadow px-6 py-6`}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-[11px] font-body font-semibold uppercase tracking-[0.14em] text-gray-500">
          {label}
        </span>
        <div className="shrink-0">{icon}</div>
      </div>
      <p
        className={`font-heading font-bold leading-none ${numberClass}`}
        style={{ fontSize: '3rem' }}
      >
        {value}
      </p>
    </div>
  );
}