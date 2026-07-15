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

/**
 * Dashboard summary tiles with the calm palette (Fix 4):
 *   Total     → navy   #1B2A4A
 *   Ready     → green  #2E6B4F   (calmer than the old emerald-600)
 *   Pending   → bronze #B08D3F   (NOT amber/orange)
 * Colour marks STATUS, not everything.
 */
const NAVY = '#1B2A4A';
const GREEN = '#2E6B4F';
const BRONZE = '#B08D3F';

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
        color={NAVY}
        icon={<FolderOpen className="w-7 h-7" style={{ color: NAVY }} />}
      />
      <SummaryTile
        label={t('dashboard.summary.qaydReady')}
        value={ready}
        color={GREEN}
        icon={<ShieldCheck className="w-7 h-7" style={{ color: GREEN }} />}
      />
      <SummaryTile
        label={t('dashboard.summary.qaydPending')}
        value={pending}
        color={BRONZE}
        icon={<Clock3 className="w-7 h-7" style={{ color: BRONZE }} />}
      />
    </div>
  );
}

function SummaryTile({
  label,
  value,
  color,
  icon,
}: {
  label: string;
  value: number;
  color: string;
  icon: React.ReactNode;
}) {
  return (
    <div
      className="bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] hover:shadow-[0_4px_14px_rgba(27,42,74,0.1)] transition-shadow px-6 py-6"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <div className="flex items-start justify-between mb-3">
        <span className="text-[11px] font-body font-semibold uppercase tracking-[0.14em] text-gray-500">
          {label}
        </span>
        <div className="shrink-0">{icon}</div>
      </div>
      <p
        className="font-heading font-bold leading-none"
        style={{ fontSize: '3rem', color }}
      >
        {value}
      </p>
    </div>
  );
}