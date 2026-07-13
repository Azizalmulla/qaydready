import { useEffect, useRef, useState } from 'react';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useNavigate } from 'react-router-dom';
import {
  Upload,
  ScanSearch,
  ClipboardCheck,
  ArrowRight,
  Check,
  FileText,
  X,
  Image as ImageIcon,
  Monitor,
  Languages,
  ScanLine,
  Brain,
  Shield,
  FolderOpen,
  BarChart3,
  Download,
  ChevronDown,
  ShieldAlert,
  FileCode2,
  FileSpreadsheet,
  Layers,
  Send,
  Table,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Reveal + Counter animation primitives.
// ---------------------------------------------------------------------------
const REVEAL_EASING = 'cubic-bezier(0.16, 1, 0.30, 1)';
const REVEAL_DURATION_MS = 700;
const REVEAL_OFFSET_PX = 40;
const REVEAL_THRESHOLD = 0.1;

function Reveal({
  children,
  className = '',
  as: Tag = 'div',
  style,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  as?: keyof JSX.IntrinsicElements;
  style?: React.CSSProperties;
  delay?: number;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setVisible(true);
            io.unobserve(e.target);
          }
        });
      },
      { threshold: REVEAL_THRESHOLD }
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  const merged: React.CSSProperties = {
    transition: `opacity ${REVEAL_DURATION_MS}ms ${REVEAL_EASING}, transform ${REVEAL_DURATION_MS}ms ${REVEAL_EASING}`,
    transitionDelay: `${delay}ms`,
    opacity: visible ? 1 : 0,
    transform: visible ? 'translateY(0)' : `translateY(${REVEAL_OFFSET_PX}px)`,
    willChange: 'opacity, transform',
    ...style,
  };

  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={className} style={merged}>
      {children}
    </Tag>
  );
}

function Counter({
  to,
  duration = 2000,
  format,
}: {
  to: number;
  duration?: number;
  format: (v: number) => string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = useState(0);
  const startedRef = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && !startedRef.current) {
            startedRef.current = true;
            const start = performance.now();
            const tick = (now: number) => {
              const elapsed = now - start;
              const t = Math.min(1, elapsed / duration);
              const eased = 1 - Math.pow(1 - t, 3);
              if (t < 1) {
                setValue(to * eased);
                requestAnimationFrame(tick);
              } else {
                setValue(to);
              }
            };
            requestAnimationFrame(tick);
            io.unobserve(e.target);
          }
        });
      },
      { threshold: REVEAL_THRESHOLD }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [to, duration]);

  return (
    <span ref={ref} dir="ltr" style={{ unicodeBidi: 'isolate' }}>
      {format(value)}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Hero XBRL card — replaces the old HeroInvoiceCard. Shows the Generate XBRL
// tab preview with Readiness Summary and 5 statement progress bars.
// ---------------------------------------------------------------------------
function HeroXbrlCard() {
  const { t } = useI18n();
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setAnimated(true), 400);
    return () => window.clearTimeout(id);
  }, []);

  const statements = [
    { key: 'income', labelKey: 'heroXbrl.income', current: 9, total: 10 },
    { key: 'balance', labelKey: 'heroXbrl.balance', current: 18, total: 20 },
    { key: 'cashflows', labelKey: 'heroXbrl.cashflows', current: 10, total: 12 },
    { key: 'equity', labelKey: 'heroXbrl.equity', current: 7, total: 8 },
    { key: 'notes', labelKey: 'heroXbrl.notes', current: 5, total: 6 },
  ];

  return (
    <div className="relative">
      <div
        aria-hidden
        className="absolute inset-0 -m-16 pointer-events-none"
        style={{
          background:
            'radial-gradient(closest-side, rgba(201,168,76,0.18), rgba(201,168,76,0) 70%)',
          filter: 'blur(4px)',
        }}
      />

      <div
        className="relative rounded-2xl p-7"
        style={{
          backgroundColor: 'rgba(255,255,255,0.97)',
          border: '1px solid rgba(255,255,255,0.3)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.25)',
          minHeight: 460,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-navy/10 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center">
              <FileCode2 className="w-5 h-5 text-gold" />
            </div>
            <h3
              className="text-lg font-bold text-navy"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {t('heroXbrl.header')}
            </h3>
          </div>
          <span
            className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700 bg-green-100 px-2.5 py-1 rounded-sm uppercase tracking-wider"
            style={{ fontFamily: "'Inter', sans-serif" }}
            dir="ltr"
          >
            <Check className="w-3 h-3" />
            {t('heroXbrl.qaydReady')}
          </span>
        </div>

        {/* Readiness Summary */}
        <div
          className="rounded-lg p-4 mb-5"
          style={{ backgroundColor: '#F8F9FA' }}
        >
          <div
            className="text-[10px] uppercase tracking-wider text-navy/60 mb-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('heroXbrl.readinessLabel')}
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-4xl font-bold text-navy leading-none"
              style={{ fontFamily: "'Playfair Display', serif" }}
              dir="ltr"
            >
              85
            </span>
            <span
              className="text-lg font-semibold text-navy/50"
              style={{ fontFamily: "'Inter', sans-serif" }}
              dir="ltr"
            >
              /100
            </span>
          </div>
          <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(27,42,74,0.08)' }}>
            <div
              className="h-full rounded-full"
              style={{
                width: animated ? '85%' : '0%',
                backgroundColor: '#16A34A',
                transition: 'width 1200ms cubic-bezier(0.16, 1, 0.30, 1)',
              }}
            />
          </div>
        </div>

        {/* Five statement bars */}
        <div className="space-y-3 mb-5">
          {statements.map((s, i) => {
            const pct = (s.current / s.total) * 100;
            return (
              <div key={s.key}>
                <div
                  className="flex items-center justify-between mb-1"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  <span className="text-[12px] font-semibold text-navy">
                    {t(s.labelKey)}
                  </span>
                  <span className="text-[12px] font-mono font-semibold text-navy/70" dir="ltr">
                    {s.current}/{s.total}
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'rgba(27,42,74,0.08)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: animated ? `${pct}%` : '0%',
                      backgroundColor: '#C9A84C',
                      transition: `width 1000ms cubic-bezier(0.16, 1, 0.30, 1) ${300 + i * 120}ms`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* CTA */}
        <button
          className="w-full rounded-lg flex items-center justify-center gap-2 transition-all hover:scale-[1.01]"
          style={{
            backgroundColor: '#C9A84C',
            color: '#1B2A4A',
            fontFamily: "'Inter', sans-serif",
            fontSize: 14,
            fontWeight: 700,
            paddingTop: 12,
            paddingBottom: 12,
          }}
        >
          <FileCode2 className="w-4 h-4" />
          <span>{t('heroXbrl.button')}</span>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MOCI checklist
// ---------------------------------------------------------------------------
const MOCI_LIST_KEYS = [
  'moci.list.arabicPrimary',
  'moci.list.sellerCr',
  'moci.list.buyerCr',
  'moci.list.uniqueNumber',
  'moci.list.invoiceDate',
  'moci.list.itemized',
  'moci.list.quantity',
  'moci.list.unitPrice',
  'moci.list.lineTotal',
  'moci.list.paymentTerms',
  'moci.list.xbrlReady',
];

function MociChecklist({ baseDelay = 0 }: { baseDelay?: number }) {
  const { t } = useI18n();
  return (
    <div className="grid sm:grid-cols-2 gap-x-10 gap-y-3 max-w-3xl mx-auto">
      {MOCI_LIST_KEYS.map((key, i) => (
        <Reveal key={key} delay={baseDelay + i * 120}>
          <div className="flex items-center gap-3">
            <div
              className="w-6 h-6 flex items-center justify-center rounded-sm flex-shrink-0"
              style={{ backgroundColor: 'rgba(201,168,76,0.18)' }}
            >
              <Check className="w-3.5 h-3.5 text-gold" />
            </div>
            <span
              className="text-white/90 text-sm"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t(key)}
            </span>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

function MociMiniChecklist() {
  const { t } = useI18n();
  const items = [
    { key: 'moci.chk.arabic', ok: true },
    { key: 'moci.chk.sellerMoci', ok: true },
    { key: 'moci.chk.buyerName', ok: true },
    { key: 'moci.chk.buyerAddress', ok: true },
    { key: 'moci.chk.invoiceDate', ok: true },
    { key: 'moci.chk.itemized', ok: true },
    { key: 'moci.chk.quantity', ok: true },
    { key: 'moci.chk.pricing', ok: true },
    { key: 'moci.chk.uniqueNumber', ok: false },
    { key: 'moci.chk.delivery', ok: false },
    { key: 'moci.chk.xbrlReady', ok: true },
  ];
  return (
    <ul className="mt-4 grid grid-cols-1 gap-1.5">
      {items.map((it) => (
        <li
          key={it.key}
          className="flex items-center gap-2 text-[12px]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {it.ok ? (
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-green-100">
              <Check className="w-3 h-3 text-green-600" />
            </span>
          ) : (
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-sm bg-amber-100">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            </span>
          )}
          <span className="text-navy/70">{t(it.key)}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Main Landing Page
// ---------------------------------------------------------------------------
export default function LandingPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [contactSent, setContactSent] = useState(false);

  const handleGetStarted = () => {
    if (user) {
      navigate('/dashboard');
    } else {
      navigate('/signup');
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactSent(true);
  };

  const HEADING_DELAY = 0;
  const SUBTITLE_DELAY = 150;
  const BODY_DELAY = 300;
  const GROUP_BASE = BODY_DELAY;
  const GROUP_STEP = 120;

  const howSteps = [
    {
      icon: Upload,
      step: '01',
      title: t('how.step1Title'),
      body: t('how.step1TextFull'),
    },
    {
      icon: ScanSearch,
      step: '02',
      title: t('how.step2Title'),
      body: t('how.step2TextFull'),
    },
    {
      icon: ClipboardCheck,
      step: '03',
      title: t('how.step3Title'),
      body: t('how.step3TextFull'),
    },
    {
      icon: Send,
      step: '04',
      title: t('how.step4Title'),
      body: t('how.step4TextFull'),
    },
  ];

  const mociStats = [
    { bigKey: 'moci.bigFine', smallKey: 'moci.smallFine' },
    { bigKey: 'moci.bigAutomatic', smallKey: 'moci.smallAutomatic' },
    { bigKey: 'moci.bigRetention', smallKey: 'moci.smallRetention' },
  ];

  const genericList = [
    'builtFor.generic1',
    'builtFor.generic2',
    'builtFor.generic3',
    'builtFor.generic4',
    'builtFor.generic5',
    'builtFor.generic6',
    'builtFor.generic7',
    'builtFor.generic8',
  ];

  const iiqList = [
    'builtFor.iiq1',
    'builtFor.iiq2',
    'builtFor.iiq3',
    'builtFor.iiq4',
    'builtFor.iiq5',
    'builtFor.iiq6',
    'builtFor.iiq7',
    'builtFor.iiq8',
  ];

  const whatReadItems = [
    { icon: FileText, titleKey: 'whatRead.pdfTitle', bodyKey: 'whatRead.pdfBody' },
    { icon: ImageIcon, titleKey: 'whatRead.imageTitle', bodyKey: 'whatRead.imageBody' },
    { icon: Monitor, titleKey: 'whatRead.screenshotTitle', bodyKey: 'whatRead.screenshotBody' },
    { icon: Languages, titleKey: 'whatRead.arabicTitle', bodyKey: 'whatRead.arabicBody' },
    { icon: ScanLine, titleKey: 'whatRead.scannedTitle', bodyKey: 'whatRead.scannedBody' },
    { icon: Table, titleKey: 'whatRead.trialBalanceTitle', bodyKey: 'whatRead.trialBalanceBody' },
    { icon: FileSpreadsheet, titleKey: 'whatRead.fsTitle', bodyKey: 'whatRead.fsBody' },
  ];

  const firmsBullets = [
    'firms.bullet1',
    'firms.bullet2',
    'firms.bullet3',
    'firms.bullet4',
    'firms.bullet5',
    'firms.bullet6',
    'firms.bullet7',
    'firms.bullet8',
  ];

  return (
    <div className="min-h-screen bg-white">
      <Header />

      {/* HERO */}
      <section className="relative bg-navy overflow-hidden" style={{ minHeight: '92vh' }}>
        <div
          aria-hidden
          className="absolute pointer-events-none hidden lg:block"
          style={{
            right: '-5%',
            top: '10%',
            width: '55%',
            height: '80%',
            background:
              'radial-gradient(closest-side, rgba(201,168,76,0.10), rgba(201,168,76,0) 70%)',
          }}
        />

        <div
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center"
          style={{ minHeight: '92vh', paddingTop: 32, paddingBottom: 32 }}
        >
          <div className="grid lg:grid-cols-2 gap-16 items-center w-full">
            <div className="space-y-7">
              <Reveal delay={0}>
                <div
                  className="inline-block text-[11px] font-semibold uppercase tracking-[0.22em] text-gold"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('landing.heroLabel')}
                </div>
              </Reveal>
              <Reveal delay={HEADING_DELAY}>
                <h1
                  className="text-5xl lg:text-[64px] font-bold text-white leading-[1.05]"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {t('landing.heroHeadline1')}
                  <br />
                  {t('landing.heroHeadline2')}
                  <br />
                  <span className="text-gold">{t('landing.heroHeadline3')}</span>
                </h1>
              </Reveal>
              <Reveal delay={SUBTITLE_DELAY}>
                <p
                  className="text-[18px] text-gray-300 leading-relaxed max-w-[460px]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('landing.heroSubtext')}
                </p>
              </Reveal>
              <Reveal delay={BODY_DELAY}>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Button
                    onClick={handleGetStarted}
                    size="lg"
                    className="bg-gold text-navy font-body font-bold text-base px-8 hover:bg-gold/90 transition-all hover:scale-[1.02]"
                  >
                    {t('landing.requestDemo')}
                    <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
                  </Button>
                  <Button
                    size="lg"
                    onClick={() => navigate('/demo')}
                    className="!bg-transparent border-2 border-white text-white font-body font-bold text-base px-8 hover:!bg-white/10 transition-all hover:scale-[1.02]"
                  >
                    {t('landing.seeItInAction')}
                  </Button>
                </div>
              </Reveal>
              <Reveal delay={BODY_DELAY + 150}>
                <p
                  className="text-sm text-gray-400 pt-2"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('landing.trustLine')}
                </p>
              </Reveal>
            </div>

            <Reveal delay={BODY_DELAY}>
              <HeroXbrlCard />
            </Reveal>
          </div>
        </div>

        <div className="relative">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" style={{ paddingBottom: 24 }}>
            <div
              className="h-px w-full"
              style={{
                background:
                  'linear-gradient(90deg, rgba(201,168,76,0) 0%, rgba(201,168,76,0.7) 50%, rgba(201,168,76,0) 100%)',
              }}
            />
            <div className="flex justify-center mt-4">
              <ChevronDown
                className="w-6 h-6 text-gold"
                style={{ animation: 'iiqBounce 1.6s ease-in-out infinite' }}
              />
            </div>
          </div>
        </div>

        <style>{`
          @keyframes iiqBounce {
            0%, 100% { transform: translateY(0); opacity: 0.85; }
            50% { transform: translateY(6px); opacity: 1; }
          }
        `}</style>
      </section>

      {/* STAT STRIP */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="grid grid-cols-1 md:grid-cols-4 items-center">
            <Reveal delay={GROUP_BASE}>
              <div className="text-center px-6 py-4 md:border-r md:border-gold/40">
                <div
                  className="text-[56px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  <Counter
                    to={10000}
                    duration={2000}
                    format={(v) => `KWD ${Math.round(v).toLocaleString('en-US')}`}
                  />
                </div>
                <div
                  className="mt-3 text-sm text-gray-500"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('stat.fineLabel')}
                </div>
              </div>
            </Reveal>
            <Reveal delay={GROUP_BASE + GROUP_STEP}>
              <div className="text-center px-6 py-4 md:border-r md:border-gold/40">
                <div
                  className="text-[56px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  <Counter to={5} duration={2000} format={(v) => `${Math.round(v)}`} />
                </div>
                <div
                  className="mt-3 text-sm text-gray-500"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('stat.autoCheckLabel')}
                </div>
              </div>
            </Reveal>
            <Reveal delay={GROUP_BASE + GROUP_STEP * 2}>
              <div className="text-center px-6 py-4 md:border-r md:border-gold/40">
                <div
                  className="text-[56px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  <Counter
                    to={95}
                    duration={2000}
                    format={(v) => {
                      const n = Math.round(v);
                      return n >= 95 ? '95%+' : `${n}%`;
                    }}
                  />
                </div>
                <div
                  className="mt-3 text-sm text-gray-500"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('stat.accuracyLabel')}
                </div>
              </div>
            </Reveal>
            <Reveal delay={GROUP_BASE + GROUP_STEP * 3}>
              <div className="text-center px-6 py-4">
                <div
                  className="text-[56px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                  dir="ltr"
                >
                  {t('stat.qaydValue')}
                </div>
                <div
                  className="mt-3 text-sm text-gray-500"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('stat.qaydLabel')}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS — now 4 steps */}
      <section id="how" className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="text-center mb-14">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-navy mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('how.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-lg text-gray-500 max-w-2xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('how.subtitle')}
              </p>
            </Reveal>
          </div>

          <div className="relative">
            <div
              aria-hidden
              className="hidden md:block absolute left-[12%] right-[12%] top-[88px] border-t-2 border-dashed"
              style={{ borderColor: 'rgba(201,168,76,0.5)' }}
            />

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
              {howSteps.map((c, i) => (
                <Reveal key={c.step} delay={GROUP_BASE + i * GROUP_STEP}>
                  <div
                    className="group relative bg-white rounded-xl p-7 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-xl h-full"
                    style={{
                      border: '1px solid #E5E7EB',
                      borderLeftWidth: 3,
                      borderLeftColor: '#E5E7EB',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderLeftColor = '#C9A84C')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderLeftColor = '#E5E7EB')}
                  >
                    <div className="flex items-center gap-4 mb-4">
                      <span
                        className="text-3xl font-bold text-navy"
                        style={{ fontFamily: "'Playfair Display', serif" }}
                        dir="ltr"
                      >
                        {c.step}
                      </span>
                      <div className="w-10 h-10 rounded-sm bg-gold/10 flex items-center justify-center">
                        <c.icon className="w-5 h-5 text-gold" />
                      </div>
                    </div>
                    <h3
                      className="text-xl font-bold text-navy mb-2"
                      style={{ fontFamily: "'Playfair Display', serif" }}
                    >
                      {c.title}
                    </h3>
                    <p
                      className="leading-relaxed text-[14px]"
                      style={{ fontFamily: "'Inter', sans-serif", color: '#6B7280' }}
                    >
                      {c.body}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="text-center mb-14">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-navy mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-lg text-gray-500 max-w-2xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.subtitle')}
              </p>
            </Reveal>
          </div>

          {/* Layout:
              Row 1: ext (2 cols) + moci (1 col, spans 3 rows)
              Row 2: client + admin
              Row 3: export + dup
              Row 4: fs + xbrl + (moci continues / blank)
              All small cards share the same vertical icon → title → body pattern.
          */}
          <div
            className="grid gap-5"
            style={{
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gridAutoRows: 'minmax(220px, auto)',
              gridTemplateAreas: `
                "ext ext moci"
                "client admin moci"
                "export dup moci"
                "fs xbrl ."
              `,
            }}
          >
            <BentoCard area="ext" delay={GROUP_BASE}>
              <div className="w-11 h-11 rounded-sm bg-gold/15 flex items-center justify-center mb-5">
                <Brain className="w-6 h-6 text-gold" />
              </div>
              <h3
                className="text-2xl font-bold text-navy mb-3"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.aiExtraction')}
              </h3>
              <p
                className="text-gray-500 leading-relaxed max-w-xl mb-5"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.aiExtractionBody')}
              </p>

              <div
                className="mt-auto rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
                style={{ backgroundColor: '#F8F9FA', fontFamily: "'Inter', sans-serif" }}
              >
                {[
                  { label: t('features.previewVendor'), value: t('features.previewVendorValue') },
                  { label: t('features.previewAmount'), value: 'KWD 2,340.500', ltr: true },
                  { label: t('features.previewMoci'), value: '9/10', ltr: true },
                ].map((p, idx) => (
                  <div key={idx} className="min-w-0">
                    <div className="text-[10px] font-semibold text-navy uppercase tracking-wider">
                      {p.label}
                    </div>
                    <div
                      className="text-[13px] font-bold text-navy truncate mt-0.5"
                      dir={p.ltr ? 'ltr' : undefined}
                    >
                      {p.value}
                    </div>
                  </div>
                ))}
              </div>
            </BentoCard>

            <BentoCard area="moci" delay={GROUP_BASE + GROUP_STEP}>
              <div className="w-11 h-11 rounded-sm bg-gold/15 flex items-center justify-center mb-5">
                <Shield className="w-6 h-6 text-gold" />
              </div>
              <h3
                className="text-xl font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.mociCompliance')}
              </h3>
              <p
                className="text-gray-500 leading-relaxed text-[14px]"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.mociBody')}
              </p>
              <MociMiniChecklist />
            </BentoCard>

            <BentoCard area="client" delay={GROUP_BASE + GROUP_STEP * 2}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <FolderOpen className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.clientFiles')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.clientFilesBody')}
              </p>
            </BentoCard>

            <BentoCard area="admin" delay={GROUP_BASE + GROUP_STEP * 3}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <BarChart3 className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.firmAdmin')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.firmAdminBody')}
              </p>
            </BentoCard>

            <BentoCard area="export" delay={GROUP_BASE + GROUP_STEP * 4}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <Download className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.exportAnywhere')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.exportBody')}
              </p>
            </BentoCard>

            <BentoCard area="dup" delay={GROUP_BASE + GROUP_STEP * 5}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <ShieldAlert className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.duplicateDetection')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.duplicateDetectionBody')}
              </p>
            </BentoCard>

            {/* Financial Statements Module - normal grid cell */}
            <BentoCard area="fs" delay={GROUP_BASE + GROUP_STEP * 6}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <Layers className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.fsModule')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.fsModuleBody')}
              </p>
            </BentoCard>

            {/* Qayd XBRL Filing - normal grid cell */}
            <BentoCard area="xbrl" delay={GROUP_BASE + GROUP_STEP * 7}>
              <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                <FileCode2 className="w-5 h-5 text-gold" />
              </div>
              <h4
                className="text-lg font-bold text-navy mb-2"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('features.qaydXbrl')}
              </h4>
              <p
                className="text-gray-500 text-[14px] leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('features.qaydXbrlBody')}
              </p>
            </BentoCard>
          </div>
        </div>
      </section>

      {/* MOCI SECTION */}
      <section className="bg-navy">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="text-center mb-10">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-white mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('moci.headingLine1')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-xl text-white/85"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('moci.headingLine2')}
              </p>
            </Reveal>
          </div>

          <Reveal delay={BODY_DELAY}>
            <p
              className="text-center text-white/85 max-w-3xl mx-auto leading-relaxed mb-12"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('moci.paragraph')}
            </p>
          </Reveal>

          <div className="grid md:grid-cols-3 gap-5 max-w-5xl mx-auto mb-14 items-stretch">
            {mociStats.map((s, i) => {
              const needsLtr =
                s.bigKey === 'moci.bigFine' || s.bigKey === 'moci.bigRetention';
              return (
                <Reveal
                  key={s.bigKey}
                  delay={GROUP_BASE + i * GROUP_STEP}
                  className="h-full"
                >
                  <div
                    className="rounded-xl p-7 transition-all duration-300 hover:-translate-y-[3px] h-full flex flex-col"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
                    }}
                  >
                    <div
                      className="text-3xl lg:text-4xl font-bold text-gold mb-3"
                      style={{ fontFamily: "'Playfair Display', serif" }}
                      dir={needsLtr ? 'ltr' : undefined}
                    >
                      {t(s.bigKey)}
                    </div>
                    <p
                      className="text-sm text-white leading-relaxed"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {t(s.smallKey)}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </div>

          <MociChecklist baseDelay={GROUP_BASE} />

          <Reveal delay={GROUP_BASE + MOCI_LIST_KEYS.length * GROUP_STEP}>
            <div className="text-center mt-12">
              <Button
                onClick={() => navigate('/demo')}
                size="lg"
                className="bg-gold text-navy font-body font-bold text-base px-10 py-6 hover:bg-gold/90 transition-all hover:scale-[1.02]"
              >
                {t('moci.cta')}
                <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      {/* BUILT FOR KUWAIT COMPARISON */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="text-center mb-14">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-navy mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('builtFor.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-lg text-gray-500 max-w-3xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('builtFor.subtitle')}
              </p>
            </Reveal>
          </div>

          <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            <Reveal delay={GROUP_BASE}>
              <div
                className="rounded-2xl p-8 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-lg h-full"
                style={{ backgroundColor: '#F3F4F6' }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-9 h-9 rounded-sm bg-gray-200 flex items-center justify-center">
                    <X className="w-5 h-5 text-gray-500" />
                  </div>
                  <h3
                    className="text-xl font-bold text-gray-700"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {t('builtFor.genericTools')}
                  </h3>
                </div>
                <ul className="space-y-4">
                  {genericList.map((key, i) => (
                    <Reveal key={key} delay={GROUP_BASE + GROUP_STEP + i * GROUP_STEP}>
                      <li className="flex items-start gap-3">
                        <X className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
                        <span
                          className="text-sm text-gray-500"
                          style={{ fontFamily: "'Inter', sans-serif" }}
                        >
                          {t(key)}
                        </span>
                      </li>
                    </Reveal>
                  ))}
                </ul>
              </div>
            </Reveal>

            <Reveal delay={GROUP_BASE + GROUP_STEP}>
              <div
                className="rounded-2xl p-8 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-xl h-full"
                style={{
                  backgroundColor: '#1B2A4A',
                  border: '1px solid rgba(201,168,76,0.4)',
                }}
              >
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-9 h-9 rounded-sm bg-gold/20 flex items-center justify-center">
                    <Check className="w-5 h-5 text-gold" />
                  </div>
                  <h3
                    className="text-xl font-bold text-gold"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                    dir="ltr"
                  >
                    InvoiceIQ
                  </h3>
                </div>
                <ul className="space-y-4">
                  {iiqList.map((key, i) => (
                    <Reveal key={key} delay={GROUP_BASE + GROUP_STEP * 2 + i * GROUP_STEP}>
                      <li className="flex items-start gap-3">
                        <Check className="w-4 h-4 text-gold flex-shrink-0 mt-0.5" />
                        <span
                          className="text-sm text-white"
                          style={{ fontFamily: "'Inter', sans-serif" }}
                        >
                          {t(key)}
                        </span>
                      </li>
                    </Reveal>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* WHAT INVOICEIQ CAN READ */}
      <section style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="text-center mb-14">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-navy mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('whatRead.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-lg text-gray-500 max-w-2xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('whatRead.subtitle')}
              </p>
            </Reveal>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-5xl mx-auto">
            {whatReadItems.map((d, i) => (
              <Reveal key={d.titleKey} delay={GROUP_BASE + i * GROUP_STEP}>
                <div
                  className="group relative bg-white rounded-xl p-6 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-lg h-full"
                  style={{
                    border: '1px solid transparent',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#C9A84C')}
                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'transparent')}
                >
                  <div className="absolute top-4 right-4">
                    <Check className="w-4 h-4 text-gold" />
                  </div>
                  <div className="w-10 h-10 rounded-sm bg-gold/15 flex items-center justify-center mb-4">
                    <d.icon className="w-5 h-5 text-gold" />
                  </div>
                  <h3
                    className="text-base font-bold text-navy mb-2"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {t(d.titleKey)}
                  </h3>
                  <p
                    className="text-sm text-gray-500 leading-relaxed"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {t(d.bodyKey)}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delay={GROUP_BASE + whatReadItems.length * GROUP_STEP}>
            <p
              className="text-center text-xs text-gray-400 max-w-3xl mx-auto mt-10 leading-relaxed"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('whatRead.disclaimer')}
            </p>
          </Reveal>
        </div>
      </section>

      {/* BUILT FOR ACCOUNTING FIRMS */}
      <section className="bg-navy">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
          <div className="max-w-4xl mx-auto">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-[48px] font-bold text-white mb-6 leading-tight text-center"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('firms.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-lg text-gray-300 leading-relaxed mb-12 text-center max-w-3xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('firms.subtitle')}
              </p>
            </Reveal>
            <div className="grid sm:grid-cols-2 gap-x-10 gap-y-5">
              {firmsBullets.map((key, i) => (
                <Reveal key={key} delay={GROUP_BASE + i * GROUP_STEP}>
                  <div className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
                    <span
                      className="text-white/90 font-medium text-[15px]"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {t(key)}
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PRICING */}
      <PricingSection onRequestDemo={handleGetStarted} />

      {/* CONTACT */}
      <section style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-24">
          <div className="text-center mb-10">
            <Reveal delay={0}>
              <div
                className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold mb-3"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('contact.eyebrow')}
              </div>
            </Reveal>
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl font-bold text-navy mb-3"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('contact.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-gray-500"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('contact.subtitle')}
              </p>
            </Reveal>
          </div>

          <Reveal delay={BODY_DELAY}>
            <form
              onSubmit={handleContactSubmit}
              className="max-w-[560px] mx-auto flex flex-col"
              style={{ fontFamily: "'Inter', sans-serif", gap: 24 }}
            >
              <ContactField label={t('contact.fullName')} type="text" name="fullName" />
              <ContactField label={t('contact.firmName')} type="text" name="firmName" />
              <ContactField label={t('contact.phone')} type="tel" name="phone" />
              <ContactTextarea label={t('contact.message')} name="message" />

              <button
                type="submit"
                disabled={contactSent}
                className={[
                  'w-full rounded-lg text-base font-bold transition-all hover:scale-[1.01]',
                  contactSent
                    ? 'bg-green-600 text-white cursor-default'
                    : 'text-navy hover:opacity-95',
                ].join(' ')}
                style={{
                  paddingTop: 16,
                  paddingBottom: 16,
                  backgroundColor: contactSent ? undefined : '#C9A84C',
                }}
              >
                {contactSent ? t('contact.messageSent') : t('contact.send')}
              </button>
            </form>
          </Reveal>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-navy">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
          <Reveal delay={HEADING_DELAY}>
            <h2
              className="text-4xl lg:text-[52px] font-bold text-white mb-6 leading-tight"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {t('finalCta.heading')}
            </h2>
          </Reveal>
          <Reveal delay={SUBTITLE_DELAY}>
            <p
              className="text-lg text-gray-300 mb-8 max-w-xl mx-auto"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('finalCta.subtitle')}
            </p>
          </Reveal>
          <Reveal delay={BODY_DELAY}>
            <Button
              onClick={handleGetStarted}
              size="lg"
              className="bg-gold text-navy font-body font-bold text-lg px-12 py-6 hover:bg-gold/90 transition-all hover:scale-[1.02]"
            >
              {t('finalCta.button')}
              <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
            </Button>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy border-t border-white/10 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <span className="font-heading font-bold text-gold text-lg" dir="ltr">
              InvoiceIQ
            </span>
            <div className="flex items-center gap-6">
              <a
                href="#how"
                className="text-sm font-body text-white/60 hover:text-white transition-colors"
              >
                {t('nav.howItWorks')}
              </a>
              <a
                href="#features"
                className="text-sm font-body text-white/60 hover:text-white transition-colors"
              >
                {t('nav.features')}
              </a>
              <a
                href="#pricing"
                className="text-sm font-body text-white/60 hover:text-white transition-colors"
              >
                {t('nav.pricing')}
              </a>
            </div>
            <p className="text-sm font-body text-white/40">{t('footer.copyright')}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bento grid card primitive
// ---------------------------------------------------------------------------
function BentoCard({
  area,
  children,
  delay = 0,
}: {
  area: string;
  children: React.ReactNode;
  delay?: number;
}) {
  return (
    <Reveal delay={delay} style={{ gridArea: area }}>
      <div
        className="relative bg-white rounded-2xl p-7 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-xl flex flex-col h-full"
        style={{
          boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
          border: '1px solid rgba(27,42,74,0.05)',
        }}
      >
        {children}
      </div>
    </Reveal>
  );
}

// ---------------------------------------------------------------------------
// Pricing section
// ---------------------------------------------------------------------------
function PricingSection({ onRequestDemo }: { onRequestDemo: () => void }) {
  const { t } = useI18n();

  // Premium single-card pricing (navy bg, gold accents). Not a comparison
  // table — InvoiceIQ has one tier, presented as a single confident offer.
  const features: string[] = [
    t('pricing.feature.unlimitedInvoices'),
    t('pricing.feature.fiveStatements'),
    t('pricing.feature.qaydXbrl'),
    t('pricing.feature.firmAdmin'),
  ];

  return (
    <section id="pricing" className="bg-navy">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-28">
        <div className="max-w-3xl mx-auto text-center mb-12">
          <Reveal delay={0}>
            <h2
              className="text-4xl lg:text-5xl font-bold text-white mb-4"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              {t('pricing.heading')}
            </h2>
          </Reveal>
          <Reveal delay={120}>
            <p
              className="text-base text-gray-300 leading-relaxed"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('pricing.subtitle')}
            </p>
          </Reveal>
        </div>

        <Reveal delay={240}>
          <div className="mx-auto" style={{ maxWidth: '560px' }}>
            <div
              className="relative rounded-sm text-center"
              style={{
                backgroundColor: '#243352',
                border: '1px solid rgba(201, 168, 76, 0.4)',
                boxShadow: '0 0 40px rgba(201, 168, 76, 0.08)',
                padding: '56px',
              }}
            >
              {/* Small all-caps gold label above the price */}
              <p
                className="mb-3"
                style={{
                  fontFamily: "'Inter', sans-serif",
                  color: '#C9A84C',
                  fontSize: '12px',
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                }}
              >
                {t('pricing.platformFeeLabel')}
              </p>

              {/* Hero price: gold KWD 200 + white /month */}
              <div className="flex items-baseline justify-center gap-2 mb-3">
                <span
                  className="font-bold leading-none"
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    color: '#C9A84C',
                    fontSize: '72px',
                    lineHeight: 1,
                  }}
                >
                  {t('pricing.priceMain')}
                </span>
                <span
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: '#FFFFFF',
                    fontSize: '22px',
                  }}
                >
                  {t('pricing.priceMainPeriod')}
                </span>
              </div>

              {/* Secondary line: + KWD 33 per user / month */}
              <p
                className="mb-8"
                style={{
                  fontFamily: "'Inter', sans-serif",
                  color: 'rgba(255,255,255,0.8)',
                  fontSize: '16px',
                }}
              >
                {t('pricing.priceSecondary')}
              </p>

              {/* Gold divider */}
              <div
                className="mx-auto mb-8"
                style={{
                  width: '80px',
                  height: '1px',
                  backgroundColor: 'rgba(201, 168, 76, 0.7)',
                }}
              />

              {/* 4 feature lines with gold circle + check */}
              <ul className="space-y-3 mb-8 text-start max-w-sm mx-auto">
                {features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-3 text-gray-100 text-sm"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    <span
                      className="flex-shrink-0 inline-flex items-center justify-center rounded-full"
                      style={{
                        width: '24px',
                        height: '24px',
                        backgroundColor: 'rgba(201, 168, 76, 0.15)',
                        marginTop: '1px',
                      }}
                    >
                      <Check
                        className="w-3.5 h-3.5"
                        style={{ color: '#C9A84C' }}
                        strokeWidth={2.5}
                      />
                    </span>
                    <span className="leading-6">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* Billing note with gold border-top separator */}
              <div
                style={{
                  borderTop: '1px solid rgba(201, 168, 76, 0.2)',
                  paddingTop: '20px',
                  marginBottom: '24px',
                }}
              >
                <p
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: 'rgba(255,255,255,0.6)',
                    fontSize: '12px',
                  }}
                >
                  {t('pricing.billingNote')}
                </p>
              </div>

              {/* Gold CTA */}
              <Button
                onClick={onRequestDemo}
                size="lg"
                className="bg-gold text-navy font-body font-bold text-base px-10 py-6 hover:bg-gold/90 transition-all hover:scale-[1.02]"
              >
                {t('pricing.cta')}
                <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
              </Button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Form field primitives
// ---------------------------------------------------------------------------
function ContactField({
  label,
  type,
  name,
}: {
  label: string;
  type: string;
  name: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-semibold text-navy mb-1.5">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="w-full rounded-lg text-sm text-navy outline-none transition-colors"
        style={{
          padding: '12px 16px',
          border: `1px solid ${focused ? '#C9A84C' : '#E5E7EB'}`,
          boxShadow: focused ? '0 0 0 3px rgba(201,168,76,0.15)' : 'none',
        }}
      />
    </div>
  );
}

function ContactTextarea({ label, name }: { label: string; name: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-semibold text-navy mb-1.5">
        {label}
      </label>
      <textarea
        id={name}
        name={name}
        rows={4}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="w-full rounded-lg text-sm text-navy outline-none transition-colors resize-none"
        style={{
          padding: '12px 16px',
          border: `1px solid ${focused ? '#C9A84C' : '#E5E7EB'}`,
          boxShadow: focused ? '0 0 0 3px rgba(201,168,76,0.15)' : 'none',
        }}
      />
    </div>
  );
}