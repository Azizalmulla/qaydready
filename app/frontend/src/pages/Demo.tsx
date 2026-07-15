import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Circle,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  Info,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { useI18n as useTranslation } from '@/contexts/I18nContext';
import QaydReadyLogo from '@/components/QaydReadyLogo';

// ---------------------------------------------------------------------------
// Design tokens
// ---------------------------------------------------------------------------
const NAVY = '#1B2A4A';
const GOLD = '#C9A84C';

// ---------------------------------------------------------------------------
// Demo data — filing-readiness only
// ---------------------------------------------------------------------------
type ReadinessStatus = 'ready' | 'pending';

interface FieldGroupCounts {
  entity: number;      // /6
  income: number;      // /4
  balance: number;     // /4
  cash: number;        // /2
  notes: number;       // /2
}

interface DemoClientCard {
  id: string;
  name: string;
  fye: string;
  status: ReadinessStatus;
  counts: FieldGroupCounts;
}

const TOTAL_FIELDS = 18;

function sumFields(c: FieldGroupCounts): number {
  return c.entity + c.income + c.balance + c.cash + c.notes;
}

// NOTE: `counts.entity` is a summary hint shown on the dashboard readiness
// card. The Entity Information tab recomputes the exact count from the six
// canonical fields (see ENTITY_INFO below and EntityInfoTab), so the two
// always agree. Keep these values in sync with ENTITY_INFO.
const DEMO_CLIENT_FILES: DemoClientCard[] = [
  {
    id: 'c1',
    name: 'Al Saqr Trading Co. W.L.L.',
    fye: '31 Dec 2025',
    status: 'ready',
    counts: { entity: 6, income: 4, balance: 4, cash: 2, notes: 2 },
  },
  {
    id: 'c2',
    name: 'Kuwait Marine Services',
    fye: '31 Dec 2025',
    status: 'pending',
    counts: { entity: 6, income: 3, balance: 3, cash: 1, notes: 2 },
  },
  {
    id: 'c3',
    name: 'Gulf Retail Holdings',
    fye: '31 Dec 2025',
    status: 'pending',
    // Audit firm + auditor still to be provided → 4/6.
    counts: { entity: 4, income: 2, balance: 2, cash: 0, notes: 0 },
  },
];

// ---------------------------------------------------------------------------
// Entity info — exactly the 6 required XBRL entity fields.
// Currency is intentionally NOT part of this list because Qayd filings are
// always denominated in KWD (fixed) and therefore not part of the readiness
// count.
// ---------------------------------------------------------------------------
interface EntityInfo {
  entityName: string;     // Reporting entity name
  crNumber: string;       // CR number
  auditFirm: string;      // Audit firm name
  auditorName: string;    // Auditor name
  fyStart: string;        // Fiscal year start date
  fyEnd: string;          // Fiscal year end date
}

const ENTITY_INFO: Record<string, EntityInfo> = {
  c1: {
    entityName: 'Al Saqr Trading Co. W.L.L.',
    crNumber: '2019-33112',
    auditFirm: 'Bench Advisory',
    auditorName: 'Ahmed Al Rashid',
    fyStart: '01 Jan 2025',
    fyEnd: '31 Dec 2025',
  },
  c2: {
    entityName: 'Kuwait Marine Services',
    crNumber: '2016-11004',
    auditFirm: 'Al Aiban, Al Osaimi & Partners',
    auditorName: 'Fahad Al Otaibi',
    fyStart: '01 Jan 2025',
    fyEnd: '31 Dec 2025',
  },
  c3: {
    entityName: 'Gulf Retail Holdings',
    crNumber: '2021-77820',
    auditFirm: '',
    auditorName: '',
    fyStart: '01 Jan 2025',
    fyEnd: '31 Dec 2025',
  },
};

// ---------------------------------------------------------------------------
// Financial statement values per client
// ---------------------------------------------------------------------------
interface IncomeStatement {
  revenue: number;
  cogs: number;
  operatingExpenses: number;
  netIncome: number;
}
interface BalanceSheet {
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  cashAndEquivalents: number;
}
interface CashFlows {
  operatingCash: number;
  netCashChange: number;
}
interface Notes {
  accountingPolicies: string;
  relatedParty: string;
}

interface Statements {
  income: Partial<IncomeStatement>;
  balance: Partial<BalanceSheet>;
  cash: Partial<CashFlows>;
  notes: Partial<Notes>;
}

const STATEMENTS: Record<string, Statements> = {
  c1: {
    income: { revenue: 1_842_500, cogs: 1_105_500, operatingExpenses: 412_300, netIncome: 324_700 },
    balance: { totalAssets: 3_218_400, totalLiabilities: 1_412_200, totalEquity: 1_806_200, cashAndEquivalents: 542_100 },
    cash: { operatingCash: 388_100, netCashChange: 91_500 },
    notes: {
      accountingPolicies: 'Financial statements prepared under IFRS as adopted in Kuwait. Historical cost basis with fair value adjustments for investment properties.',
      relatedParty: 'Rent expense of KWD 24,000 paid to a parent-owned entity during the year.',
    },
  },
  c2: {
    income: { revenue: 962_400, cogs: 610_100, operatingExpenses: 218_900 },
    balance: { totalAssets: 1_402_800, totalLiabilities: 690_400, totalEquity: 712_400 },
    cash: { operatingCash: 148_200 },
    notes: {
      accountingPolicies: 'Vessels depreciated on a straight-line basis over 20 years. Inventory valued at lower of cost or NRV.',
      relatedParty: 'No related-party transactions during the reporting period.',
    },
  },
  c3: {
    income: { revenue: 512_800, cogs: 344_200 },
    balance: { totalAssets: 802_100, totalLiabilities: 411_500 },
    cash: {},
    notes: {},
  },
};

// ---------------------------------------------------------------------------
// Root demo page
// ---------------------------------------------------------------------------
type TabKey = 'accountant' | 'firmAdmin';

export default function DemoPage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<TabKey>('accountant');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  const selectedClient = useMemo(
    () => DEMO_CLIENT_FILES.find((c) => c.id === selectedClientId) ?? null,
    [selectedClientId],
  );

  return (
    <div className="min-h-screen bg-[#F8F7F4]">
      {/* Top bar */}
      <div className="bg-white border-b border-navy/10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="hover:opacity-80 transition-opacity">
            <QaydReadyLogo tone="dark" size={22} />
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs font-body text-navy/60 uppercase tracking-wider">
              {t('demo.badge') || 'Demo Mode'}
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-body text-navy hover:text-gold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {t('demo.backToSite') || 'Back to Site'}
            </Link>
          </div>
        </div>
      </div>

      {/* Role tabs */}
      <div className="max-w-7xl mx-auto px-6 pt-8">
        <div className="flex items-center gap-2 border-b border-navy/10">
          <RoleTab
            active={activeTab === 'accountant'}
            onClick={() => {
              setActiveTab('accountant');
              setSelectedClientId(null);
            }}
            icon={<LayoutDashboard className="w-4 h-4" />}
            label={t('demo.tabs.accountant') || 'Accountant Dashboard'}
          />
          <RoleTab
            active={activeTab === 'firmAdmin'}
            onClick={() => {
              setActiveTab('firmAdmin');
              setSelectedClientId(null);
            }}
            icon={<Users className="w-4 h-4" />}
            label={t('demo.tabs.firmAdmin') || 'Firm Admin'}
          />
        </div>
      </div>

      {/* Body */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === 'accountant' ? (
          selectedClient ? (
            <ClientFileDetailView
              client={selectedClient}
              onBack={() => setSelectedClientId(null)}
            />
          ) : (
            <AccountantDashboard onOpenClient={setSelectedClientId} />
          )
        ) : (
          <FirmAdminView />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Role tab
// ---------------------------------------------------------------------------
function RoleTab({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-3 -mb-px border-b-2 font-body text-sm inline-flex items-center gap-2 transition-colors ${
        active
          ? 'border-gold text-navy font-semibold'
          : 'border-transparent text-navy/60 hover:text-navy'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Accountant Dashboard — readiness overview
// ---------------------------------------------------------------------------
function AccountantDashboard({
  onOpenClient,
}: {
  onOpenClient: (clientId: string) => void;
}) {
  const { t } = useTranslation();

  const totalReady = DEMO_CLIENT_FILES.filter((c) => c.status === 'ready').length;
  const totalPending = DEMO_CLIENT_FILES.length - totalReady;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-heading font-bold text-navy mb-1">
            {t('demo.dashboard.title') || 'Client File Readiness'}
          </h1>
          <p className="font-body text-navy/60">
            {t('demo.dashboard.subtitle') ||
              'Track the 18 required XBRL fields across every client file.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="inline-flex items-center gap-2 px-4 h-10 rounded-md border border-navy/20 bg-white text-navy text-sm font-body font-semibold hover:bg-navy/5 transition-colors">
            <RefreshCw className="w-4 h-4" />
            {t('demo.actions.refresh') || 'Refresh'}
          </button>
        </div>
      </div>

      {/* Firm-level summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryTile
          label={t('demo.summary.totalClients') || 'Total Client Files'}
          value={String(DEMO_CLIENT_FILES.length)}
          icon={<FolderOpen className="w-5 h-5 text-gold" />}
        />
        <SummaryTile
          label={t('demo.summary.qaydReady') || 'QAYD READY'}
          value={String(totalReady)}
          icon={<ShieldCheck className="w-5 h-5" style={{ color: '#2E6B4F' }} />}
        />
        <SummaryTile
          label={t('demo.summary.pending') || 'Pending Fields'}
          value={String(totalPending)}
          icon={<ClipboardList className="w-5 h-5" style={{ color: '#B08D3F' }} />}
        />
      </div>

      {/* Client readiness cards */}
      <div>
        <h2 className="text-lg font-heading font-bold text-navy mb-4">
          {t('demo.dashboard.clientFiles') || 'Client Files'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DEMO_CLIENT_FILES.map((c) => (
            <ReadinessCard
              key={c.id}
              client={c}
              onClick={() => onOpenClient(c.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-lg border border-navy/10 p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-body uppercase tracking-wider text-navy/50">
          {label}
        </span>
        {icon}
      </div>
      <p className="text-3xl font-heading font-bold text-navy">{value}</p>
    </div>
  );
}

function ReadinessCard({
  client,
  onClick,
}: {
  client: DemoClientCard;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const total = sumFields(client.counts);
  const pct = Math.round((total / TOTAL_FIELDS) * 100);

  return (
    <button
      onClick={onClick}
      className="text-left bg-white rounded-lg border border-navy/10 p-5 hover:border-gold hover:shadow-md transition-all"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-heading font-bold text-navy truncate">
            {client.name}
          </h3>
          <p className="text-xs font-body text-navy/50 mt-0.5">
            {t('demo.card.fye') || 'FYE'} {client.fye}
          </p>
        </div>
        <StatusBadge status={client.status} />
      </div>

      {/* Big readiness count */}
      <div className="flex items-baseline gap-2 mb-3">
        <span
          className="text-3xl font-heading font-bold"
          style={{ color: NAVY }}
        >
          {total}
        </span>
        <span className="text-sm font-body text-navy/50">
          / {TOTAL_FIELDS} {t('demo.card.fields') || 'fields'}
        </span>
      </div>

      {/* Gold progress bar */}
      <div className="w-full h-2 bg-navy/10 rounded-full overflow-hidden mb-3">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: GOLD }}
        />
      </div>

      {/* Sub-counts */}
      <div className="text-xs font-body text-navy/70 leading-relaxed">
        {t('demo.card.entity') || 'Entity'} {client.counts.entity}/6 ·{' '}
        {t('demo.card.income') || 'Income'} {client.counts.income}/4 ·{' '}
        {t('demo.card.balance') || 'Balance'} {client.counts.balance}/4 ·{' '}
        {t('demo.card.cash') || 'Cash'} {client.counts.cash}/2 ·{' '}
        {t('demo.card.notes') || 'Notes'} {client.counts.notes}/2
      </div>
    </button>
  );
}

function StatusBadge({ status }: { status: ReadinessStatus }) {
  const { t } = useTranslation();
  if (status === 'ready') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-body font-semibold uppercase tracking-wider"
        style={{ backgroundColor: '#E6F1EA', color: '#2E6B4F' }}
      >
        <ShieldCheck className="w-3 h-3" />
        {t('demo.badge.ready') || 'Qayd Ready'}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-body font-semibold uppercase tracking-wider"
      style={{ backgroundColor: '#F5EEDC', color: '#B08D3F' }}
    >
      <Circle className="w-3 h-3" />
      {t('demo.badge.pending') || 'Pending'}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Client File Detail View — Entity Information default
// ---------------------------------------------------------------------------
type DetailTabKey = 'entity' | 'income' | 'balance' | 'cash' | 'equity' | 'notes' | 'xbrl';

function ClientFileDetailView({
  client,
  onBack,
}: {
  client: DemoClientCard;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<DetailTabKey>('entity');
  const total = sumFields(client.counts);

  return (
    <div className="space-y-6">
      {/* Back link */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-body text-navy/70 hover:text-navy transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('demo.detail.back') || 'Back to Client Files'}
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-lg bg-navy/5 flex items-center justify-center">
            <FolderOpen className="w-6 h-6 text-navy" />
          </div>
          <div>
            <h1 className="text-2xl font-heading font-bold text-navy">
              {client.name}
            </h1>
            <p className="text-sm font-body text-navy/60 mt-0.5">
              {t('demo.card.fye') || 'FYE'} {client.fye} ·{' '}
              <StatusBadgeInline status={client.status} />
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="inline-flex items-center gap-2 px-4 h-10 rounded-md border border-navy/20 bg-white text-navy text-sm font-body font-semibold hover:bg-navy/5 transition-colors">
            <RefreshCw className="w-4 h-4" />
            {t('demo.actions.refresh') || 'Refresh'}
          </button>
          <button
            className="inline-flex items-center gap-2 px-4 h-10 rounded-md text-navy text-sm font-body font-semibold hover:opacity-90 transition-opacity"
            style={{ backgroundColor: GOLD }}
          >
            <Upload className="w-4 h-4" />
            {t('demo.actions.uploadTb') || 'Import Financial Data'}
          </button>
        </div>
      </div>

      {/* 4 stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatTile
          label={t('demo.stat.readiness') || 'Readiness'}
          value={`${total}/${TOTAL_FIELDS}`}
        />
        <StatTile
          label={t('demo.stat.entityInfo') || 'Entity Info'}
          value={`${client.counts.entity}/6`}
        />
        <StatTile
          label={t('demo.stat.statements') || 'Statements'}
          value={`${client.counts.income + client.counts.balance + client.counts.cash}/10`}
        />
        <StatTile
          label={t('demo.stat.notes') || 'Notes'}
          value={`${client.counts.notes}/2`}
        />
      </div>

      {/* Tabs */}
      <div className="border-b border-navy/10 flex items-center gap-1 flex-wrap">
        <DetailTab
          active={activeTab === 'entity'}
          onClick={() => setActiveTab('entity')}
          label={t('demo.detail.tab.entity') || 'Entity Information'}
        />
        <DetailTab
          active={activeTab === 'income'}
          onClick={() => setActiveTab('income')}
          label={t('demo.detail.tab.income') || 'Income Statement'}
        />
        <DetailTab
          active={activeTab === 'balance'}
          onClick={() => setActiveTab('balance')}
          label={t('demo.detail.tab.balance') || 'Balance Sheet'}
        />
        <DetailTab
          active={activeTab === 'cash'}
          onClick={() => setActiveTab('cash')}
          label={t('demo.detail.tab.cash') || 'Cash Flows'}
        />
        <DetailTab
          active={activeTab === 'equity'}
          onClick={() => setActiveTab('equity')}
          label={t('demo.detail.tab.equity') || 'Equity'}
        />
        <DetailTab
          active={activeTab === 'notes'}
          onClick={() => setActiveTab('notes')}
          label={t('demo.detail.tab.notes') || 'Notes'}
        />
        <DetailTab
          active={activeTab === 'xbrl'}
          onClick={() => setActiveTab('xbrl')}
          label={t('demo.detail.tab.xbrl') || 'Generate XBRL'}
        />
      </div>

      {/* Tab body */}
      <div>
        {activeTab === 'entity' && <EntityInfoTab clientId={client.id} counts={client.counts} />}
        {activeTab === 'income' && <IncomeStatementTab clientId={client.id} />}
        {activeTab === 'balance' && <BalanceSheetTab clientId={client.id} />}
        {activeTab === 'cash' && <CashFlowsTab clientId={client.id} />}
        {activeTab === 'equity' && <EquityTab />}
        {activeTab === 'notes' && <NotesTab clientId={client.id} />}
        {activeTab === 'xbrl' && <XbrlTab client={client} />}
      </div>
    </div>
  );
}

function StatusBadgeInline({ status }: { status: ReadinessStatus }) {
  const { t } = useTranslation();
  if (status === 'ready') {
    return (
      <span className="font-semibold" style={{ color: '#2E6B4F' }}>
        {t('demo.badge.ready') || 'Qayd Ready'}
      </span>
    );
  }
  return (
    <span className="font-semibold" style={{ color: '#B08D3F' }}>
      {t('demo.badge.pending') || 'Pending'}
    </span>
  );
}

function DetailTab({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-3 -mb-px border-b-2 text-sm font-body transition-colors ${
        active
          ? 'border-gold text-navy font-semibold'
          : 'border-transparent text-navy/60 hover:text-navy'
      }`}
    >
      {label}
    </button>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-lg border border-navy/10 p-4">
      <p className="text-xs font-body uppercase tracking-wider text-navy/50 mb-1">
        {label}
      </p>
      <p className="text-2xl font-heading font-bold text-navy">{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Entity Information tab (default) — 6 fields
// ---------------------------------------------------------------------------
function EntityInfoTab({
  clientId,
}: {
  clientId: string;
  counts: FieldGroupCounts;
}) {
  const { t } = useTranslation();
  const info = ENTITY_INFO[clientId];
  if (!info) return null;

  // Readiness is derived from the actual entity data: a field is "ready" iff
  // the underlying value is non-empty. This keeps the 6/6 count faithful to
  // the real filing requirements instead of relying on a hard-coded index.
  const fields: Array<{
    label: string;
    value: string;
    ok: boolean;
    kind: 'text' | 'date';
  }> = [
    {
      label: t('demo.entity.entityName') || 'Reporting Entity Name',
      value: info.entityName,
      ok: info.entityName.trim().length > 0,
      kind: 'text',
    },
    {
      label: t('demo.entity.crNumber') || 'CR Number',
      value: info.crNumber,
      ok: info.crNumber.trim().length > 0,
      kind: 'text',
    },
    {
      label: t('demo.entity.auditFirm') || 'Audit Firm Name',
      value: info.auditFirm,
      ok: info.auditFirm.trim().length > 0,
      kind: 'text',
    },
    {
      label: t('demo.entity.auditorName') || 'Auditor Name',
      value: info.auditorName,
      ok: info.auditorName.trim().length > 0,
      kind: 'text',
    },
    {
      label: t('demo.entity.fyStart') || 'Fiscal Year Start',
      value: info.fyStart,
      ok: info.fyStart.trim().length > 0,
      kind: 'date',
    },
    {
      label: t('demo.entity.fyEnd') || 'Fiscal Year End',
      value: info.fyEnd,
      ok: info.fyEnd.trim().length > 0,
      kind: 'date',
    },
  ];

  const readyCount = fields.filter((f) => f.ok).length;

  return (
    <div className="bg-white rounded-lg border border-navy/10 p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-heading font-bold text-navy flex items-center gap-2">
          <Building2 className="w-5 h-5 text-gold" />
          {t('demo.entity.title') || 'Entity Information'}
        </h3>
        <span className="text-sm font-body text-navy/60">
          {readyCount}/6 {t('demo.entity.fields') || 'required fields'}
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {fields.map((f, i) => (
          <FieldRow
            key={i}
            label={f.label}
            value={f.value}
            ok={f.ok}
            kind={f.kind}
          />
        ))}
      </div>
    </div>
  );
}

function FieldRow({
  label,
  value,
  ok,
  kind,
}: {
  label: string;
  value: string;
  ok: boolean;
  kind: 'text' | 'date';
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-md bg-[#F8F7F4] border border-navy/5">
      {ok ? (
        <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
      ) : (
        <Circle className="w-5 h-5 text-navy/30 shrink-0 mt-0.5" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-body uppercase tracking-wider text-navy/50 mb-1">
          {label}
        </p>
        {kind === 'date' ? (
          // Read-only date picker: preserves the semantic "date field" affordance
          // (browser-native calendar UI on focus) while keeping the demo static.
          <input
            type="date"
            value={ok ? toIsoDate(value) : ''}
            readOnly
            className="w-full bg-white border border-navy/10 rounded px-2 py-1 font-body text-navy text-sm focus:outline-none focus:ring-2 focus:ring-gold/40"
          />
        ) : (
          <p className="font-body text-navy truncate">{ok ? value : '—'}</p>
        )}
      </div>
    </div>
  );
}

// Convert display date "01 Jan 2025" to ISO "2025-01-01" for the date input.
function toIsoDate(display: string): string {
  const months: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const parts = display.trim().split(/\s+/);
  if (parts.length !== 3) return '';
  const [day, monRaw, year] = parts;
  const mon = months[monRaw.toLowerCase().slice(0, 3)];
  if (!mon) return '';
  return `${year}-${mon}-${day.padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Income Statement tab — includes trial-balance importer
// ---------------------------------------------------------------------------
function IncomeStatementTab({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  const s = STATEMENTS[clientId]?.income ?? {};

  return (
    <div className="space-y-4">
      {/* Trial balance importer */}
      <div className="bg-white rounded-lg border-2 border-dashed border-navy/20 p-6 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Upload className="w-6 h-6 text-gold shrink-0" />
          <div>
            <h4 className="font-heading font-bold text-navy">
              {t('demo.tb.title') || 'Import Financial Data'}
            </h4>
            <p className="text-sm font-body text-navy/60 mt-0.5">
              {t('demo.tb.subtitle') ||
                'Drop an .xlsx or .csv trial balance to auto-populate the income statement fields.'}
            </p>
          </div>
        </div>
        <button
          className="inline-flex items-center gap-2 px-4 h-10 rounded-md text-navy text-sm font-body font-semibold hover:opacity-90 transition-opacity shrink-0"
          style={{ backgroundColor: GOLD }}
        >
          <Upload className="w-4 h-4" />
          {t('demo.tb.button') || 'Choose File'}
        </button>
      </div>

      <StatementCard
        title={t('demo.detail.tab.income') || 'Income Statement'}
        rows={[
          { label: t('demo.income.revenue') || 'Revenue', value: s.revenue },
          { label: t('demo.income.cogs') || 'Cost of Goods Sold', value: s.cogs },
          { label: t('demo.income.opex') || 'Operating Expenses', value: s.operatingExpenses },
          { label: t('demo.income.netIncome') || 'Net Income', value: s.netIncome },
        ]}
      />
    </div>
  );
}

function BalanceSheetTab({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  const s = STATEMENTS[clientId]?.balance ?? {};

  return (
    <StatementCard
      title={t('demo.detail.tab.balance') || 'Balance Sheet'}
      rows={[
        { label: t('demo.balance.assets') || 'Total Assets', value: s.totalAssets },
        { label: t('demo.balance.liabilities') || 'Total Liabilities', value: s.totalLiabilities },
        { label: t('demo.balance.equity') || 'Total Equity', value: s.totalEquity },
        { label: t('demo.balance.cash') || 'Cash & Equivalents', value: s.cashAndEquivalents },
      ]}
    />
  );
}

function CashFlowsTab({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  const s = STATEMENTS[clientId]?.cash ?? {};

  return (
    <StatementCard
      title={t('demo.detail.tab.cash') || 'Cash Flows'}
      rows={[
        { label: t('demo.cash.operating') || 'Cash from Operations', value: s.operatingCash },
        { label: t('demo.cash.netChange') || 'Net Change in Cash', value: s.netCashChange },
      ]}
    />
  );
}

function EquityTab() {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-lg border border-navy/10 p-8 text-center">
      <Info className="w-8 h-8 text-navy/30 mx-auto mb-3" />
      <p className="font-body text-navy/60">
        {t('demo.equity.placeholder') ||
          'Statement of Changes in Equity is derived automatically from the income statement and balance sheet.'}
      </p>
    </div>
  );
}

function NotesTab({ clientId }: { clientId: string }) {
  const { t } = useTranslation();
  const n = STATEMENTS[clientId]?.notes ?? {};

  return (
    <div className="space-y-4">
      <NoteCard
        title={t('demo.notes.policies') || 'Accounting Policies'}
        body={n.accountingPolicies}
      />
      <NoteCard
        title={t('demo.notes.related') || 'Related Party Transactions'}
        body={n.relatedParty}
      />
    </div>
  );
}

function NoteCard({ title, body }: { title: string; body?: string }) {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-lg border border-navy/10 p-6">
      <div className="flex items-center gap-2 mb-2">
        <FileText className="w-4 h-4 text-gold" />
        <h4 className="font-heading font-bold text-navy">{title}</h4>
      </div>
      <p className="text-sm font-body text-navy/70 leading-relaxed">
        {body || t('demo.notes.empty') || 'Not yet provided.'}
      </p>
    </div>
  );
}

function StatementCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; value?: number }>;
}) {
  const { t } = useTranslation();
  return (
    <div className="bg-white rounded-lg border border-navy/10 p-6">
      <h4 className="font-heading font-bold text-navy mb-4">{title}</h4>
      <div className="divide-y divide-navy/5">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              {r.value !== undefined ? (
                <CheckCircle2 className="w-4 h-4 text-green-600" />
              ) : (
                <Circle className="w-4 h-4 text-navy/30" />
              )}
              <span className="font-body text-navy">{r.label}</span>
            </div>
            <span className="font-body font-semibold text-navy tabular-nums">
              {r.value !== undefined
                ? `KWD ${r.value.toLocaleString()}`
                : t('demo.value.missing') || 'Missing'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Generate XBRL tab
// ---------------------------------------------------------------------------
function XbrlTab({ client }: { client: DemoClientCard }) {
  const { t } = useTranslation();
  const total = sumFields(client.counts);
  const ready = total === TOTAL_FIELDS;

  return (
    <div className="bg-white rounded-lg border border-navy/10 p-8">
      <div className="max-w-xl mx-auto text-center">
        <div
          className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-4 ${
            ready ? 'bg-green-100' : 'bg-[#F5EEDC]'
          }`}
        >
          {ready ? (
            <ShieldCheck className="w-8 h-8 text-green-600" />
          ) : (
            <Info className="w-8 h-8" style={{ color: '#B08D3F' }} />
          )}
        </div>
        <h3 className="text-xl font-heading font-bold text-navy mb-2">
          {ready
            ? t('demo.xbrl.readyTitle') || 'Ready to Generate XBRL'
            : t('demo.xbrl.pendingTitle') || 'Missing Required Fields'}
        </h3>
        <p className="font-body text-navy/60 mb-6">
          {ready
            ? t('demo.xbrl.readyBody') ||
              'All 18 required fields are present. Generate the XBRL package for Qayd submission.'
            : `${total}/${TOTAL_FIELDS} ${
                t('demo.xbrl.pendingBody') ||
                'fields are ready. Complete the remaining fields before generating XBRL.'
              }`}
        </p>
        <button
          disabled={!ready}
          className={`inline-flex items-center gap-2 px-6 h-11 rounded-md text-sm font-body font-semibold transition-opacity ${
            ready
              ? 'text-navy hover:opacity-90'
              : 'bg-navy/10 text-navy/40 cursor-not-allowed'
          }`}
          style={ready ? { backgroundColor: GOLD } : undefined}
        >
          <Download className="w-4 h-4" />
          {t('demo.xbrl.button') || 'Generate XBRL Package'}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Firm Admin view — team overview
// ---------------------------------------------------------------------------
function FirmAdminView() {
  const { t } = useTranslation();

  const teamMembers = [
    { name: 'Layla Al-Ansari', role: 'Senior Accountant', filesReady: 12, filesTotal: 14 },
    { name: 'Omar Al-Rashid', role: 'Accountant', filesReady: 8, filesTotal: 11 },
    { name: 'Fatima Khaled', role: 'Junior Accountant', filesReady: 4, filesTotal: 7 },
    { name: 'Yousef Al-Mutawa', role: 'Senior Accountant', filesReady: 10, filesTotal: 10 },
  ];

  const totalReady = teamMembers.reduce((s, m) => s + m.filesReady, 0);
  const totalFiles = teamMembers.reduce((s, m) => s + m.filesTotal, 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-heading font-bold text-navy mb-1">
          {t('demo.firm.title') || 'Firm Overview'}
        </h1>
        <p className="font-body text-navy/60">
          {t('demo.firm.subtitle') ||
            'Team readiness across all client files.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryTile
          label={t('demo.firm.teamSize') || 'Team Members'}
          value={String(teamMembers.length)}
          icon={<Users className="w-5 h-5 text-gold" />}
        />
        <SummaryTile
          label={t('demo.firm.filesReady') || 'Client Files Ready'}
          value={`${totalReady} / ${totalFiles}`}
          icon={<ShieldCheck className="w-5 h-5 text-green-600" />}
        />
        <SummaryTile
          label={t('demo.firm.readyRate') || 'Firm Readiness'}
          value={`${Math.round((totalReady / totalFiles) * 100)}%`}
          icon={<ClipboardList className="w-5 h-5 text-gold" />}
        />
      </div>

      <div className="bg-white rounded-lg border border-navy/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-navy/10">
          <h3 className="font-heading font-bold text-navy">
            {t('demo.firm.team') || 'Team Members'}
          </h3>
        </div>
        <table className="w-full">
          <thead>
            <tr className="text-left text-xs font-body uppercase tracking-wider text-navy/50 border-b border-navy/10">
              <th className="px-6 py-3">{t('demo.firm.col.name') || 'Name'}</th>
              <th className="px-6 py-3">{t('demo.firm.col.role') || 'Role'}</th>
              <th className="px-6 py-3">{t('demo.firm.col.progress') || 'Files Ready'}</th>
              <th className="px-6 py-3">{t('demo.firm.col.rate') || 'Rate'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy/5">
            {teamMembers.map((m, i) => {
              const rate = Math.round((m.filesReady / m.filesTotal) * 100);
              return (
                <tr key={i}>
                  <td className="px-6 py-4 font-body text-navy font-semibold">{m.name}</td>
                  <td className="px-6 py-4 font-body text-navy/70">{m.role}</td>
                  <td className="px-6 py-4 font-body text-navy tabular-nums">
                    {m.filesReady} / {m.filesTotal}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-navy/10 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${rate}%`, backgroundColor: GOLD }}
                        />
                      </div>
                      <span className="text-sm font-body text-navy tabular-nums">{rate}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}