import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import LanguageToggle from '@/components/LanguageToggle';
import { useI18n } from '@/contexts/I18nContext';
import { buildSampleXbrl, downloadXbrlFile } from '@/lib/xbrlExport';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileBarChart,
  FileBarChart2,
  FileDown,
  FileText,
  FolderOpen,
  History,
  MoreVertical,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  TrendingUp,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';

/**
 * Demo page — static two-tab showcase of the Accountant and Firm Admin
 * dashboards. Everything is hard-coded; no interactions beyond switching
 * tabs and drilling into a client file detail view. Design system: navy
 * #1B2A4A, gold #C9A84C, Playfair Display headings, Inter body, white cards
 * on light grey background.
 */

type TabKey = 'accountant' | 'firmAdmin';

const NAVY = '#1B2A4A';
const GOLD = '#C9A84C';
const WEAK_RED = '#8B2E2E';

// ---------------------------------------------------------------------------
// Accountant view mock data
// ---------------------------------------------------------------------------
type BadgeTone = 'green' | 'amber' | 'red';

interface InvoiceRow {
  vendor: string;
  invoice: string;
  date: string;
  category: string;
  confidence: { label: string; tone: BadgeTone };
  moci: { label: string; tone: BadgeTone };
  status: 'completed' | 'pending';
}

interface DemoClientCard {
  id: string;
  name: string;
  invoices: number;
  credit: string;
  debit: string;
  net: string;
  netTone: 'positive' | 'zero';
  complete: boolean;
  rows: InvoiceRow[];
}

const DEMO_CLIENT_FILES: DemoClientCard[] = [
  {
    id: 'c1',
    name: 'Al Saqr Trading Co. W.L.L',
    invoices: 4,
    credit: '2,340.500',
    debit: '890.250',
    net: '1,450.250',
    netTone: 'positive',
    complete: true,
    rows: [
      {
        vendor: 'Al Saqr General Supplies',
        invoice: 'INV-2026-0201',
        date: '2026-04-18',
        category: 'Construction',
        confidence: { label: '91%', tone: 'green' },
        moci: { label: '9/10', tone: 'green' },
        status: 'completed',
      },
      {
        vendor: 'Gulf Cement Co. W.L.L',
        invoice: 'INV-2026-0187',
        date: '2026-04-10',
        category: 'Construction',
        confidence: { label: '96%', tone: 'green' },
        moci: { label: '10/10', tone: 'green' },
        status: 'completed',
      },
      {
        vendor: 'National Building Materials',
        invoice: 'INV-2026-0155',
        date: '2026-03-29',
        category: 'Wholesale Trade',
        confidence: { label: '74%', tone: 'amber' },
        moci: { label: '7/10', tone: 'amber' },
        status: 'pending',
      },
      {
        vendor: 'Al Essa Contracting W.L.L',
        invoice: 'INV-2026-0134',
        date: '2026-03-14',
        category: 'Construction',
        confidence: { label: '88%', tone: 'amber' },
        moci: { label: '8/10', tone: 'green' },
        status: 'completed',
      },
    ],
  },
  {
    id: 'c2',
    name: 'Gulf Star Logistics W.L.L',
    invoices: 6,
    credit: '5,120.000',
    debit: '1,875.000',
    net: '3,245.000',
    netTone: 'positive',
    complete: false,
    rows: [
      {
        vendor: 'Kuwait Freight Co.',
        invoice: 'INV-2026-0312',
        date: '2026-04-20',
        category: 'Logistics',
        confidence: { label: '93%', tone: 'green' },
        moci: { label: '9/10', tone: 'green' },
        status: 'completed',
      },
      {
        vendor: 'Al Bahar Transport W.L.L',
        invoice: 'INV-2026-0298',
        date: '2026-04-15',
        category: 'Logistics',
        confidence: { label: '89%', tone: 'amber' },
        moci: { label: '7/10', tone: 'amber' },
        status: 'completed',
      },
      {
        vendor: 'Gulf Shipping Services',
        invoice: 'INV-2026-0276',
        date: '2026-04-08',
        category: 'Logistics',
        confidence: { label: '72%', tone: 'amber' },
        moci: { label: '6/10', tone: 'amber' },
        status: 'pending',
      },
      {
        vendor: 'Shuwaikh Port Authority',
        invoice: 'INV-2026-0251',
        date: '2026-03-31',
        category: 'Government',
        confidence: { label: '95%', tone: 'green' },
        moci: { label: '10/10', tone: 'green' },
        status: 'completed',
      },
      {
        vendor: 'Al Nakheel Cargo W.L.L',
        invoice: 'INV-2026-0230',
        date: '2026-03-22',
        category: 'Logistics',
        confidence: { label: '78%', tone: 'amber' },
        moci: { label: '8/10', tone: 'green' },
        status: 'completed',
      },
      {
        vendor: 'Express Gulf Lines',
        invoice: 'INV-2026-0198',
        date: '2026-03-10',
        category: 'Logistics',
        confidence: { label: '85%', tone: 'amber' },
        moci: { label: '8/10', tone: 'green' },
        status: 'completed',
      },
    ],
  },
  {
    id: 'c3',
    name: 'Bayan Commercial Group W.L.L',
    invoices: 2,
    credit: '780.500',
    debit: '780.500',
    net: '0.000',
    netTone: 'zero',
    complete: false,
    rows: [
      {
        vendor: 'Al Mulla Trading Co.',
        invoice: 'INV-2026-0089',
        date: '2026-04-05',
        category: 'Retail Trade',
        confidence: { label: '76%', tone: 'amber' },
        moci: { label: '7/10', tone: 'amber' },
        status: 'pending',
      },
      {
        vendor: 'Bayan Supplies W.L.L',
        invoice: 'INV-2026-0067',
        date: '2026-03-19',
        category: 'Wholesale Trade',
        confidence: { label: '82%', tone: 'amber' },
        moci: { label: '8/10', tone: 'green' },
        status: 'completed',
      },
    ],
  },
];

const UNASSIGNED_ROWS: InvoiceRow[] = [
  {
    vendor: 'Al Noor Contracting Co.',
    invoice: 'INV-2026-0118',
    date: '2026-04-12',
    category: 'Construction',
    confidence: { label: '94%', tone: 'green' },
    moci: { label: '9/10', tone: 'green' },
    status: 'completed',
  },
  {
    vendor: 'National Supply Services W.L.L',
    invoice: 'INV-2026-0094',
    date: '2026-03-28',
    category: 'Wholesale Trade',
    confidence: { label: '71%', tone: 'amber' },
    moci: { label: '6/10', tone: 'amber' },
    status: 'pending',
  },
];

// ---------------------------------------------------------------------------
// Full invoice detail data for the demo drill-down view. Keyed by invoice
// number so any row can look up its full dataset. Only the two unassigned
// invoices ship with full detail; others fall back to a synthesized dataset.
// ---------------------------------------------------------------------------
interface InvoiceLineItem {
  description: string;
  qty: number;
  unitPrice: string;
  total: string;
}

interface MociCheckItem {
  label: string;
  tone: 'green' | 'amber' | 'red';
}

interface ConfidenceBreakdownItem {
  label: string;
  tone: 'green' | 'amber' | 'red';
  pct: number;
  level: 'High' | 'Medium' | 'Low';
}

interface InvoiceDetail {
  row: InvoiceRow;
  buyer: string;
  paymentTerms: string;
  amount: string;
  crNumber: string;
  lineItems: InvoiceLineItem[];
  confidenceBreakdown: ConfidenceBreakdownItem[];
  mociChecklist: MociCheckItem[];
}

// Build a synthetic InvoiceRow from a hardcoded row tuple — used so the
// Al Saqr drill-down (INV-2026-0201) shows the same Vendor / Invoice # /
// MOCI / Confidence / Status badges as the row in the dashboard table.
const AL_SAQR_INV_0201_ROW: InvoiceRow = {
  vendor: 'Al Saqr General Supplies',
  invoice: 'INV-2026-0201',
  date: '2026-04-18',
  category: 'Construction',
  confidence: { label: '91%', tone: 'green' },
  moci: { label: '9/10', tone: 'green' },
  status: 'completed',
};

const INVOICE_DETAILS: Record<string, InvoiceDetail> = {
  'INV-2026-0201': {
    row: AL_SAQR_INV_0201_ROW,
    buyer: 'Al Saqr Trading Co. W.L.L',
    paymentTerms: 'Net 30',
    amount: 'KWD 890.250',
    crNumber: '54672/2019',
    lineItems: [
      {
        description: 'Cement bags (50kg) — Portland Type I',
        qty: 80,
        unitPrice: '4.250',
        total: '340.000',
      },
      {
        description: 'Steel reinforcement bars (12mm)',
        qty: 25,
        unitPrice: '14.500',
        total: '362.500',
      },
      {
        description: 'Construction sand — fine grade (m³)',
        qty: 12,
        unitPrice: '15.625',
        total: '187.500',
      },
    ],
    confidenceBreakdown: [
      { label: 'Invoice Number', tone: 'green', pct: 100, level: 'High' },
      { label: 'Total Amount', tone: 'green', pct: 98, level: 'High' },
      { label: 'Vendor Name', tone: 'green', pct: 95, level: 'High' },
      { label: 'Invoice Date', tone: 'green', pct: 100, level: 'High' },
      { label: 'Line Items', tone: 'green', pct: 88, level: 'High' },
    ],
    mociChecklist: [
      { label: 'Arabic present as primary language', tone: 'green' },
      { label: 'Seller MOCI registration number present', tone: 'green' },
      { label: 'Buyer full name present', tone: 'green' },
      { label: 'Buyer address present', tone: 'green' },
      { label: 'Invoice date present', tone: 'green' },
      { label: 'Itemized product descriptions present', tone: 'green' },
      { label: 'Quantity present', tone: 'green' },
      { label: 'Price per item and total in KWD present', tone: 'green' },
      { label: 'Unique invoice number present', tone: 'green' },
      { label: 'Delivery date present', tone: 'amber' },
    ],
  },
  'INV-2026-0118': {
    row: UNASSIGNED_ROWS[0],
    buyer: 'Kuwait Infrastructure W.L.L',
    paymentTerms: 'Net 30',
    amount: 'KWD 4,750.000',
    crNumber: '78432/2021',
    lineItems: [
      {
        description: 'Site Survey & Assessment',
        qty: 1,
        unitPrice: '1,200.000',
        total: '1,200.000',
      },
      {
        description: 'Civil Works Supervision',
        qty: 3,
        unitPrice: '850.000',
        total: '2,550.000',
      },
      {
        description: 'Material Supply Management',
        qty: 1,
        unitPrice: '1,000.000',
        total: '1,000.000',
      },
    ],
    confidenceBreakdown: [
      { label: 'Invoice Number', tone: 'green', pct: 100, level: 'High' },
      { label: 'Total Amount', tone: 'green', pct: 100, level: 'High' },
      { label: 'Vendor Name', tone: 'green', pct: 95, level: 'High' },
      { label: 'Invoice Date', tone: 'green', pct: 100, level: 'High' },
      { label: 'Line Items', tone: 'amber', pct: 70, level: 'Medium' },
    ],
    mociChecklist: [
      { label: 'Arabic present as primary language', tone: 'green' },
      { label: 'Seller MOCI registration number present', tone: 'green' },
      { label: 'Buyer full name present', tone: 'green' },
      { label: 'Buyer address present', tone: 'green' },
      { label: 'Invoice date present', tone: 'green' },
      { label: 'Itemized product descriptions present', tone: 'green' },
      { label: 'Quantity present', tone: 'green' },
      { label: 'Price per item and total in KWD present', tone: 'green' },
      { label: 'Unique invoice number present', tone: 'green' },
      { label: 'Delivery date present', tone: 'amber' },
    ],
  },
  'INV-2026-0094': {
    row: UNASSIGNED_ROWS[1],
    buyer: 'Al Rashidi Trading Co.',
    paymentTerms: 'Net 15',
    amount: 'KWD 2,180.500',
    crNumber: '—',
    lineItems: [
      {
        description: 'Office Supplies Bulk Order',
        qty: 50,
        unitPrice: '12.500',
        total: '625.000',
      },
      {
        description: 'Stationery & Print Materials',
        qty: 30,
        unitPrice: '8.500',
        total: '255.000',
      },
      {
        description: 'Storage & Packaging Materials',
        qty: 20,
        unitPrice: '65.025',
        total: '1,300.500',
      },
    ],
    confidenceBreakdown: [
      { label: 'Invoice Number', tone: 'green', pct: 100, level: 'High' },
      { label: 'Total Amount', tone: 'green', pct: 100, level: 'High' },
      { label: 'Vendor Name', tone: 'amber', pct: 78, level: 'Medium' },
      { label: 'Invoice Date', tone: 'green', pct: 100, level: 'High' },
      { label: 'Line Items', tone: 'amber', pct: 70, level: 'Medium' },
    ],
    mociChecklist: [
      { label: 'Arabic present as primary language', tone: 'green' },
      { label: 'Invoice date present', tone: 'green' },
      { label: 'Quantity present', tone: 'green' },
      { label: 'Price per item and total in KWD present', tone: 'green' },
      { label: 'Unique invoice number present', tone: 'green' },
      { label: 'Itemized product descriptions present', tone: 'amber' },
      { label: 'Seller MOCI registration number present', tone: 'amber' },
      { label: 'Buyer full name present', tone: 'green' },
      { label: 'Buyer address present', tone: 'amber' },
      { label: 'Delivery date present', tone: 'amber' },
    ],
  },
};

// ---------------------------------------------------------------------------
// Firm Admin view mock data
// ---------------------------------------------------------------------------
interface StatCard {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}

const FIRM_STATS: StatCard[] = [
  // QaydReady rebrand: demo dashboard now surfaces client-file
  // filing-readiness stats instead of invoice throughput / MOCI averages.
  // Values are static demo numbers derived from the 3-client sample set
  // (Al Saqr ready + Gulf Star / Bayan not ready).
  { label: 'Total Client Files', value: '3', icon: FileText },
  { label: 'Ready for Filing', value: '1', icon: ShieldCheck },
  { label: 'Not Ready Yet', value: '2', icon: AlertTriangle },
  { label: 'Active Users This Month', value: '4', icon: UserCheck },
];

// XBRL Readiness breakdown — mirrors the structure of the real
// /api/v1/firm-admin/xbrl-readiness-detail response. Used by the
// clickable "XBRL Readiness This Month" stat card modal.
// Per-client FS readiness scores (out of 100). Drives both the
// "XBRL Readiness This Month" stat card (count of clients ≥80) and the
// horizontal bar chart on the Firm Admin dashboard.
const XBRL_READINESS_BY_CLIENT: Array<{
  client_id: string;
  client_name: string;
  readiness_score: number;
  is_ready: boolean;
  status: 'ready' | 'in_progress' | 'not_started';
  status_label: string;
}> = [
  {
    client_id: 'c1',
    client_name: 'Al Saqr Trading Co. W.L.L',
    readiness_score: 85,
    is_ready: true,
    status: 'ready',
    status_label: 'QAYD Ready',
  },
  {
    client_id: 'c2',
    client_name: 'Gulf Star Logistics W.L.L',
    readiness_score: 55,
    is_ready: false,
    status: 'in_progress',
    status_label: 'In Progress',
  },
  {
    client_id: 'c3',
    client_name: 'Bayan Commercial Group W.L.L',
    readiness_score: 15,
    is_ready: false,
    status: 'not_started',
    status_label: 'Not Started',
  },
];

// Per-client per-statement completion percentages (used by the readiness
// modal to show a per-statement breakdown for each client file).
const XBRL_READINESS_BY_STATEMENT: Record<
  string,
  {
    income: number;
    balance: number;
    cashflows: number;
    equity: number;
    notes: number;
  }
> = {
  c1: { income: 100, balance: 100, cashflows: 80, equity: 75, notes: 70 },
  c2: { income: 70, balance: 75, cashflows: 0, equity: 40, notes: 30 },
  c3: { income: 25, balance: 0, cashflows: 0, equity: 0, notes: 0 },
};



const XBRL_READINESS_TOTAL = {
  ready_clients: XBRL_READINESS_BY_CLIENT.filter((c) => c.readiness_score >= 80).length,
  total_clients: XBRL_READINESS_BY_CLIENT.length,
};

type RangeKey = 'daily' | 'weekly' | 'monthly';

const TEAM_NAMES = [
  'Sara Al Rashidi',
  'Mohammed Al Fahad',
  'Layla Al Mutairi',
  'Ahmad Al Shammari',
];

const TEAM_PERF_BY_RANGE: Record<RangeKey, number[]> = {
  monthly: [94, 88, 76, 54],
  weekly: [22, 19, 18, 11],
  daily: [4, 3, 4, 2],
};

const COMPLIANCE_BY_RANGE: Record<RangeKey, number[]> = {
  monthly: [8.8, 8.1, 7.4, 6.9],
  weekly: [9.1, 8.4, 7.1, 7.2],
  daily: [8.5, 7.8, 8.0, 6.5],
};

const PERF_Y_MAX_BY_RANGE: Record<RangeKey, { yMax: number; ticks: number[] }> = {
  monthly: { yMax: 100, ticks: [0, 25, 50, 75, 100] },
  weekly: { yMax: 25, ticks: [0, 5, 10, 15, 20, 25] },
  daily: { yMax: 5, ticks: [0, 1, 2, 3, 4, 5] },
};

interface TeamMember {
  name: string;
  email: string;
  role: 'member' | 'admin';
  usage: number;
  usagePct: number;
  compliance: string;
  complianceTone: BadgeTone;
  lastLogin: string;
}

// Ahmad (admin) placed first per spec; all other data unchanged.
const TEAM_MEMBERS: TeamMember[] = [
  {
    name: 'Ahmad Al Shammari',
    email: 'ahmad@alfirmkw.com',
    role: 'admin',
    usage: 54,
    usagePct: 11,
    compliance: '6.9/10',
    complianceTone: 'amber',
    lastLogin: '26 Apr 2026, 14:30',
  },
  {
    name: 'Sara Al Rashidi',
    email: 'sara@alfirmkw.com',
    role: 'member',
    usage: 94,
    usagePct: 19,
    compliance: '8.8/10',
    complianceTone: 'green',
    lastLogin: '28 Apr 2026, 08:14',
  },
  {
    name: 'Mohammed Al Fahad',
    email: 'm.fahad@alfirmkw.com',
    role: 'member',
    usage: 88,
    usagePct: 18,
    compliance: '8.1/10',
    complianceTone: 'green',
    lastLogin: '27 Apr 2026, 17:42',
  },
  {
    name: 'Layla Al Mutairi',
    email: 'layla@alfirmkw.com',
    role: 'member',
    usage: 76,
    usagePct: 15,
    compliance: '7.4/10',
    complianceTone: 'amber',
    lastLogin: '28 Apr 2026, 07:55',
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function DemoPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>('accountant');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  // When set, the accountant view swaps in the full invoice detail page for
  // the given invoice number (e.g. "INV-2026-0118"). Back link returns to
  // the dashboard (or the client file detail view) without route navigation.
  const [selectedInvoiceNo, setSelectedInvoiceNo] = useState<string | null>(
    null
  );

  const selectedClient =
    DEMO_CLIENT_FILES.find((c) => c.id === selectedClientId) ?? null;

  const handleTabChange = (t: TabKey) => {
    setTab(t);
    setSelectedClientId(null);
    setSelectedInvoiceNo(null);
  };

  return (
    <div className="min-h-screen bg-navy">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-navy border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
            >
              <span
                className="text-xl font-bold text-gold"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {/* QaydReady rebrand: swap plain wordmark for the shared
                    two-tone logo. Demo mock nav renders on the pale demo
                    canvas so tone="dark" (navy + gold) is correct. */}
                <span className="align-middle">
                  <span className="text-navy">Qayd</span>
                  <span className="text-gold">Ready</span>
                </span>
              </span>
            </button>
            <div className="flex items-center gap-4">
              <LanguageToggle tone="light" />
              <Button
                size="sm"
                onClick={() => navigate('/signup')}
                className="bg-gold text-navy font-semibold hover:bg-gold/90"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('nav.signUp')}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Title */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-8 text-center">
        <h1
          className="text-4xl lg:text-5xl font-bold text-white mb-4"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {t('demo.heading')}
        </h1>
        <p
          className="text-lg text-gray-400 max-w-2xl mx-auto"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {t('demo.subtitle')}
        </p>
      </section>

      {/* Tab Switcher */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => handleTabChange('accountant')}
            className={[
              'px-6 py-2.5 text-sm font-semibold tracking-wide transition-colors rounded-sm',
              tab === 'accountant'
                ? 'bg-[#1B2A4A] text-white border border-[#1B2A4A]'
                : '!bg-transparent text-white border border-white/40 hover:border-white',
            ].join(' ')}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('demo.tab.accountant')}
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('firmAdmin')}
            className={[
              'px-6 py-2.5 text-sm font-semibold tracking-wide transition-colors rounded-sm',
              tab === 'firmAdmin'
                ? 'bg-[#1B2A4A] text-white border border-[#1B2A4A]'
                : '!bg-transparent text-white border border-white/40 hover:border-white',
            ].join(' ')}
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('demo.tab.firmAdmin')}
          </button>
        </div>
      </section>

      {/* Tab Content */}
      <section className="bg-[#F5F5F0] pb-20">
        {/* Prominent amber badge pinned to the top of the content area.
            Sticks just below the tab switcher so it remains visible as the
            user scrolls through the demo content. */}
        <div className="sticky top-16 z-30 flex justify-center pt-4 pb-2 pointer-events-none">
          <span
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold tracking-wide shadow-lg rounded-full"
            style={{
              fontFamily: "'Inter', sans-serif",
              backgroundColor: GOLD,
              color: NAVY,
              border: `2px solid ${NAVY}`,
            }}
          >
            <span
              className="inline-block w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: NAVY }}
            />
            {t('demo.watermark.badge')}
          </span>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          {tab === 'accountant' ? (
            selectedInvoiceNo ? (
              <InvoiceDetailView
                detail={
                  INVOICE_DETAILS[selectedInvoiceNo] ??
                  INVOICE_DETAILS['INV-2026-0118']
                }
                onBack={() => setSelectedInvoiceNo(null)}
              />
            ) : selectedClient ? (
              <ClientFileDetailView
                client={selectedClient}
                onBack={() => setSelectedClientId(null)}
                onOpenInvoice={(inv) => setSelectedInvoiceNo(inv)}
              />
            ) : (
              <AccountantView
                onOpenClient={(id) => setSelectedClientId(id)}
                onOpenInvoice={(inv) => setSelectedInvoiceNo(inv)}
              />
            )
          ) : (
            <FirmAdminView />
          )}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Accountant View
// ---------------------------------------------------------------------------
function AccountantView({
  onOpenClient,
  onOpenInvoice,
}: {
  onOpenClient: (id: string) => void;
  onOpenInvoice: (invoice: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-8">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h2
            className="text-3xl font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {t('dashboard.title')}
          </h2>
          <p
            className="text-sm text-gray-500 mt-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('dashboard.subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OutlineButton icon={RefreshCw}>{t('dashboard.refresh')}</OutlineButton>
          <OutlineButton icon={Download} trailing={ChevronDown}>
            {t('dashboard.export')}
          </OutlineButton>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy rounded-sm cursor-not-allowed opacity-90"
            style={{ fontFamily: "'Inter', sans-serif", backgroundColor: GOLD }}
          >
            <Upload className="w-4 h-4" />
            {t('dashboard.uploadInvoice')}
          </button>
        </div>
      </div>

      {/* Net legend */}
      <div
        className="flex flex-wrap items-center gap-4 text-sm"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <span className="text-gray-600 font-semibold">{t('demo.netLegend.label')}</span>
        <span className="inline-flex items-center gap-1.5 text-green-700">
          <span className="inline-block w-2 h-2 rounded-full bg-green-600" />
          {t('demo.netLegend.positive')}
        </span>
        <span className="inline-flex items-center gap-1.5 text-red-600">
          <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
          {t('demo.netLegend.negative')}
        </span>
        <span
          className="inline-flex items-center gap-1.5"
          style={{ color: NAVY }}
        >
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: NAVY }}
          />
          {t('demo.netLegend.zero')}
        </span>
      </div>

      {/* Client Files section */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
          <div>
            <h3
              className="text-xl font-bold text-navy"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {t('demo.clientFiles.title')}
            </h3>
            <p
              className="text-sm text-gray-500 mt-1"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('demo.clientFiles.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OutlineButton icon={RefreshCw}>{t('dashboard.refresh')}</OutlineButton>
            <button
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white rounded-sm"
              style={{
                fontFamily: "'Inter', sans-serif",
                backgroundColor: NAVY,
              }}
            >
              {t('demo.clientFiles.newClient')}
            </button>
          </div>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_CLIENT_FILES.map((c) => (
            <ClientFileCard
              key={c.id}
              card={c}
              onOpen={() => onOpenClient(c.id)}
            />
          ))}
        </div>

        {/* Upload zone */}
        <div className="mt-6 border-2 border-dashed border-navy/20 bg-white/60 p-8 flex flex-col items-center justify-center text-center">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
            style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
          >
            <Upload className="w-6 h-6" style={{ color: GOLD }} />
          </div>
          <p
            className="text-navy font-bold"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('demo.dropzone.title')}
          </p>
          <p
            className="text-sm text-gray-500 mt-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('demo.dropzone.subtitle')}
          </p>
        </div>
      </div>

      {/* Unassigned Invoices section */}
      <div>
        <div className="mb-4">
          <h3
            className="text-xl font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {t('demo.unassigned.title')}
          </h3>
          <p
            className="text-sm text-gray-500 mt-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('demo.unassigned.subtitle')}
          </p>
        </div>

        <SearchInput placeholder={t('clientDetail.searchPlaceholder')} />

        <InvoiceTable rows={UNASSIGNED_ROWS} onRowClick={onOpenInvoice} />
      </div>
    </div>
  );
}

function ClientFileCard({
  card,
  onOpen,
}: {
  card: DemoClientCard;
  onOpen: () => void;
}) {
  const { t } = useI18n();
  const netColor =
    card.netTone === 'positive' ? 'text-green-700' : '';
  const netStyle =
    card.netTone === 'zero' ? { color: NAVY } : undefined;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={[
        'relative bg-white premium-shadow p-5 border text-left cursor-pointer',
        'transition-all hover:premium-shadow-md hover:-translate-y-0.5 hover:border-gold/40',
        card.complete ? 'bg-green-50/40 border-transparent' : 'border-transparent',
      ].join(' ')}
    >
      {/* Complete badge */}
      {card.complete && (
        <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5 bg-green-600 text-white px-3 py-1.5 text-xs font-body font-semibold tracking-wide uppercase shadow-sm rounded-sm">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {t('demo.card.complete')}
        </div>
      )}

      <div className="pr-24 mb-4">
        <h4
          className="text-base font-bold text-navy"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {card.name}
        </h4>
        <p
          className="text-xs text-gray-500 mt-0.5"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {t('demo.card.invoiceCount').replace('{count}', String(card.invoices))}
        </p>
      </div>

      <div
        className="grid grid-cols-3 gap-2 pt-3 border-t border-navy/5"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wide">
            {t('demo.card.credit')}
          </div>
          <div className="text-sm font-mono font-semibold text-green-700 mt-0.5">
            {card.credit}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wide">
            {t('demo.card.debit')}
          </div>
          <div className="text-sm font-mono font-semibold text-red-600 mt-0.5">
            {card.debit}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wide">
            {t('demo.card.net')}
          </div>
          <div
            className={`text-sm font-mono font-semibold ${netColor} mt-0.5`}
            style={netStyle}
          >
            {card.net}
          </div>
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={[
            'px-3 py-1.5 text-xs font-semibold border rounded-sm',
            card.complete
              ? '!bg-transparent border-navy/30 text-navy hover:border-navy'
              : '!bg-transparent border-green-500 text-green-700 hover:bg-green-50',
          ].join(' ')}
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {card.complete ? t('demo.card.markIncomplete') : t('demo.card.markComplete')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Client File Detail View
// ---------------------------------------------------------------------------
type FsTabKey =
  | 'invoices'
  | 'income'
  | 'balance'
  | 'cashflows'
  | 'equity'
  | 'notes'
  | 'xbrl';

function ClientFileDetailView({
  client,
  onBack,
  onOpenInvoice,
}: {
  client: DemoClientCard;
  onBack: () => void;
  onOpenInvoice: (invoice: string) => void;
}) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<FsTabKey>('invoices');
  // Determine NET color: positive → green, zero → navy, negative → red.
  // client.net is a formatted string like "1,450.250", "0.000", or "-1,200.000".
  const netNumeric = Number(client.net.replace(/,/g, ''));
  const netIsZero = client.netTone === 'zero' || netNumeric === 0;
  const netIsNegative = netNumeric < 0;
  const netValueClass = netIsZero
    ? ''
    : netIsNegative
      ? 'text-red-600'
      : 'text-green-700';
  const netValueStyle = netIsZero ? { color: NAVY } : undefined;
  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <ArrowLeft className="w-4 h-4" />
        {t('clientDetail.backToDashboard')}
      </button>

      {/* Top bar: folder icon + title + right buttons */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 flex items-center justify-center rounded-sm flex-shrink-0"
            style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
          >
            <FolderOpen className="w-6 h-6" style={{ color: GOLD }} />
          </div>
          <div>
            <h2
              className="text-2xl sm:text-3xl font-bold text-navy"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {client.name}
            </h2>
            <p
              className="text-sm text-gray-500 mt-1"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {client.invoices} {t('clientFiles.invoicesCount')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OutlineButton icon={RefreshCw}>{t('dashboard.refresh')}</OutlineButton>
          <OutlineButton icon={Download} trailing={ChevronDown}>
            {t('dashboard.export')}
          </OutlineButton>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy rounded-sm cursor-not-allowed opacity-90"
            style={{ fontFamily: "'Inter', sans-serif", backgroundColor: GOLD }}
          >
            <Upload className="w-4 h-4" />
            {t('dashboard.uploadInvoice')}
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile label={t('clientDetail.stat.invoices')} value={String(client.invoices)} />
        <StatTile
          label={t('clientDetail.stat.credit')}
          value={`KWD ${client.credit}`}
          valueClass="text-green-700"
        />
        <StatTile
          label={t('clientDetail.stat.debit')}
          value={`KWD ${client.debit}`}
          valueClass="text-red-600"
        />
        <StatTile
          label={t('clientDetail.stat.net')}
          value={`KWD ${client.net}`}
          valueClass={netValueClass}
          valueStyle={netValueStyle}
        />
      </div>

      {/* Tabs — 7-tab layout matching the real authenticated dashboard:
          Invoices | Income Statement | Balance Sheet | Cash Flows |
          Equity | Notes | Generate XBRL */}
      <div
        role="tablist"
        className="flex flex-wrap items-center gap-1 border-b border-navy/15 overflow-x-auto"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {(
          [
            { key: 'invoices', label: t('xbrl.tabs.invoices') || 'Invoices', Icon: FolderOpen },
            { key: 'income', label: t('fs.tab.income'), Icon: FileBarChart2 },
            { key: 'balance', label: t('fs.tab.balance'), Icon: FileBarChart2 },
            { key: 'cashflows', label: t('fs.tab.cashflows'), Icon: FileBarChart2 },
            { key: 'equity', label: t('fs.tab.equity'), Icon: FileBarChart2 },
            { key: 'notes', label: t('fs.tab.notes'), Icon: FileText },
            { key: 'xbrl', label: t('fs.tab.generate'), Icon: FileDown },
          ] as { key: FsTabKey; label: string; Icon: React.ComponentType<{ className?: string }> }[]
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => setActiveTab(key)}
            className={[
              'inline-flex items-center gap-2 px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap',
              activeTab === key
                ? 'border-navy text-navy'
                : 'border-transparent text-gray-500 hover:text-navy',
            ].join(' ')}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'invoices' && (
        <>
          {/* Upload zone */}
          <div className="border-2 border-dashed border-navy/20 bg-white/60 p-8 flex flex-col items-center justify-center text-center">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center mb-3"
              style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
            >
              <Upload className="w-6 h-6" style={{ color: GOLD }} />
            </div>
            <p
              className="text-navy font-bold"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('clientDetail.dropTitleFallback')}
            </p>
            <p
              className="text-sm text-gray-500 mt-1"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('clientDetail.dropSubtitle')}
            </p>
          </div>

          {/* Search bar */}
          <SearchInput placeholder={t('clientDetail.searchPlaceholder')} />

          {/* Invoice table */}
          <InvoiceTable rows={client.rows} onRowClick={onOpenInvoice} />
        </>
      )}

      {activeTab !== 'invoices' && activeTab !== 'xbrl' && (
        <FinancialStatementsDemoView
          clientId={client.id}
          activeStatement={activeTab}
        />
      )}

      {activeTab === 'xbrl' && (
        <XbrlExportDemoView client={client} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// FinancialStatementsDemoView — renders one of the 5 IFRS statement tabs
// (Income / Balance / Cash Flows / Equity / Notes) for a demo client. Each
// tab shows: an upload zone with "Choose file" + "Extract with AI" buttons,
// the form fields (read-only inputs styled like the real dashboard), and —
// after the user clicks "Extract with AI" — a 2s spinner followed by a
// success banner. For the Gulf Star income statement, the simulation
// animates 3 specific extracted values into the empty fields.
// ---------------------------------------------------------------------------
type StatementSlug = 'income' | 'balance' | 'cashflows' | 'equity' | 'notes';

interface StatementFieldDef {
  key: string;
  label: string;
  textarea?: boolean;
}

const INCOME_FIELDS: StatementFieldDef[] = [
  { key: 'revenue', label: 'Revenue (KWD)' },
  { key: 'costOfSales', label: 'Cost of Sales (KWD)' },
  { key: 'distributionCosts', label: 'Distribution Costs (KWD)' },
  { key: 'administrativeExpenses', label: 'Administrative Expenses (KWD)' },
  { key: 'otherOperatingExpenses', label: 'Other Operating Expenses (KWD)' },
  { key: 'financeIncome', label: 'Finance Income (KWD)' },
  { key: 'financeCosts', label: 'Finance Costs (KWD)' },
  { key: 'incomeTaxExpense', label: 'Income Tax Expense (KWD)' },
];

const BALANCE_FIELDS: StatementFieldDef[] = [
  { key: 'cash', label: 'Cash & Cash Equivalents (KWD)' },
  { key: 'tradeReceivables', label: 'Trade Receivables (KWD)' },
  { key: 'inventories', label: 'Inventories (KWD)' },
  { key: 'ppe', label: 'Property, Plant & Equipment (KWD)' },
  { key: 'intangibleAssets', label: 'Intangible Assets (KWD)' },
  { key: 'tradePayables', label: 'Trade Payables (KWD)' },
  { key: 'shortTermBorrowings', label: 'Short-Term Borrowings (KWD)' },
  { key: 'longTermBorrowings', label: 'Long-Term Borrowings (KWD)' },
  { key: 'issuedCapital', label: 'Issued Capital (KWD)' },
  { key: 'retainedEarnings', label: 'Retained Earnings (KWD)' },
];

const CASHFLOWS_FIELDS: StatementFieldDef[] = [
  { key: 'cashReceiptsFromCustomers', label: 'Cash Receipts from Customers (KWD)' },
  { key: 'cashPaidToSuppliers', label: 'Cash Paid to Suppliers (KWD)' },
  { key: 'cashPaidToEmployees', label: 'Cash Paid to Employees (KWD)' },
  { key: 'interestPaid', label: 'Interest Paid (KWD)' },
  { key: 'incomeTaxesPaid', label: 'Income Taxes Paid (KWD)' },
  { key: 'purchaseOfPpe', label: 'Purchase of PPE (KWD)' },
  { key: 'proceedsFromBorrowings', label: 'Proceeds from Borrowings (KWD)' },
  { key: 'repaymentsOfBorrowings', label: 'Repayments of Borrowings (KWD)' },
  { key: 'dividendsPaid', label: 'Dividends Paid (KWD)' },
];

const EQUITY_FIELDS: StatementFieldDef[] = [
  { key: 'openingShareCapital', label: 'Opening Share Capital (KWD)' },
  { key: 'openingRetainedEarnings', label: 'Opening Retained Earnings (KWD)' },
  { key: 'openingOtherReserves', label: 'Opening Other Reserves (KWD)' },
  { key: 'shareIssuance', label: 'Share Issuance During Year (KWD)' },
  { key: 'dividendsDeclared', label: 'Dividends Declared (KWD)' },
];

const NOTES_FIELDS: StatementFieldDef[] = [
  { key: 'basisOfPreparation', label: 'Basis of Preparation', textarea: true },
  {
    key: 'significantAccountingPolicies',
    label: 'Significant Accounting Policies',
    textarea: true,
  },
  {
    key: 'relatedPartyTransactions',
    label: 'Related Party Transactions',
    textarea: true,
  },
  {
    key: 'contingenciesAndCommitments',
    label: 'Contingencies & Commitments',
    textarea: true,
  },
  { key: 'subsequentEvents', label: 'Subsequent Events', textarea: true },
];

const STATEMENT_FIELDS: Record<StatementSlug, StatementFieldDef[]> = {
  income: INCOME_FIELDS,
  balance: BALANCE_FIELDS,
  cashflows: CASHFLOWS_FIELDS,
  equity: EQUITY_FIELDS,
  notes: NOTES_FIELDS,
};

const STATEMENT_TITLE: Record<StatementSlug, string> = {
  income: 'Income Statement',
  balance: 'Balance Sheet',
  cashflows: 'Statement of Cash Flows',
  equity: 'Statement of Changes in Equity',
  notes: 'Notes to the Financial Statements',
};

const STATEMENT_SUBTITLE: Record<StatementSlug, string> = {
  income:
    'IFRS-compliant Profit & Loss for the reporting period (all values in KWD).',
  balance:
    'Statement of Financial Position at the reporting date (all values in KWD).',
  cashflows:
    'Operating, investing, and financing cash flows for the period (all values in KWD).',
  equity:
    'Movements in shareholder equity components during the reporting period.',
  notes:
    'Mandatory disclosures under IFRS. Pre-filled boilerplate may be edited.',
};

function FinancialStatementsDemoView({
  clientId,
  activeStatement,
}: {
  clientId: string;
  activeStatement: StatementSlug;
}) {
  // Local in-memory copy of this client's full statements object so the
  // AI-extraction simulation can append fields without mutating module state.
  const [statements, setStatements] = useState<DemoClientStatements>(() => {
    const src = DEMO_STATEMENTS[clientId] ?? DEMO_STATEMENTS.c1;
    return JSON.parse(JSON.stringify(src)) as DemoClientStatements;
  });

  // Reset whenever the user opens a different client file or switches tabs
  // back/forth (we want the simulation to be reproducible).
  useEffect(() => {
    const src = DEMO_STATEMENTS[clientId] ?? DEMO_STATEMENTS.c1;
    setStatements(JSON.parse(JSON.stringify(src)) as DemoClientStatements);
  }, [clientId]);

  const fields = STATEMENT_FIELDS[activeStatement];
  const values = statements[activeStatement] as unknown as Record<
    string,
    string
  >;

  // Track which fields were just populated by the AI extraction so we can
  // render an amber confidence dot + a subtle highlight on them.
  const [extractedKeys, setExtractedKeys] = useState<Set<string>>(new Set());
  const [extracting, setExtracting] = useState(false);
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);

  // The spec calls out a specific simulation: only the Gulf Star (c2) +
  // income statement combination produces visible animated extractions for
  // distributionCosts (280.000), financeIncome (45.000), financeCosts
  // (120.000). Other tabs still show the full UX (spinner + banner) but
  // don't change any field values.
  const extractionPlan: { key: string; value: string }[] = useMemo(() => {
    if (clientId === 'c2' && activeStatement === 'income') {
      return [
        { key: 'distributionCosts', value: '280.000' },
        { key: 'financeIncome', value: '45.000' },
        { key: 'financeCosts', value: '120.000' },
      ];
    }
    return [];
  }, [clientId, activeStatement]);

  const handleExtract = () => {
    if (extracting) return;
    setShowSuccessBanner(false);
    setExtracting(true);
    setExtractedKeys(new Set());

    // 2-second simulated AI processing delay.
    window.setTimeout(() => {
      setExtracting(false);
      // Animate each extracted value in sequence at ~350ms intervals.
      extractionPlan.forEach((step, idx) => {
        window.setTimeout(() => {
          setStatements((prev) => {
            const next: DemoClientStatements = JSON.parse(
              JSON.stringify(prev)
            );
            (next.income as unknown as Record<string, string>)[step.key] =
              step.value;
            return next;
          });
          setExtractedKeys((prev) => {
            const ns = new Set(prev);
            ns.add(step.key);
            return ns;
          });
        }, idx * 350);
      });
      // Show banner after all animations finish.
      const total = Math.max(extractionPlan.length, 1) * 350 + 200;
      window.setTimeout(() => setShowSuccessBanner(true), total);
    }, 2000);
  };

  return (
    <div className="space-y-5">
      <div>
        <h3
          className="text-xl font-bold text-navy"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {STATEMENT_TITLE[activeStatement]}
        </h3>
        <p
          className="text-sm text-gray-500 mt-1"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {STATEMENT_SUBTITLE[activeStatement]}
        </p>
      </div>

      {/* AI Extract upload zone */}
      <div
        className="bg-white p-5 premium-shadow flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 flex items-center justify-center rounded-sm flex-shrink-0"
            style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
          >
            <Upload className="w-5 h-5" style={{ color: GOLD }} />
          </div>
          <div>
            <p
              className="text-navy font-bold text-sm"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              Upload a {STATEMENT_TITLE[activeStatement]} document
            </p>
            <p
              className="text-xs text-gray-500 mt-0.5"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              PDF or XLSX up to 10MB. AI will extract values into the form
              below.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-semibold text-navy !bg-transparent border border-navy/30 rounded-sm cursor-not-allowed opacity-80"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Choose file
          </button>
          <button
            type="button"
            onClick={handleExtract}
            disabled={extracting}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-bold text-navy rounded-sm disabled:cursor-wait"
            style={{ fontFamily: "'Inter', sans-serif", backgroundColor: GOLD }}
          >
            {extracting ? (
              <>
                <span
                  className="inline-block w-3.5 h-3.5 border-2 border-navy/30 border-t-navy rounded-full animate-spin"
                  aria-hidden
                />
                Extracting...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Extract with AI
              </>
            )}
          </button>
        </div>
      </div>

      {/* Success banner */}
      {showSuccessBanner && (
        <div
          className="flex items-start gap-3 p-4 rounded-sm"
          style={{
            backgroundColor: '#DCFCE7',
            border: '1px solid #86EFAC',
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <CheckCircle2
            className="w-5 h-5 flex-shrink-0 mt-0.5"
            style={{ color: '#166534' }}
          />
          <div className="text-sm" style={{ color: '#166534' }}>
            <strong>AI extracted 8 fields successfully.</strong> 2 fields need
            review. 1 field could not be mapped.
          </div>
        </div>
      )}

      {/* Form fields — read-only display matching the real dashboard look */}
      <div
        className="bg-white p-6 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div
          className={
            activeStatement === 'notes'
              ? 'grid grid-cols-1 gap-4'
              : 'grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4'
          }
        >
          {fields.map((f) => {
            const value = values[f.key] ?? '';
            const isExtracted = extractedKeys.has(f.key);
            return (
              <div key={f.key}>
                <label
                  className="block text-[11px] uppercase tracking-wide text-gray-500 font-semibold mb-1.5"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {f.label}
                    {isExtracted && (
                      <span
                        title="AI-extracted — please review"
                        className="inline-block w-2 h-2 rounded-full"
                        style={{ backgroundColor: '#f59e0b' }}
                      />
                    )}
                  </span>
                </label>
                {f.textarea ? (
                  <textarea
                    readOnly
                    value={value}
                    rows={3}
                    className="w-full rounded-sm text-sm text-navy outline-none resize-none"
                    style={{
                      padding: '10px 14px',
                      border: `1px solid ${isExtracted ? '#f59e0b' : 'rgba(27,42,74,0.2)'}`,
                      backgroundColor: isExtracted ? '#FFFBEB' : '#FFFFFF',
                      fontFamily: "'Inter', sans-serif",
                    }}
                  />
                ) : (
                  <input
                    type="text"
                    readOnly
                    value={value}
                    placeholder="—"
                    className="w-full rounded-sm text-sm text-navy outline-none font-mono"
                    dir="ltr"
                    style={{
                      padding: '10px 14px',
                      border: `1px solid ${isExtracted ? '#f59e0b' : 'rgba(27,42,74,0.2)'}`,
                      backgroundColor: isExtracted ? '#FFFBEB' : '#FFFFFF',
                      fontFamily: "'Inter', sans-serif",
                      unicodeBidi: 'isolate',
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// XBRL Export — demo-mode panel. Mirrors the production XbrlExport
// component in the dashboard, but uses static sample data and session-only
// submission history (no network calls). The MOCI/IFRS toggle, reporting
// period dropdown, pre-export validation checklist, and inline XML preview
// are intentionally omitted per demo spec.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Per-client demo data for the 5 IFRS Financial Statements.
// Used by FinancialStatementsDemoView to render Income Statement, Balance
// Sheet, Cash Flows, Equity, and Notes tabs. Strings are kept as KWD-style
// formatted text (e.g. "2,340.500"); empty string means "not entered".
// ---------------------------------------------------------------------------
interface DemoIncomeStatement {
  revenue: string;
  costOfSales: string;
  distributionCosts: string;
  administrativeExpenses: string;
  otherOperatingExpenses: string;
  financeIncome: string;
  financeCosts: string;
  incomeTaxExpense: string;
}

interface DemoBalanceSheet {
  cash: string;
  tradeReceivables: string;
  inventories: string;
  ppe: string;
  intangibleAssets: string;
  tradePayables: string;
  shortTermBorrowings: string;
  longTermBorrowings: string;
  issuedCapital: string;
  retainedEarnings: string;
}

interface DemoCashFlows {
  cashReceiptsFromCustomers: string;
  cashPaidToSuppliers: string;
  cashPaidToEmployees: string;
  interestPaid: string;
  incomeTaxesPaid: string;
  purchaseOfPpe: string;
  proceedsFromBorrowings: string;
  repaymentsOfBorrowings: string;
  dividendsPaid: string;
}

interface DemoEquity {
  openingShareCapital: string;
  openingRetainedEarnings: string;
  openingOtherReserves: string;
  shareIssuance: string;
  dividendsDeclared: string;
}

interface DemoNotes {
  basisOfPreparation: string;
  significantAccountingPolicies: string;
  relatedPartyTransactions: string;
  contingenciesAndCommitments: string;
  subsequentEvents: string;
}

interface DemoClientStatements {
  income: DemoIncomeStatement;
  balance: DemoBalanceSheet;
  cashflows: DemoCashFlows;
  equity: DemoEquity;
  notes: DemoNotes;
}

const EMPTY_INCOME: DemoIncomeStatement = {
  revenue: '',
  costOfSales: '',
  distributionCosts: '',
  administrativeExpenses: '',
  otherOperatingExpenses: '',
  financeIncome: '',
  financeCosts: '',
  incomeTaxExpense: '',
};
const EMPTY_BALANCE: DemoBalanceSheet = {
  cash: '',
  tradeReceivables: '',
  inventories: '',
  ppe: '',
  intangibleAssets: '',
  tradePayables: '',
  shortTermBorrowings: '',
  longTermBorrowings: '',
  issuedCapital: '',
  retainedEarnings: '',
};
const EMPTY_CASHFLOWS: DemoCashFlows = {
  cashReceiptsFromCustomers: '',
  cashPaidToSuppliers: '',
  cashPaidToEmployees: '',
  interestPaid: '',
  incomeTaxesPaid: '',
  purchaseOfPpe: '',
  proceedsFromBorrowings: '',
  repaymentsOfBorrowings: '',
  dividendsPaid: '',
};
const EMPTY_EQUITY: DemoEquity = {
  openingShareCapital: '',
  openingRetainedEarnings: '',
  openingOtherReserves: '',
  shareIssuance: '',
  dividendsDeclared: '',
};
const EMPTY_NOTES: DemoNotes = {
  basisOfPreparation: '',
  significantAccountingPolicies: '',
  relatedPartyTransactions: '',
  contingenciesAndCommitments: '',
  subsequentEvents: '',
};

const DEMO_STATEMENTS: Record<string, DemoClientStatements> = {
  // Al Saqr — most complete (FS score 85/100, QAYD READY)
  c1: {
    income: {
      revenue: '2,340.500',
      costOfSales: '890.250',
      distributionCosts: '',
      administrativeExpenses: '180.000',
      otherOperatingExpenses: '',
      financeIncome: '',
      financeCosts: '45.000',
      incomeTaxExpense: '0.000',
    },
    balance: {
      cash: '450.000',
      tradeReceivables: '1,200.000',
      inventories: '380.000',
      ppe: '2,100.000',
      intangibleAssets: '',
      tradePayables: '620.000',
      shortTermBorrowings: '',
      longTermBorrowings: '',
      issuedCapital: '1,500.000',
      retainedEarnings: '2,010.250',
    },
    cashflows: {
      cashReceiptsFromCustomers: '2,100.000',
      cashPaidToSuppliers: '-750.000',
      cashPaidToEmployees: '',
      interestPaid: '',
      incomeTaxesPaid: '',
      purchaseOfPpe: '-320.000',
      proceedsFromBorrowings: '',
      repaymentsOfBorrowings: '',
      dividendsPaid: '',
    },
    equity: {
      openingShareCapital: '1,500.000',
      openingRetainedEarnings: '560.000',
      openingOtherReserves: '',
      shareIssuance: '',
      dividendsDeclared: '',
    },
    notes: {
      basisOfPreparation:
        'The financial statements have been prepared in accordance with IFRS as issued by the IASB and applicable Kuwait MOCI requirements.',
      significantAccountingPolicies:
        'The financial statements are prepared on the historical cost basis. Revenue is recognised when control of goods or services is transferred to the customer in accordance with IFRS 15.',
      relatedPartyTransactions:
        "The company transacts with related parties in the ordinary course of business on arm's length terms.",
      contingenciesAndCommitments: '',
      subsequentEvents: '',
    },
  },
  // Gulf Star — partially complete (FS score 55/100, In Progress)
  c2: {
    income: {
      revenue: '5,120.000',
      costOfSales: '1,875.000',
      distributionCosts: '',
      administrativeExpenses: '420.000',
      otherOperatingExpenses: '',
      financeIncome: '',
      financeCosts: '',
      incomeTaxExpense: '',
    },
    balance: {
      cash: '890.000',
      tradeReceivables: '2,100.000',
      inventories: '',
      ppe: '4,500.000',
      intangibleAssets: '',
      tradePayables: '1,200.000',
      shortTermBorrowings: '',
      longTermBorrowings: '',
      issuedCapital: '3,000.000',
      retainedEarnings: '',
    },
    cashflows: { ...EMPTY_CASHFLOWS },
    equity: {
      openingShareCapital: '3,000.000',
      openingRetainedEarnings: '',
      openingOtherReserves: '',
      shareIssuance: '',
      dividendsDeclared: '',
    },
    notes: {
      basisOfPreparation:
        'The financial statements have been prepared in accordance with IFRS as issued by the IASB and applicable Kuwait MOCI requirements.',
      significantAccountingPolicies: '',
      relatedPartyTransactions: '',
      contingenciesAndCommitments: '',
      subsequentEvents: '',
    },
  },
  // Bayan — minimal (FS score 15/100, Not Started)
  c3: {
    income: {
      revenue: '780.500',
      costOfSales: '780.500',
      distributionCosts: '',
      administrativeExpenses: '',
      otherOperatingExpenses: '',
      financeIncome: '',
      financeCosts: '',
      incomeTaxExpense: '',
    },
    balance: { ...EMPTY_BALANCE },
    cashflows: { ...EMPTY_CASHFLOWS },
    equity: { ...EMPTY_EQUITY },
    notes: { ...EMPTY_NOTES },
  },
};

// Per-client FS readiness score (0–100) shown in the Generate XBRL sub-tab.
// Mirrors XBRL_READINESS_BY_CLIENT.readiness_score so the per-client file
// score and the firm-wide stat card stay in sync.
const DEMO_FS_SCORE: Record<string, number> = { c1: 85, c2: 55, c3: 15 };

/** Per-client-file demo defaults for the Entity Information form. */
const DEMO_ENTITY_DEFAULTS: Record<
  string,
  {
    commercialRegistrationNumber: string;
    auditFirmName: string;
    auditorName: string;
    fiscalYearStartDate: string;
    fiscalYearEndDate: string;
  }
> = {
  c1: {
    commercialRegistrationNumber: '54672/2019',
    auditFirmName: 'Al-Kuwait Audit Partners',
    auditorName: 'Fahad Al-Mutairi',
    fiscalYearStartDate: '2026-01-01',
    fiscalYearEndDate: '2026-12-31',
  },
  c2: {
    commercialRegistrationNumber: '89214/2017',
    auditFirmName: 'Deloitte & Touche (M.E.)',
    auditorName: 'Noura Al-Sabah',
    fiscalYearStartDate: '2026-01-01',
    fiscalYearEndDate: '2026-12-31',
  },
  c3: {
    commercialRegistrationNumber: '31058/2020',
    auditFirmName: 'BDO Al Nisf & Partners',
    auditorName: 'Khaled Al-Otaibi',
    fiscalYearStartDate: '2026-01-01',
    fiscalYearEndDate: '2026-12-31',
  },
};

/**
 * Classify a demo invoice category string into one of the canonical XBRL
 * buckets. Kept local to the demo page — the production component has its
 * own implementation in `@/lib/xbrlExport`.
 */
function demoClassifyCategory(
  raw: string
):
  | 'professionalServices'
  | 'construction'
  | 'wholesaleTrade'
  | 'foodAndBeverage'
  | 'logistics'
  | 'other' {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('professional')) return 'professionalServices';
  if (lower.includes('construction')) return 'construction';
  if (lower.includes('wholesale')) return 'wholesaleTrade';
  if (lower.includes('food') || lower.includes('beverage'))
    return 'foodAndBeverage';
  if (lower.includes('logistics') || lower.includes('transport'))
    return 'logistics';
  return 'other';
}

/**
 * Distribute the client file's total debit (expenses) across demo invoice
 * categories using a deterministic share of the row count. This lets the
 * IFRS Taxonomy Mapping table show non-zero values for each bucket the
 * demo client actually has invoices in.
 */
function buildDemoSummary(client: DemoClientCard) {
  const totalRevenue = Number(client.credit.replace(/,/g, '')) || 0;
  const totalExpenses = Number(client.debit.replace(/,/g, '')) || 0;

  const categories = {
    professionalServices: 0,
    construction: 0,
    wholesaleTrade: 0,
    foodAndBeverage: 0,
    logistics: 0,
    other: 0,
  };

  if (client.rows.length > 0 && totalExpenses > 0) {
    const perInvoice = totalExpenses / client.rows.length;
    for (const row of client.rows) {
      const bucket = demoClassifyCategory(row.category);
      categories[bucket] += perInvoice;
    }
  }

  return {
    totalRevenue,
    totalExpenses,
    grossProfit: totalRevenue - totalExpenses,
    invoiceCount: client.invoices,
    categories,
  };
}

function formatKwd3Demo(value: number): string {
  if (!Number.isFinite(value)) return '0.000';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
}

interface DemoXbrlEntityInfo {
  reportingEntityName: string;
  commercialRegistrationNumber: string;
  auditFirmName: string;
  auditorName: string;
  fiscalYearStartDate: string;
  fiscalYearEndDate: string;
  accountingStandard: string;
  reportingCurrency: string;
}

interface DemoXbrlSubmission {
  id: string;
  filename: string;
  fiscal_year_start: string | null;
  fiscal_year_end: string | null;
  readiness_score: number;
  generated_at: string;
  xml: string;
}

function XbrlExportDemoView({ client }: { client: DemoClientCard }) {
  const { t } = useI18n();
  const defaults =
    DEMO_ENTITY_DEFAULTS[client.id] ?? DEMO_ENTITY_DEFAULTS.c1;

  const [info, setInfo] = useState<DemoXbrlEntityInfo>({
    reportingEntityName: client.name,
    commercialRegistrationNumber: defaults.commercialRegistrationNumber,
    auditFirmName: defaults.auditFirmName,
    auditorName: defaults.auditorName,
    fiscalYearStartDate: defaults.fiscalYearStartDate,
    fiscalYearEndDate: defaults.fiscalYearEndDate,
    accountingStandard: 'IFRS',
    reportingCurrency: 'KWD',
  });

  // Reset the form fields whenever the user opens a different client file.
  useEffect(() => {
    const d = DEMO_ENTITY_DEFAULTS[client.id] ?? DEMO_ENTITY_DEFAULTS.c1;
    setInfo({
      reportingEntityName: client.name,
      commercialRegistrationNumber: d.commercialRegistrationNumber,
      auditFirmName: d.auditFirmName,
      auditorName: d.auditorName,
      fiscalYearStartDate: d.fiscalYearStartDate,
      fiscalYearEndDate: d.fiscalYearEndDate,
      accountingStandard: 'IFRS',
      reportingCurrency: 'KWD',
    });
    setHistory([]);
  }, [client.id, client.name]);

  const [howOpen, setHowOpen] = useState(false);
  const [history, setHistory] = useState<DemoXbrlSubmission[]>([]);

  const summary = useMemo(() => buildDemoSummary(client), [client]);

  // 10-point readiness checklist — same criteria as the production component.
  const checklist: { key: string; labelKey: string; ok: boolean }[] = useMemo(
    () => [
      {
        key: 'entityName',
        labelKey: 'xbrl.check.entityName',
        ok: info.reportingEntityName.trim().length > 0,
      },
      {
        key: 'crNumber',
        labelKey: 'xbrl.check.crNumber',
        ok: info.commercialRegistrationNumber.trim().length > 0,
      },
      {
        key: 'fiscalStart',
        labelKey: 'xbrl.check.fiscalStart',
        ok: info.fiscalYearStartDate.trim().length > 0,
      },
      {
        key: 'fiscalEnd',
        labelKey: 'xbrl.check.fiscalEnd',
        ok: info.fiscalYearEndDate.trim().length > 0,
      },
      {
        key: 'standard',
        labelKey: 'xbrl.check.standard',
        ok: info.accountingStandard === 'IFRS',
      },
      {
        key: 'revenue',
        labelKey: 'xbrl.check.revenue',
        ok: summary.totalRevenue > 0,
      },
      {
        key: 'expenses',
        labelKey: 'xbrl.check.expenses',
        ok: summary.totalExpenses > 0,
      },
      {
        key: 'currency',
        labelKey: 'xbrl.check.currency',
        ok: info.reportingCurrency === 'KWD',
      },
      {
        key: 'auditorName',
        labelKey: 'xbrl.check.auditorName',
        ok: info.auditorName.trim().length > 0,
      },
      {
        key: 'auditFirm',
        labelKey: 'xbrl.check.auditFirm',
        ok: info.auditFirmName.trim().length > 0,
      },
    ],
    [info, summary]
  );

  const readinessScore = checklist.filter((c) => c.ok).length;
  const canGenerate = readinessScore >= 7;

  const leftChecklist = checklist.slice(0, 5);
  const rightChecklist = checklist.slice(5);

  const readinessPill =
    readinessScore === 10
      ? {
          label: t('xbrl.ready.ready'),
          bg: '#DCFCE7',
          color: '#166534',
          border: '#86EFAC',
        }
      : readinessScore >= 7
        ? {
            label: t('xbrl.ready.almost'),
            bg: '#FEF3C7',
            color: '#92400E',
            border: '#FCD34D',
          }
        : {
            label: t('xbrl.ready.notReady'),
            bg: '#FEE2E2',
            color: '#991B1B',
            border: '#FCA5A5',
          };

  const mappingRows: {
    financialItem: string;
    source: string;
    xbrlTag: string;
    value: number;
  }[] = [
    {
      financialItem: t('xbrl.map.revenue'),
      source: t('xbrl.map.source.credit'),
      xbrlTag: 'ifrs-full:Revenue',
      value: summary.totalRevenue,
    },
    {
      financialItem: t('xbrl.map.costOfSales'),
      source: t('xbrl.map.source.debit'),
      xbrlTag: 'ifrs-full:CostOfSales',
      value: summary.totalExpenses,
    },
    {
      financialItem: t('xbrl.map.grossProfit'),
      source: t('xbrl.map.source.net'),
      xbrlTag: 'ifrs-full:GrossProfit',
      value: summary.grossProfit,
    },
    {
      financialItem: t('xbrl.map.professional'),
      source: t('xbrl.map.source.professional'),
      xbrlTag: 'ifrs-full:ProfessionalFeesExpense',
      value: summary.categories.professionalServices,
    },
    {
      financialItem: t('xbrl.map.construction'),
      source: t('xbrl.map.source.construction'),
      xbrlTag: 'ifrs-full:OtherExpenseByNature',
      value: summary.categories.construction,
    },
    {
      financialItem: t('xbrl.map.wholesale'),
      source: t('xbrl.map.source.wholesale'),
      xbrlTag: 'ifrs-full:CostOfMerchandiseSold',
      value: summary.categories.wholesaleTrade,
    },
    {
      financialItem: t('xbrl.map.food'),
      source: t('xbrl.map.source.food'),
      xbrlTag: 'ifrs-full:OtherExpenseByNature',
      value: summary.categories.foodAndBeverage,
    },
    {
      financialItem: t('xbrl.map.logistics'),
      source: t('xbrl.map.source.logistics'),
      xbrlTag: 'ifrs-full:OtherExpenseByNature',
      value: summary.categories.logistics,
    },
    {
      financialItem: t('xbrl.map.other'),
      source: t('xbrl.map.source.other'),
      xbrlTag: 'ifrs-full:OtherExpenses',
      value: summary.categories.other,
    },
  ];

  const handleFieldChange = <K extends keyof DemoXbrlEntityInfo>(
    key: K,
    value: DemoXbrlEntityInfo[K]
  ) => {
    setInfo((prev) => ({ ...prev, [key]: value }));
  };

  const handleGenerate = () => {
    if (!canGenerate) return;
    const safeName = (info.reportingEntityName || 'Entity')
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9\-_]/g, '')
      .replace(/_+/g, '_');
    const fye = info.fiscalYearEndDate || 'FYE';
    // Version number is incremented per (client file, fiscal year) pair.
    // In the demo this is a single in-memory client, so we count existing
    // history rows that share the same fiscal_year_end.
    const existingCount = history.filter(
      (row) => row.fiscal_year_end === (info.fiscalYearEndDate || null)
    ).length;
    const version = existingCount + 1;
    const filename = `${safeName}_XBRL_${fye}_v${version}.xml`;
    // Build a complete IFRS XBRL instance document. The demo dashboard does
    // not collect a full 5-statement payload, so we reuse the canonical
    // Al Saqr sample which already exercises every section.
    const { xml } = buildSampleXbrl();
    // Log the submission to the in-memory history. We do NOT auto-download —
    // users download manually by clicking the Download button in the row.
    const entry: DemoXbrlSubmission = {
      id: `${Date.now()}`,
      filename,
      fiscal_year_start: info.fiscalYearStartDate || null,
      fiscal_year_end: info.fiscalYearEndDate || null,
      readiness_score: readinessScore,
      generated_at: new Date().toISOString(),
      xml,
    };
    setHistory((prev) => [entry, ...prev]);
  };

  /** Re-download a previously generated submission from the history table. */
  const handleDownloadHistory = (row: DemoXbrlSubmission) => {
    downloadXbrlFile(row.filename, row.xml);
  };

  /** Remove a submission from the in-memory history after confirmation. */
  const handleDeleteHistory = (row: DemoXbrlSubmission) => {
    const confirmed = window.confirm(t('xbrl.history.deleteConfirm'));
    if (!confirmed) return;
    setHistory((prev) => prev.filter((r) => r.id !== row.id));
  };

  return (
    <div className="space-y-6">
      {/* ENTITY INFORMATION */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div className="flex items-center justify-between mb-5">
          <h2
            className="text-2xl font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {t('xbrl.entity.heading')}
          </h2>
          {readinessScore === 10 ? (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor: '#DCFCE7',
                color: '#166534',
                border: '1px solid #86EFAC',
                fontFamily: "'Inter', sans-serif",
              }}
            >
              <Check className="w-3.5 h-3.5" />
              {t('xbrl.qaydReady')}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor: '#FEF3C7',
                color: '#92400E',
                border: '1px solid #FCD34D',
                fontFamily: "'Inter', sans-serif",
              }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {t('xbrl.qaydPending')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
          <DemoXbrlField
            label={t('xbrl.entity.name')}
            value={info.reportingEntityName}
            onChange={(v) => handleFieldChange('reportingEntityName', v)}
          />
          <DemoXbrlField
            label={t('xbrl.entity.auditFirm')}
            value={info.auditFirmName}
            onChange={(v) => handleFieldChange('auditFirmName', v)}
          />
          <DemoXbrlField
            label={t('xbrl.entity.cr')}
            value={info.commercialRegistrationNumber}
            onChange={(v) =>
              handleFieldChange('commercialRegistrationNumber', v)
            }
          />
          <DemoXbrlField
            label={t('xbrl.entity.auditor')}
            value={info.auditorName}
            onChange={(v) => handleFieldChange('auditorName', v)}
          />
          <DemoXbrlField
            label={t('xbrl.entity.fiscalStart')}
            type="date"
            value={info.fiscalYearStartDate}
            onChange={(v) => handleFieldChange('fiscalYearStartDate', v)}
          />
          <DemoXbrlField
            label={t('xbrl.entity.fiscalEnd')}
            type="date"
            value={info.fiscalYearEndDate}
            onChange={(v) => handleFieldChange('fiscalYearEndDate', v)}
          />
          <DemoXbrlField
            label={t('xbrl.entity.standard')}
            value={info.accountingStandard}
            onChange={() => void 0}
            locked
          />
          <DemoXbrlField
            label={t('xbrl.entity.currency')}
            value={info.reportingCurrency}
            onChange={() => void 0}
            locked
          />
        </div>
      </section>

      {/* FINANCIAL SUMMARY */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <DemoStatCard
          label={t('xbrl.summary.totalRevenue')}
          value={`KWD ${formatKwd3Demo(summary.totalRevenue)}`}
          color="#2D7A4F"
        />
        <DemoStatCard
          label={t('xbrl.summary.totalExpenses')}
          value={`KWD ${formatKwd3Demo(summary.totalExpenses)}`}
          color="#8B2E2E"
        />
        <DemoStatCard
          label={t('xbrl.summary.grossProfit')}
          value={`KWD ${formatKwd3Demo(Math.abs(summary.grossProfit))}`}
          color={summary.grossProfit >= 0 ? '#2D7A4F' : '#8B2E2E'}
        />
        <DemoStatCard
          label={t('xbrl.summary.invoiceCount')}
          value={String(summary.invoiceCount)}
          color={NAVY}
        />
      </section>

      {/* IFRS TAXONOMY MAPPING */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <h2
          className="text-2xl font-bold text-navy mb-1"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {t('xbrl.map.heading')}
        </h2>
        <p
          className="text-sm text-gray-500 mb-5"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {t('xbrl.map.subtitle')}
        </p>

        <div className="overflow-x-auto">
          <table
            className="w-full text-sm"
            style={{ borderCollapse: 'collapse' }}
          >
            <thead>
              <tr style={{ backgroundColor: NAVY }}>
                <th
                  className="font-semibold text-white text-start px-4 py-3"
                  style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                >
                  {t('xbrl.map.col.item')}
                </th>
                <th
                  className="font-semibold text-white text-start px-4 py-3"
                  style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                >
                  {t('xbrl.map.col.source')}
                </th>
                <th
                  className="font-semibold text-white text-start px-4 py-3"
                  style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                >
                  {t('xbrl.map.col.tag')}
                </th>
                <th
                  className="font-semibold text-white text-end px-4 py-3"
                  style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                >
                  {t('xbrl.map.col.value')}
                </th>
              </tr>
            </thead>
            <tbody>
              {mappingRows.map((row, idx) => (
                <tr
                  key={`${row.xbrlTag}-${idx}`}
                  style={{
                    borderBottom: '1px solid rgba(27,42,74,0.08)',
                    backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#FAFAF7',
                  }}
                >
                  <td
                    className="px-4 py-3 font-semibold text-navy"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {row.financialItem}
                  </td>
                  <td
                    className="px-4 py-3 text-gray-600"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {row.source}
                  </td>
                  <td
                    className="px-4 py-3 font-mono text-xs text-navy/80"
                    dir="ltr"
                    style={{ unicodeBidi: 'isolate' }}
                  >
                    {row.xbrlTag}
                  </td>
                  <td
                    className="px-4 py-3 font-mono font-semibold text-navy text-end"
                    dir="ltr"
                    style={{ unicodeBidi: 'isolate' }}
                  >
                    KWD {formatKwd3Demo(row.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p
          className="text-xs text-gray-500 mt-4 leading-relaxed italic"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {t('xbrl.taxonomyFootnote')}
        </p>
      </section>

      {/* READINESS CHECK */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <h2
          className="text-2xl font-bold text-navy mb-5"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          {t('xbrl.ready.heading')}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
          <ul className="space-y-2.5">
            {leftChecklist.map((item) => (
              <DemoChecklistRow
                key={item.key}
                label={t(item.labelKey)}
                ok={item.ok}
              />
            ))}
          </ul>
          <ul className="space-y-2.5">
            {rightChecklist.map((item) => (
              <DemoChecklistRow
                key={item.key}
                label={t(item.labelKey)}
                ok={item.ok}
              />
            ))}
          </ul>
        </div>

        <div className="mt-6 pt-5 border-t border-navy/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span
              className="font-bold text-navy text-4xl"
              dir="ltr"
              style={{
                unicodeBidi: 'isolate',
                fontFamily: "'Playfair Display', serif",
              }}
            >
              {readinessScore}/10
            </span>
            <span
              className="text-sm text-gray-500"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('xbrl.ready.scoreLabel')}
            </span>
          </div>
          <span
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full font-semibold text-sm self-start sm:self-auto"
            style={{
              backgroundColor: readinessPill.bg,
              color: readinessPill.color,
              border: `1px solid ${readinessPill.border}`,
              fontFamily: "'Inter', sans-serif",
            }}
          >
            {readinessScore === 10 ? (
              <Check className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            {readinessPill.label}
          </span>
        </div>
      </section>

      {/* ACTION BUTTONS */}
      <section className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={!canGenerate}
          title={!canGenerate ? t('xbrl.btn.generateTooltip') : undefined}
          className="inline-flex items-center gap-2 px-6 py-3 font-bold text-sm rounded-sm transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:hover:scale-100"
          style={{
            backgroundColor: canGenerate ? GOLD : '#E5E7EB',
            color: canGenerate ? NAVY : '#9CA3AF',
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <FileDown className="w-4 h-4" />
          {t('xbrl.btn.generate')}
        </button>
        <button
          type="button"
          className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-sm rounded-sm transition-all hover:bg-navy/5"
          style={{
            backgroundColor: 'transparent',
            color: NAVY,
            border: `1.5px solid ${NAVY}`,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <Download className="w-4 h-4" />
          {t('xbrl.btn.sample')}
        </button>
        <a
          href="https://qayd.moci.gov.kw"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-sm rounded-sm transition-all hover:bg-navy/5"
          style={{
            backgroundColor: 'transparent',
            color: NAVY,
            border: `1.5px solid ${NAVY}`,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <ExternalLink className="w-4 h-4" />
          {t('xbrl.btn.portal')}
        </a>
      </section>

      {/* SUBMISSION HISTORY */}
      <section
        className="bg-white p-7 premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <History className="w-5 h-5 text-navy" />
          <h2
            className="text-2xl font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {t('xbrl.history.heading')}
          </h2>
        </div>
        <p
          className="text-sm text-gray-500 mb-5"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {t('xbrl.history.subtitle')}
        </p>

        {history.length === 0 ? (
          <p
            className="text-sm text-navy/70 py-6 text-center"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('xbrl.history.empty')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-sm"
              style={{ borderCollapse: 'collapse' }}
            >
              <thead>
                <tr style={{ backgroundColor: NAVY }}>
                  <th
                    className="font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('xbrl.history.col.filename')}
                  </th>
                  <th
                    className="font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('xbrl.history.col.period')}
                  </th>
                  <th
                    className="font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('xbrl.history.col.score')}
                  </th>
                  <th
                    className="font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('xbrl.history.col.generated')}
                  </th>
                  <th
                    className="font-semibold text-white text-start px-4 py-3"
                    style={{ fontSize: 13, fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('xbrl.history.col.actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.map((row, idx) => {
                  const start = row.fiscal_year_start;
                  const end = row.fiscal_year_end;
                  const period =
                    start && end
                      ? `${start} → ${end}`
                      : start || end || t('xbrl.history.periodMissing');
                  const generated = row.generated_at
                    ? new Date(row.generated_at).toLocaleString()
                    : t('xbrl.history.periodMissing');
                  return (
                    <tr
                      key={row.id}
                      style={{
                        borderBottom: '1px solid rgba(27,42,74,0.08)',
                        backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#FAFAF7',
                      }}
                    >
                      <td
                        className="px-4 py-3 font-mono text-xs text-navy"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {row.filename}
                      </td>
                      <td
                        className="px-4 py-3 text-gray-700"
                        dir="ltr"
                        style={{
                          unicodeBidi: 'isolate',
                          fontFamily: "'Inter', sans-serif",
                        }}
                      >
                        {period}
                      </td>
                      <td
                        className="px-4 py-3 font-mono font-semibold text-navy"
                        dir="ltr"
                        style={{ unicodeBidi: 'isolate' }}
                      >
                        {row.readiness_score}/10
                      </td>
                      <td
                        className="px-4 py-3 text-gray-700"
                        dir="ltr"
                        style={{
                          unicodeBidi: 'isolate',
                          fontFamily: "'Inter', sans-serif",
                        }}
                      >
                        {generated}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadHistory(row)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm transition-all hover:bg-navy/5"
                            style={{
                              backgroundColor: 'transparent',
                              color: NAVY,
                              border: `1px solid ${NAVY}`,
                              fontFamily: "'Inter', sans-serif",
                            }}
                            title={t('xbrl.history.col.download')}
                          >
                            <Download className="w-3.5 h-3.5" />
                            {t('xbrl.history.col.download')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistory(row)}
                            className="inline-flex items-center justify-center p-1.5 rounded-sm transition-all hover:bg-red-50"
                            style={{
                              backgroundColor: 'transparent',
                              color: '#B91C1C',
                              border: '1px solid rgba(185, 28, 28, 0.5)',
                            }}
                            title={t('xbrl.history.col.delete')}
                            aria-label={t('xbrl.history.col.delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* HOW TO SUBMIT — collapsible */}
      <section
        className="bg-white premium-shadow"
        style={{ border: '1px solid rgba(27,42,74,0.08)' }}
      >
        <button
          type="button"
          onClick={() => setHowOpen((v) => !v)}
          className="w-full flex items-center justify-between px-7 py-5 text-start"
          aria-expanded={howOpen}
        >
          <span
            className="text-lg font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            {t('xbrl.how.heading')}
          </span>
          {howOpen ? (
            <ChevronUp className="w-5 h-5 text-navy" />
          ) : (
            <ChevronDown className="w-5 h-5 text-navy" />
          )}
        </button>
        {howOpen && (
          <div className="px-7 pb-6 pt-0 space-y-4 border-t border-navy/10">
            <div className="pt-5 space-y-4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-start gap-4">
                  <span
                    className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm"
                    style={{
                      backgroundColor: GOLD,
                      color: NAVY,
                      fontFamily: "'Playfair Display', serif",
                    }}
                    dir="ltr"
                  >
                    {n}
                  </span>
                  <p
                    className="text-navy/90 text-[15px] leading-relaxed pt-1"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {t(`xbrl.how.step${n}`)}
                  </p>
                </div>
              ))}
            </div>
            <p
              className="text-xs text-gray-500 leading-relaxed pt-3 border-t border-navy/10"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('xbrl.how.note')}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function DemoXbrlField({
  label,
  value,
  onChange,
  type = 'text',
  locked = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'date';
  locked?: boolean;
}) {
  return (
    <label className="block">
      <span
        className="block text-xs font-semibold text-navy/70 uppercase tracking-wider mb-1.5"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {label}
      </span>
      <input
        type={type}
        value={value}
        readOnly={locked}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-sm text-sm text-navy outline-none transition-colors"
        style={{
          padding: '10px 14px',
          border: '1px solid rgba(27,42,74,0.2)',
          backgroundColor: locked ? '#F3F4F6' : '#FFFFFF',
          cursor: locked ? 'not-allowed' : 'text',
          fontFamily: "'Inter', sans-serif",
        }}
        onFocus={(e) => {
          if (!locked) e.currentTarget.style.borderColor = GOLD;
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = 'rgba(27,42,74,0.2)';
        }}
      />
    </label>
  );
}

function DemoStatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div
      className="bg-white p-4 premium-shadow"
      style={{ border: '1px solid rgba(27,42,74,0.08)' }}
    >
      <div
        className="text-xs text-gray-500 uppercase tracking-wider"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {label}
      </div>
      <div
        className="font-bold text-xl mt-1 break-words"
        style={{
          color,
          fontFamily: "'Playfair Display', serif",
        }}
        dir="ltr"
      >
        {value}
      </div>
    </div>
  );
}

function DemoChecklistRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <li className="flex items-start gap-3">
      {ok ? (
        <span
          className="flex-shrink-0 w-5 h-5 rounded-sm flex items-center justify-center mt-0.5"
          style={{ backgroundColor: '#DCFCE7' }}
        >
          <Check className="w-3.5 h-3.5" style={{ color: '#166534' }} />
        </span>
      ) : (
        <span
          className="flex-shrink-0 w-5 h-5 rounded-sm flex items-center justify-center mt-0.5"
          style={{ backgroundColor: '#FEF3C7' }}
        >
          <AlertTriangle className="w-3.5 h-3.5" style={{ color: '#92400E' }} />
        </span>
      )}
      <span
        className="text-sm"
        style={{
          color: ok ? NAVY : '#92400E',
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {label}
      </span>
    </li>
  );
}

function StatTile({
  label,
  value,
  valueClass,
  valueStyle,
}: {
  label: string;
  value: string;
  valueClass?: string;
  valueStyle?: React.CSSProperties;
}) {
  return (
    <div className="bg-white p-5 premium-shadow">
      <div
        className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {label}
      </div>
      <div
        className={`text-xl font-bold mt-1 ${valueClass ?? 'text-navy'}`}
        style={{ fontFamily: "'Inter', sans-serif", ...(valueStyle ?? {}) }}
      >
        {value}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared subcomponents
// ---------------------------------------------------------------------------
function OutlineButton({
  children,
  icon: Icon,
  trailing: Trailing,
}: {
  children: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  trailing?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy !bg-transparent border border-navy/30 hover:border-navy rounded-sm"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {Icon ? <Icon className="w-4 h-4" /> : null}
      {children}
      {Trailing ? <Trailing className="w-4 h-4" /> : null}
    </button>
  );
}

function SearchInput({ placeholder }: { placeholder: string }) {
  return (
    <div className="relative mb-4 max-w-xl">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
      <input
        type="text"
        readOnly
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-navy/15 rounded-sm focus:outline-none"
        style={{ fontFamily: "'Inter', sans-serif" }}
      />
    </div>
  );
}

function InvoiceTable({
  rows,
  onRowClick,
}: {
  rows: InvoiceRow[];
  onRowClick?: (invoice: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="bg-white premium-shadow overflow-x-auto">
      <table className="w-full text-sm" style={{ fontFamily: "'Inter', sans-serif" }}>
        <thead>
          <tr style={{ backgroundColor: NAVY }}>
            {[
              t('table.vendor'),
              t('table.invoiceNumber'),
              t('table.date'),
              t('table.category'),
              t('table.confidenceCheck'),
              t('table.mociCompliance'),
              t('table.status'),
              t('table.actions'),
            ].map((h) => (
              <th
                key={h}
                className="text-left text-xs font-semibold text-white uppercase tracking-wide px-4 py-3 whitespace-nowrap"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const clickable = !!onRowClick;
            return (
              <tr
                key={r.invoice}
                className={[
                  'border-b border-navy/5 last:border-0 transition-colors',
                  clickable ? 'cursor-pointer hover:bg-navy/5' : '',
                ].join(' ')}
                onClick={() => {
                  if (onRowClick) onRowClick(r.invoice);
                }}
              >
                <td className="px-4 py-3 text-navy font-medium whitespace-nowrap">
                  {r.vendor}
                </td>
                <td className="px-4 py-3 text-navy font-mono whitespace-nowrap">
                  {r.invoice}
                </td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                  {r.date}
                </td>
                <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                  {r.category}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <Badge tone={r.confidence.tone}>{r.confidence.label}</Badge>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <Badge tone={r.moci.tone}>{r.moci.label}</Badge>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={[
                      'inline-flex items-center px-2.5 py-1 text-xs font-semibold border rounded-full',
                      r.status === 'completed'
                        ? 'border-green-500 text-green-700'
                        : 'border-amber-500 text-amber-700',
                    ].join(' ')}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="p-1.5 rounded-sm hover:bg-navy/5 text-navy"
                      onClick={() => {
                        if (onRowClick) onRowClick(r.invoice);
                      }}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      className="p-1.5 rounded-sm hover:bg-navy/5 text-navy"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      className="p-1.5 rounded-sm hover:bg-red-50 text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Invoice Detail View — drill-down from a row click in any invoice table.
// Mirrors the production invoice detail screen: header + 4 stat cards +
// editable-looking extracted fields on the left, confidence-check breakdown
// and MOCI compliance checklist on the right, line items table below.
// ---------------------------------------------------------------------------
function InvoiceDetailView({
  detail,
  onBack,
}: {
  detail: InvoiceDetail;
  onBack: () => void;
}) {
  const { row } = detail;
  const confidenceTone = row.confidence.tone;
  const confidenceClass =
    confidenceTone === 'green' ? 'text-green-700' : 'text-amber-700';
  return (
    <div className="space-y-6">
      {/* Sticky top action bar: Back (left) + Refresh / Export (right) */}
      <div
        className="sticky top-0 z-40 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-white border-b border-[#E5E7EB] flex items-center justify-between gap-4"
        style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Invoices
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <OutlineButton icon={Edit}>Edit</OutlineButton>
          <OutlineButton icon={Eye}>View Original</OutlineButton>
          <OutlineButton icon={RefreshCw}>Re-Extract</OutlineButton>
          <OutlineButton icon={Download} trailing={ChevronDown}>
            Export
          </OutlineButton>
        </div>
      </div>

      {/* Header: folder icon + vendor + invoice number */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 flex items-center justify-center rounded-sm flex-shrink-0"
            style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
          >
            <FolderOpen className="w-6 h-6" style={{ color: GOLD }} />
          </div>
          <div>
            <h2
              className="text-2xl sm:text-3xl font-bold text-navy"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {row.vendor}
            </h2>
            <p
              className="text-sm text-gray-500 mt-1 font-mono"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {row.invoice}
            </p>
          </div>
        </div>
      </div>

      {/* 4 stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Confidence Score"
          value={row.confidence.label}
          valueClass={confidenceClass}
        />
        <StatTile label="MOCI Score" value={row.moci.label} />
        <div className="bg-white p-5 premium-shadow">
          <div
            className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Status
          </div>
          <div className="mt-1">
            <span
              className={[
                'inline-flex items-center px-2.5 py-1 text-xs font-semibold border rounded-full',
                row.status === 'completed'
                  ? 'border-green-500 text-green-700'
                  : 'border-amber-500 text-amber-700',
              ].join(' ')}
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {row.status}
            </span>
          </div>
        </div>
        <StatTile label="Invoice Date" value={row.date} />
      </div>

      {/* Two-column panel: Extracted Fields (left) + Confidence & MOCI (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Extracted Fields */}
        <div className="bg-white p-6 premium-shadow">
          <h3
            className="text-base font-bold text-navy mb-4"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Extracted Fields
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ExtractedField label="Vendor Name" value={row.vendor} />
            <ExtractedField label="Buyer Name" value={detail.buyer} />
            <ExtractedField label="Invoice Number" value={row.invoice} />
            <ExtractedField label="Invoice Date" value={row.date} />
            <ExtractedField label="Payment Terms" value={detail.paymentTerms} />
            <ExtractedField label="Total Amount (KWD)" value={detail.amount} />
            <ExtractedField label="Category" value={row.category} />
            <ExtractedField label="CR Number" value={detail.crNumber} />
          </div>
        </div>

        {/* Right: Confidence + MOCI */}
        <div className="space-y-4">
          <div className="bg-white p-6 premium-shadow">
            <h3
              className="text-base font-bold text-navy mb-4"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Confidence Check
            </h3>
            <div className="space-y-3">
              {detail.confidenceBreakdown.map((c) => (
                <ConfidenceRow key={c.label} item={c} />
              ))}
            </div>
          </div>

          <div className="bg-white p-6 premium-shadow">
            <h3
              className="text-base font-bold text-navy mb-4"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              MOCI Compliance
            </h3>
            <ul
              className="grid grid-cols-1 gap-2"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {detail.mociChecklist.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center gap-2 text-[13px]"
                >
                  {item.tone === 'green' ? (
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-green-100">
                      <CheckCircle2 className="w-3 h-3 text-green-600" />
                    </span>
                  ) : item.tone === 'amber' ? (
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-amber-100">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center justify-center w-4 h-4 rounded-sm"
                      style={{ backgroundColor: 'rgba(139,46,46,0.15)' }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: WEAK_RED }}
                      />
                    </span>
                  )}
                  <span className="text-gray-700">{item.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Line Items table */}
      <div className="bg-white premium-shadow p-6">
        <h3
          className="text-base font-bold text-navy mb-4"
          style={{ fontFamily: "'Playfair Display', serif" }}
        >
          Line Items
        </h3>
        <div className="overflow-x-auto">
          <table
            className="w-full text-sm"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <thead>
              <tr style={{ backgroundColor: NAVY }}>
                {['Description', 'Qty', 'Unit Price (KWD)', 'Total (KWD)'].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left text-xs font-semibold text-white uppercase tracking-wide px-4 py-3 whitespace-nowrap"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {detail.lineItems.map((li, i) => (
                <tr
                  key={`${li.description}-${i}`}
                  className="border-b border-navy/5 last:border-0"
                >
                  <td className="px-4 py-3 text-navy font-medium">
                    {li.description}
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-mono whitespace-nowrap">
                    {li.qty}
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-mono whitespace-nowrap">
                    {li.unitPrice}
                  </td>
                  <td className="px-4 py-3 text-navy font-mono font-semibold whitespace-nowrap">
                    {li.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ExtractedField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <label
        className="block text-[11px] uppercase tracking-wide text-gray-500 font-semibold mb-1"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {label}
      </label>
      <div
        className="w-full px-3 py-2 text-sm text-navy rounded-sm border border-navy/10"
        style={{
          fontFamily: "'Inter', sans-serif",
          backgroundColor: '#F3F4F6',
        }}
      >
        {value}
      </div>
    </div>
  );
}

function ConfidenceRow({ item }: { item: ConfidenceBreakdownItem }) {
  const barColor =
    item.tone === 'green'
      ? '#16a34a'
      : item.tone === 'amber'
        ? '#f59e0b'
        : WEAK_RED;
  const labelColor =
    item.tone === 'green'
      ? 'text-green-700'
      : item.tone === 'amber'
        ? 'text-amber-700'
        : '';
  const labelStyle =
    item.tone === 'red' ? { color: WEAK_RED } : undefined;
  return (
    <div style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className="flex items-center justify-between text-[12px] mb-1">
        <span className="text-navy font-medium">{item.label}</span>
        <span className={`font-semibold ${labelColor}`} style={labelStyle}>
          {item.level} {item.pct}%
        </span>
      </div>
      <div className="h-1.5 w-full bg-navy/10 rounded-sm overflow-hidden">
        <div
          className="h-full rounded-sm"
          style={{
            width: `${item.pct}%`,
            backgroundColor: barColor,
            transition: 'width 300ms ease-out',
          }}
        />
      </div>
    </div>
  );
}

function Badge({
  tone,
  children,
}: {
  tone: BadgeTone;
  children: React.ReactNode;
}) {
  if (tone === 'red') {
    return (
      <span
        className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-sm text-white"
        style={{
          fontFamily: "'Inter', sans-serif",
          backgroundColor: WEAK_RED,
        }}
      >
        {children}
      </span>
    );
  }
  const cls =
    tone === 'green'
      ? 'bg-green-100 text-green-700'
      : 'bg-amber-100 text-amber-700';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-sm ${cls}`}
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Firm Admin View
// ---------------------------------------------------------------------------
function FirmAdminView() {
  const { t } = useI18n();
  const [range, setRange] = useState<RangeKey>('monthly');
  const [reportsOpen, setReportsOpen] = useState(false);
  const [xbrlDetailOpen, setXbrlDetailOpen] = useState(false);

  const perfValues = TEAM_PERF_BY_RANGE[range];
  const complianceValues = COMPLIANCE_BY_RANGE[range];
  const { yMax: perfYMax, ticks: perfTicks } = PERF_Y_MAX_BY_RANGE[range];

  const complianceColor = (score: number) =>
    score >= 8 ? '#16a34a' : score >= 5 ? '#f59e0b' : WEAK_RED;

  // XBRL readiness color: ≥80 green (ready), 50–79 amber (in progress),
  // <50 grey (not started). Spec: Bayan at 15/100 should render grey,
  // not red.
  const readinessColor = (pct: number) =>
    pct >= 80 ? '#16a34a' : pct >= 50 ? '#f59e0b' : '#9CA3AF';

  return (
    <div className="space-y-8">
      {/* Top bar */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h2
            className="text-3xl font-bold text-navy"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Firm Admin Dashboard
          </h2>
          <p
            className="text-sm text-gray-500 mt-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Firm-wide filing readiness and team management
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setReportsOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy !bg-transparent border border-navy/30 hover:border-navy rounded-sm"
              style={{ fontFamily: "'Inter', sans-serif" }}
              aria-haspopup="menu"
              aria-expanded={reportsOpen}
            >
              <FileBarChart className="w-4 h-4" />
              Reports
              <ChevronDown className="w-4 h-4" />
            </button>
            {reportsOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-white premium-shadow border border-navy/10 rounded-sm z-20"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setReportsOpen(false)}
                  className="w-full text-left px-4 py-2.5 text-sm text-navy hover:bg-navy/5 flex items-center gap-2"
                >
                  <Shield className="w-4 h-4 text-gold" />
                  MOCI Compliance Report
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setReportsOpen(false)}
                  className="w-full text-left px-4 py-2.5 text-sm text-navy hover:bg-navy/5 flex items-center gap-2 border-t border-navy/5"
                >
                  <FileDown className="w-4 h-4 text-gold" />
                  XBRL Readiness Report
                </button>
              </div>
            )}
          </div>
          <OutlineButton icon={Settings}>Firm Settings</OutlineButton>
          <OutlineButton icon={RefreshCw}>Refresh</OutlineButton>
        </div>
      </div>

      {/* Stats grid — 5 supervisory KPIs. The XBRL Readiness card is
          clickable and opens a firm-wide readiness breakdown modal. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {FIRM_STATS.map((s) => {
          // Any of the 3 readiness-related cards should open the XBRL
          // readiness breakdown modal; only the pure user-count card
          // ('Active Users This Month') is non-interactive.
          const isXbrlCard =
            s.label === 'Total Client Files' ||
            s.label === 'Ready for Filing' ||
            s.label === 'Not Ready Yet';
          const handleClick = isXbrlCard
            ? () => setXbrlDetailOpen(true)
            : undefined;
          return (
            <div
              key={s.label}
              role={isXbrlCard ? 'button' : undefined}
              tabIndex={isXbrlCard ? 0 : undefined}
              aria-label={
                isXbrlCard ? 'Open XBRL readiness breakdown' : undefined
              }
              onClick={handleClick}
              onKeyDown={
                handleClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleClick();
                      }
                    }
                  : undefined
              }
              className={`bg-white p-5 premium-shadow ${
                isXbrlCard
                  ? 'cursor-pointer transition-shadow hover:bg-gold/5 focus:outline-none focus:ring-2 focus:ring-gold/40'
                  : ''
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div
                  className="w-9 h-9 flex items-center justify-center rounded-sm"
                  style={{ backgroundColor: 'rgba(27,42,74,0.06)' }}
                >
                  <s.icon className="w-5 h-5 text-navy" />
                </div>
              </div>
              <div
                className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {s.label}
              </div>
              <div
                className="text-2xl font-bold text-navy mt-1"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {s.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Team Performance */}
      <div className="bg-white premium-shadow p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 flex items-center justify-center rounded-sm"
              style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
            >
              <BarChart3 className="w-5 h-5" style={{ color: GOLD }} />
            </div>
            <div>
              <h3
                className="text-lg font-bold text-navy"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Team Performance
              </h3>
              <p
                className="text-sm text-gray-500 mt-0.5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Invoices processed per team member this month
              </p>
            </div>
          </div>
          <RangeToggle value={range} onChange={setRange} />
        </div>

        <BarChart
          data={TEAM_NAMES.map((name, i) => ({
            name,
            value: perfValues[i],
            color: NAVY,
            gradient: `linear-gradient(180deg, ${NAVY} 0%, #2D4477 100%)`,
          }))}
          yMax={perfYMax}
          ticks={perfTicks}
          formatValue={(v) => String(v)}
          animationKey={`perf-${range}`}
        />
      </div>

      {/* MOCI Compliance by Member */}
      <div className="bg-white premium-shadow p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 flex items-center justify-center rounded-sm"
              style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
            >
              <Shield className="w-5 h-5" style={{ color: GOLD }} />
            </div>
            <div>
              <h3
                className="text-lg font-bold text-navy"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                MOCI Compliance by Member
              </h3>
              <p
                className="text-sm text-gray-500 mt-0.5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Average MOCI score per team member this month (0–10 scale)
              </p>
            </div>
          </div>
          <RangeToggle value={range} onChange={setRange} />
        </div>

        {/* Legend */}
        <div
          className="flex flex-wrap items-center gap-4 text-xs mb-4"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          <span className="inline-flex items-center gap-1.5 text-green-700">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-green-600" />
            ≥8 Strong
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500" />
            5–7.9 Moderate
          </span>
          <span
            className="inline-flex items-center gap-1.5"
            style={{ color: WEAK_RED }}
          >
            <span
              className="inline-block w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: WEAK_RED }}
            />
            &lt;5 Weak
          </span>
        </div>

        <BarChart
          data={TEAM_NAMES.map((name, i) => ({
            name,
            value: complianceValues[i],
            color: complianceColor(complianceValues[i]),
          }))}
          yMax={10}
          ticks={[0, 2, 4, 6, 8, 10]}
          formatValue={(v) => v.toFixed(1)}
          animationKey={`moci-${range}`}
        />
      </div>

      {/* XBRL Readiness by Client */}
      <div className="bg-white premium-shadow p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 flex items-center justify-center rounded-sm"
              style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
            >
              <FileDown className="w-5 h-5" style={{ color: GOLD }} />
            </div>
            <div>
              <h3
                className="text-lg font-bold text-navy"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                XBRL Readiness by Client File
              </h3>
              <p
                className="text-sm text-gray-500 mt-0.5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                Financial-statements completeness per client file (out of 100)
              </p>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div
          className="flex flex-wrap items-center gap-4 text-xs mb-4"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          <span className="inline-flex items-center gap-1.5 text-green-700">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-green-600" />
            ≥80 QAYD Ready
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500" />
            50–79 In Progress
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-gray-500"
          >
            <span
              className="inline-block w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: '#9CA3AF' }}
            />
            &lt;50 Not Started
          </span>
        </div>

        <BarChart
          data={XBRL_READINESS_BY_CLIENT.map((c) => ({
            name: c.client_name,
            value: c.readiness_score,
            color: readinessColor(c.readiness_score),
          }))}
          yMax={100}
          ticks={[0, 25, 50, 75, 100]}
          formatValue={(v) => `${v}/100`}
          animationKey="xbrl-readiness-by-client"
        />
      </div>

      {/* Team Management */}
      <div className="bg-white premium-shadow p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
          <div className="flex items-start gap-3">
            <div
              className="w-9 h-9 flex items-center justify-center rounded-sm"
              style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
            >
              <Users className="w-5 h-5" style={{ color: GOLD }} />
            </div>
            <div>
              <h3
                className="text-lg font-bold text-navy"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                Team Management
              </h3>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy rounded-sm"
            style={{
              fontFamily: "'Inter', sans-serif",
              backgroundColor: GOLD,
            }}
          >
            {t('firmAdmin.team.invite')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table
            className="w-full text-sm"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            <thead>
              <tr style={{ backgroundColor: NAVY }}>
                {[
                  t('team.col.name'),
                  t('team.col.email'),
                  t('team.col.role'),
                  t('team.col.usage'),
                  t('team.col.avgCompliance'),
                  t('team.col.lastLogin'),
                  t('team.col.actions'),
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left text-xs font-semibold text-white uppercase tracking-wide px-4 py-3 whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TEAM_MEMBERS.map((m) => (
                <tr
                  key={m.email}
                  className="border-b border-navy/5 last:border-0"
                >
                  <td className="px-4 py-3 text-navy font-medium whitespace-nowrap">
                    {m.name}
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                    {m.email}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {m.role === 'admin' ? (
                      <span
                        className="inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-full"
                        style={{
                          backgroundColor: GOLD,
                          color: NAVY,
                          fontFamily: "'Inter', sans-serif",
                        }}
                      >
                        admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 text-xs font-semibold border border-navy/30 text-navy rounded-full">
                        member
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap min-w-[180px]">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-navy/10 rounded-sm overflow-hidden min-w-[80px]">
                        <div
                          className="h-full rounded-sm"
                          style={{
                            width: `${m.usagePct}%`,
                            backgroundColor: GOLD,
                          }}
                        />
                      </div>
                      <span className="text-xs text-navy font-mono whitespace-nowrap">
                        {m.usage}/500 {m.usagePct}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge tone={m.complianceTone}>{m.compliance}</Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                    {m.lastLogin}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="px-3 py-1 text-xs font-semibold text-navy !bg-transparent border border-navy/30 hover:border-navy rounded-sm"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-sm"
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* XBRL Readiness Breakdown Modal (demo-static) — mirrors the real
          /api/v1/firm-admin/xbrl-readiness-detail response. Opened by
          clicking the "XBRL Readiness This Month" stat card. */}
      {xbrlDetailOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="XBRL Readiness Breakdown"
        >
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setXbrlDetailOpen(false)}
          />
          <div className="relative bg-white w-full sm:max-w-3xl max-h-[85vh] overflow-y-auto premium-shadow">
            <div className="px-6 py-5 border-b border-navy/10 flex items-start justify-between gap-4">
              <div>
                <h3
                  className="text-xl font-bold text-navy flex items-center gap-2"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  <FileDown className="w-5 h-5" style={{ color: GOLD }} />
                  XBRL Readiness Breakdown
                </h3>
                <p
                  className="text-sm text-gray-500 mt-1"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Per-client financial-statements completeness. Client files
                  scoring ≥ 80/100 are considered QAYD-ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setXbrlDetailOpen(false)}
                className="text-navy/60 hover:text-navy text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <div className="px-6 py-5 space-y-6">
              {/* Firm-wide summary strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-navy/5 p-4">
                  <div
                    className="text-xs text-gray-500"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Ready Clients
                  </div>
                  <div
                    className="text-2xl font-bold text-navy mt-1"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {XBRL_READINESS_TOTAL.ready_clients}
                  </div>
                </div>
                <div className="bg-navy/5 p-4">
                  <div
                    className="text-xs text-gray-500"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    Total Clients
                  </div>
                  <div
                    className="text-2xl font-bold text-navy mt-1"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {XBRL_READINESS_TOTAL.total_clients}
                  </div>
                </div>
              </div>

              {/* By Client — readiness score, status, per-statement breakdown */}
              <div>
                <h4
                  className="text-sm font-bold text-navy mb-2"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  By Client
                </h4>
                <div className="border border-navy/10 overflow-hidden">
                  <table
                    className="w-full text-sm"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <thead className="bg-navy/5 text-navy">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">
                          Client
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          FS Score
                        </th>
                        <th className="text-left px-3 py-2 font-semibold">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {XBRL_READINESS_BY_CLIENT.map((row) => {
                        const pill =
                          row.status === 'ready'
                            ? {
                                bg: '#DCFCE7',
                                color: '#166534',
                                border: '#86EFAC',
                              }
                            : row.status === 'in_progress'
                              ? {
                                  bg: '#FEF3C7',
                                  color: '#92400E',
                                  border: '#FCD34D',
                                }
                              : {
                                  bg: '#F3F4F6',
                                  color: '#6B7280',
                                  border: '#D1D5DB',
                                };
                        return (
                          <tr
                            key={row.client_id}
                            className="border-t border-navy/10"
                          >
                            <td className="px-3 py-2 text-navy">
                              {row.client_name}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-navy">
                              {row.readiness_score}/100
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold"
                                style={{
                                  backgroundColor: pill.bg,
                                  color: pill.color,
                                  border: `1px solid ${pill.border}`,
                                }}
                              >
                                {row.status_label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Per-statement completion breakdown for each client */}
              <div>
                <h4
                  className="text-sm font-bold text-navy mb-2"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  Per-Statement Completion
                </h4>
                <div className="border border-navy/10 overflow-hidden">
                  <table
                    className="w-full text-sm"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <thead className="bg-navy/5 text-navy">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">
                          Client
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Income
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Balance
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Cash Flows
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Equity
                        </th>
                        <th className="text-right px-3 py-2 font-semibold">
                          Notes
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {XBRL_READINESS_BY_CLIENT.map((row) => {
                        const s = XBRL_READINESS_BY_STATEMENT[row.client_id];
                        const fmt = (v: number) => `${v}%`;
                        return (
                          <tr
                            key={row.client_id}
                            className="border-t border-navy/10"
                          >
                            <td className="px-3 py-2 text-navy">
                              {row.client_name}
                            </td>
                            <td className="px-3 py-2 text-right text-navy/80">
                              {fmt(s.income)}
                            </td>
                            <td className="px-3 py-2 text-right text-navy/80">
                              {fmt(s.balance)}
                            </td>
                            <td className="px-3 py-2 text-right text-navy/80">
                              {fmt(s.cashflows)}
                            </td>
                            <td className="px-3 py-2 text-right text-navy/80">
                              {fmt(s.equity)}
                            </td>
                            <td className="px-3 py-2 text-right text-navy/80">
                              {fmt(s.notes)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setXbrlDetailOpen(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-navy !bg-transparent border border-navy/30 hover:border-navy rounded-sm"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RangeToggle({
  value,
  onChange,
}: {
  value: RangeKey;
  onChange: (v: RangeKey) => void;
}) {
  const options: { key: RangeKey; label: string }[] = [
    { key: 'daily', label: 'Daily' },
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
  ];
  return (
    <div
      className="inline-flex items-center border border-navy/20 rounded-sm overflow-hidden text-xs font-semibold"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {options.map((opt, idx) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={[
              'px-3 py-1.5 transition-colors',
              idx > 0 ? 'border-l border-navy/20' : '',
              active
                ? 'text-white'
                : '!bg-transparent text-navy/60 hover:text-navy',
            ].join(' ')}
            style={active ? { backgroundColor: NAVY } : undefined}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Animated bar chart with grow-up transition on data change, rounded top
 * corners, thin bars, light-grey horizontal gridlines, value labels, and a
 * hover tooltip that shows the exact value.
 *
 * Animation strategy: bars always start at 0% height and transition to their
 * target height via a `useEffect` that runs on mount and whenever
 * `animationKey` changes. We use `requestAnimationFrame` to ensure the
 * browser paints the 0% state first, then animates to the final height with
 * a 300ms ease-out CSS transition.
 */
function BarChart({
  data,
  yMax,
  ticks,
  formatValue,
  animationKey,
}: {
  data: { name: string; value: number; color: string; gradient?: string }[];
  yMax: number;
  ticks: number[];
  formatValue: (v: number) => string;
  animationKey: string;
}) {
  const chartHeight = 240;
  const [animate, setAnimate] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const firstPaintRef = useRef(true);

  useEffect(() => {
    setAnimate(false);
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(() => setAnimate(true));
      firstPaintRef.current = false;
      return () => cancelAnimationFrame(raf2);
    });
    return () => cancelAnimationFrame(raf1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animationKey]);

  return (
    <div className="w-full" style={{ fontFamily: "'Inter', sans-serif" }}>
      <div className="flex" style={{ height: chartHeight }}>
        {/* Y axis labels */}
        <div className="w-10 flex flex-col-reverse justify-between text-[11px] text-gray-400 pr-2 py-0.5">
          {ticks.map((t) => (
            <div key={t} className="leading-none">
              {t}
            </div>
          ))}
        </div>

        {/* Plot area */}
        <div className="flex-1 relative border-b border-[#E5E7EB]">
          {/* Horizontal gridlines in light grey */}
          {ticks.slice(1).map((t) => (
            <div
              key={t}
              className="absolute left-0 right-0 pointer-events-none"
              style={{
                bottom: `${(t / yMax) * 100}%`,
                borderTop: '1px solid #E5E7EB',
              }}
            />
          ))}

          {/* Bars grid */}
          <div
            className="absolute inset-0 grid items-end px-6 pb-0"
            style={{
              gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
              columnGap: '2.75rem',
            }}
          >
            {data.map((d, i) => {
              const pct = Math.max(0, Math.min(100, (d.value / yMax) * 100));
              const targetHeight = animate ? `${pct}%` : '0%';
              const isHovered = hoverIdx === i;
              return (
                <div
                  key={d.name}
                  className="h-full flex flex-col items-center justify-end relative"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  {/* Value label above bar */}
                  <div
                    className="absolute text-[11px] font-bold text-navy whitespace-nowrap pointer-events-none"
                    style={{
                      bottom: targetHeight,
                      marginBottom: '4px',
                      transition: 'bottom 300ms ease-out',
                    }}
                  >
                    {formatValue(d.value)}
                  </div>

                  {/* Tooltip on hover */}
                  {isHovered && (
                    <div
                      className="absolute z-10 px-2.5 py-1.5 text-xs font-semibold text-white rounded-sm shadow-lg pointer-events-none whitespace-nowrap"
                      style={{
                        bottom: `calc(${targetHeight} + 28px)`,
                        backgroundColor: NAVY,
                        transition: 'bottom 300ms ease-out',
                      }}
                    >
                      {d.name}: {formatValue(d.value)}
                    </div>
                  )}

                  {/* Bar — 15% narrower than before (48px → 41px).
                      Top corners rounded to 6px; bottom corners stay square.
                      Team Performance bars use a vertical gradient
                      (top NAVY → bottom NAVY lightened 15%); MOCI bars keep
                      their solid green/amber/red color. */}
                  <div
                    className="w-full relative cursor-pointer"
                    style={{
                      height: targetHeight,
                      maxWidth: '41px',
                      background: d.gradient || d.color,
                      borderTopLeftRadius: '6px',
                      borderTopRightRadius: '6px',
                      borderBottomLeftRadius: 0,
                      borderBottomRightRadius: 0,
                      transition: 'height 300ms ease-out',
                      filter: isHovered ? 'brightness(1.15)' : 'none',
                      minHeight: animate && d.value > 0 ? 4 : 0,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* X labels aligned with bars */}
      <div className="flex mt-2">
        <div className="w-10 pr-2" />
        <div
          className="flex-1 grid px-6"
          style={{
            gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
            columnGap: '2.75rem',
          }}
        >
          {data.map((d) => (
            <div
              key={d.name}
              className="text-[11px] text-gray-600 text-center truncate"
            >
              {d.name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}