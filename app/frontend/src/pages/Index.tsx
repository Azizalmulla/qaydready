import { useEffect, useRef, useState } from 'react';
import Header from '@/components/Header';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useNavigate } from 'react-router-dom';
import {
  FolderPlus,
  FileSpreadsheet,
  ClipboardCheck,
  FileCode2,
  ArrowRight,
  Check,
  BarChart3,
  Languages,
  Shield,
  Building2,
  User as UserIcon,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Reveal animation primitive.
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

// ---------------------------------------------------------------------------
// Hero XBRL readiness card — shows 18/18 required fields with 5-statement
// breakdown (Entity 6/6, Income 4/4, Balance 4/4, Cash Flows 2/2, Notes 2/2).
// No /100 score anywhere.
// ---------------------------------------------------------------------------
function HeroReadinessCard() {
  const { t } = useI18n();
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setAnimated(true), 400);
    return () => window.clearTimeout(id);
  }, []);

  const statements = [
    { key: 'entity', labelKey: 'heroCard.entity', current: 6, total: 6 },
    { key: 'income', labelKey: 'heroCard.income', current: 4, total: 4 },
    { key: 'balance', labelKey: 'heroCard.balance', current: 4, total: 4 },
    { key: 'cashflows', labelKey: 'heroCard.cashflows', current: 2, total: 2 },
    { key: 'notes', labelKey: 'heroCard.notes', current: 2, total: 2 },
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
              {t('heroCard.header')}
            </h3>
          </div>
          <span
            className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700 bg-green-100 px-2.5 py-1 rounded-sm uppercase tracking-wider"
            style={{ fontFamily: "'Inter', sans-serif" }}
            dir="ltr"
          >
            <Check className="w-3 h-3" />
            {t('heroCard.qaydReady')}
          </span>
        </div>

        {/* Readiness Summary — 18/18 fields */}
        <div
          className="rounded-lg p-4 mb-5"
          style={{ backgroundColor: '#F8F9FA' }}
        >
          <div
            className="text-[10px] uppercase tracking-wider text-navy/60 mb-1"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            {t('heroCard.readinessLabel')}
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className="text-4xl font-bold text-navy leading-none"
              style={{ fontFamily: "'Playfair Display', serif" }}
              dir="ltr"
            >
              18
            </span>
            <span
              className="text-lg font-semibold text-navy/50"
              style={{ fontFamily: "'Inter', sans-serif" }}
              dir="ltr"
            >
              / 18
            </span>
            <span
              className="text-sm text-navy/60 ml-2"
              style={{ fontFamily: "'Inter', sans-serif" }}
            >
              {t('heroCard.fieldsLabel')}
            </span>
          </div>
          <div
            className="mt-3 h-2 rounded-full overflow-hidden"
            style={{ backgroundColor: 'rgba(27,42,74,0.08)' }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: animated ? '100%' : '0%',
                backgroundColor: '#C9A84C',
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
                  <span
                    className="text-[12px] font-mono font-semibold text-navy/70"
                    dir="ltr"
                  >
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
                      transition: `width 1000ms cubic-bezier(0.16, 1, 0.30, 1) ${
                        300 + i * 120
                      }ms`,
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
          <span>{t('heroCard.button')}</span>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Landing page
// ---------------------------------------------------------------------------
export default function LandingPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [contactSent, setContactSent] = useState(false);

  const handleSeeDemo = () => {
    navigate('/demo');
  };

  const handleTalkToUs = () => {
    const el = document.getElementById('contact');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleRequestFirmPricing = () => {
    const el = document.getElementById('contact');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleFirmCta = () => {
    if (user) {
      navigate('/dashboard');
    } else {
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Route: support@qaydready.com. In production this would POST to a
    // backend endpoint that forwards to support@qaydready.com. For this
    // rebrand pass we simply show a confirmation state.
    setContactSent(true);
  };

  const HEADING_DELAY = 0;
  const SUBTITLE_DELAY = 150;
  const BODY_DELAY = 300;
  const GROUP_BASE = BODY_DELAY;
  const GROUP_STEP = 120;

  const howSteps = [
    { icon: FolderPlus, step: '01', titleKey: 'how.step1Title', bodyKey: 'how.step1Body' },
    { icon: FileSpreadsheet, step: '02', titleKey: 'how.step2Title', bodyKey: 'how.step2Body' },
    { icon: ClipboardCheck, step: '03', titleKey: 'how.step3Title', bodyKey: 'how.step3Body' },
    { icon: FileCode2, step: '04', titleKey: 'how.step4Title', bodyKey: 'how.step4Body' },
  ];

  const features = [
    {
      icon: FolderPlus,
      titleKey: 'features.workspacesTitle',
      bodyKey: 'features.workspacesBody',
    },
    {
      icon: ClipboardCheck,
      titleKey: 'features.readinessTitle',
      bodyKey: 'features.readinessBody',
    },
    {
      icon: FileCode2,
      titleKey: 'features.xbrlTitle',
      bodyKey: 'features.xbrlBody',
    },
    {
      icon: BarChart3,
      titleKey: 'features.adminTitle',
      bodyKey: 'features.adminBody',
    },
    {
      icon: Languages,
      titleKey: 'features.bilingualTitle',
      bodyKey: 'features.bilingualBody',
    },
  ];

  const firmBullets = [
    'audience.firm.b1',
    'audience.firm.b2',
    'audience.firm.b3',
    'audience.firm.b4',
    'audience.firm.b5',
  ];

  const singleBullets = [
    'audience.single.b1',
    'audience.single.b2',
    'audience.single.b3',
  ];

  return (
    <div className="min-h-screen bg-white">
      <Header />

      {/* ============================================================
          SECTION 2 — HERO (navy)
          ============================================================ */}
      <section
        className="relative bg-navy overflow-hidden"
        style={{ minHeight: '88vh' }}
      >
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
          style={{ minHeight: '88vh', paddingTop: 40, paddingBottom: 40 }}
        >
          <div className="grid lg:grid-cols-2 gap-16 items-center w-full">
            <div className="space-y-7">
              <Reveal delay={0}>
                <div
                  className="inline-block text-[11px] font-semibold uppercase tracking-[0.22em] text-gold"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('hero.eyebrow')}
                </div>
              </Reveal>
              <Reveal delay={HEADING_DELAY}>
                <h1
                  className="text-5xl lg:text-[64px] font-bold text-white leading-[1.05]"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {t('hero.headline1')}
                  <br />
                  {t('hero.headline2')}
                  <br />
                  <span className="text-gold">{t('hero.headline3')}</span>
                </h1>
              </Reveal>
              <Reveal delay={SUBTITLE_DELAY}>
                <p
                  className="text-[18px] text-gray-300 leading-relaxed max-w-[520px]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('hero.subtext')}
                </p>
              </Reveal>
              <Reveal delay={BODY_DELAY}>
                <div className="flex flex-wrap gap-3 pt-1">
                  <Button
                    onClick={handleSeeDemo}
                    size="lg"
                    className="bg-gold text-navy font-body font-bold text-base px-8 hover:bg-gold/90 transition-all hover:scale-[1.02]"
                  >
                    {t('hero.ctaPrimary')}
                    <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
                  </Button>
                  <Button
                    size="lg"
                    onClick={handleTalkToUs}
                    className="!bg-transparent border-2 border-white text-white font-body font-bold text-base px-8 hover:!bg-white/10 transition-all hover:scale-[1.02]"
                  >
                    {t('hero.ctaSecondary')}
                  </Button>
                </div>
              </Reveal>
            </div>

            <Reveal delay={BODY_DELAY}>
              <HeroReadinessCard />
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 3 — THE DEADLINE (thin off-white strip)
          ============================================================ */}
      <section style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 items-start">
            <Reveal delay={GROUP_BASE}>
              <div className="text-center px-6 py-4 md:border-r md:border-gold/40">
                <div
                  className="text-[44px] lg:text-[52px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                  dir="ltr"
                >
                  {t('deadline.big1')}
                </div>
                <p
                  className="mt-3 text-sm text-gray-500 leading-relaxed max-w-[240px] mx-auto"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('deadline.small1')}
                </p>
              </div>
            </Reveal>
            <Reveal delay={GROUP_BASE + GROUP_STEP}>
              <div className="text-center px-6 py-4 md:border-r md:border-gold/40">
                <div
                  className="text-[44px] lg:text-[52px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {t('deadline.big2')}
                </div>
                <p
                  className="mt-3 text-sm text-gray-500 leading-relaxed max-w-[240px] mx-auto"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('deadline.small2')}
                </p>
              </div>
            </Reveal>
            <Reveal delay={GROUP_BASE + GROUP_STEP * 2}>
              <div className="text-center px-6 py-4">
                <div
                  className="text-[44px] lg:text-[52px] font-bold text-navy leading-none"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {t('deadline.big3')}
                </div>
                <p
                  className="mt-3 text-sm text-gray-500 leading-relaxed max-w-[240px] mx-auto"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('deadline.small3')}
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 4 — HOW IT WORKS (4 steps, white)
          ============================================================ */}
      <section id="how" className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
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
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.borderLeftColor = '#C9A84C')
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.borderLeftColor = '#E5E7EB')
                    }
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
                      {t(c.titleKey)}
                    </h3>
                    <p
                      className="leading-relaxed text-[14px]"
                      style={{
                        fontFamily: "'Inter', sans-serif",
                        color: '#6B7280',
                      }}
                    >
                      {t(c.bodyKey)}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>

          {/* "Nothing Leaves Without a Check" — full-width callout below the
              four How It Works cards. Off-white bg, thin gold left border,
              shield icon in gold, Playfair navy heading, single-line body. */}
          <Reveal delay={GROUP_BASE + howSteps.length * GROUP_STEP}>
            <div
              className="mt-10 rounded-xl flex items-start gap-5"
              style={{
                backgroundColor: '#F8F7F4',
                borderInlineStart: '4px solid #C9A84C',
                padding: '28px 32px',
              }}
            >
              <div
                className="flex-shrink-0 w-11 h-11 rounded-sm flex items-center justify-center"
                style={{ backgroundColor: 'rgba(201,168,76,0.15)' }}
              >
                <Shield className="w-6 h-6 text-gold" strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  className="text-navy mb-1.5"
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    fontSize: 24,
                    fontWeight: 700,
                    lineHeight: 1.2,
                  }}
                >
                  {t('how.checkTitle')}
                </h3>
                <p
                  className="leading-relaxed"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    fontSize: 15,
                    color: '#6B7280',
                  }}
                >
                  {t('how.checkBody')}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============================================================
          SECTION 5 — FEATURES (5 cards, off-white)
          ============================================================ */}
      <section id="features" style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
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

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
            {features.map((f, i) => (
              <Reveal key={f.titleKey} delay={GROUP_BASE + i * GROUP_STEP}>
                <div
                  className="relative bg-white rounded-2xl p-7 transition-all duration-300 hover:-translate-y-[3px] hover:shadow-xl h-full flex flex-col"
                  style={{
                    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                    border: '1px solid rgba(27,42,74,0.05)',
                  }}
                >
                  <div className="w-11 h-11 rounded-sm bg-gold/15 flex items-center justify-center mb-5">
                    <f.icon className="w-6 h-6 text-gold" />
                  </div>
                  <h3
                    className="text-xl font-bold text-navy mb-3"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    {t(f.titleKey)}
                  </h3>
                  <p
                    className="text-gray-500 leading-relaxed text-[14px]"
                    style={{ fontFamily: "'Inter', sans-serif" }}
                  >
                    {t(f.bodyKey)}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 6 — WHO IT'S FOR (2 cards, white)
          ============================================================ */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
          <div className="text-center mb-14">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-navy mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('audience.heading')}
              </h2>
            </Reveal>
          </div>

          <div className="grid lg:grid-cols-5 gap-6 max-w-6xl mx-auto items-stretch">
            {/* LEFT — Accounting Firms (dominant, navy + gold border) */}
            <Reveal delay={GROUP_BASE} className="lg:col-span-3">
              <div
                className="rounded-2xl p-8 lg:p-10 h-full flex flex-col transition-all duration-300 hover:-translate-y-[3px] hover:shadow-xl"
                style={{
                  backgroundColor: '#1B2A4A',
                  border: '1px solid rgba(201,168,76,0.5)',
                  boxShadow: '0 0 40px rgba(201,168,76,0.08)',
                }}
              >
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-11 h-11 rounded-sm bg-gold/20 flex items-center justify-center">
                    <Building2 className="w-6 h-6 text-gold" />
                  </div>
                  <div>
                    <div
                      className="text-[11px] uppercase tracking-[0.18em] text-gold font-semibold"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {t('audience.firm.eyebrow')}
                    </div>
                    <h3
                      className="text-2xl lg:text-3xl font-bold text-white leading-tight"
                      style={{ fontFamily: "'Playfair Display', serif" }}
                    >
                      {t('audience.firm.title')}
                    </h3>
                  </div>
                </div>
                <p
                  className="text-white/85 leading-relaxed mb-6"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('audience.firm.body')}
                </p>
                <ul className="space-y-3 mb-8">
                  {firmBullets.map((key) => (
                    <li
                      key={key}
                      className="flex items-start gap-3"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      <span
                        className="flex-shrink-0 inline-flex items-center justify-center rounded-full mt-0.5"
                        style={{
                          width: 22,
                          height: 22,
                          backgroundColor: 'rgba(201,168,76,0.18)',
                        }}
                      >
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: '#C9A84C' }}
                          strokeWidth={2.5}
                        />
                      </span>
                      <span className="text-white/90 text-[15px]">
                        {t(key)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <Button
                    onClick={handleFirmCta}
                    size="lg"
                    className="bg-gold text-navy font-body font-bold text-base px-8 hover:bg-gold/90 transition-all hover:scale-[1.02]"
                  >
                    {t('audience.firm.cta')}
                    <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
                  </Button>
                </div>
              </div>
            </Reveal>

            {/* RIGHT — Single Filing */}
            <Reveal delay={GROUP_BASE + GROUP_STEP} className="lg:col-span-2">
              <div
                className="rounded-2xl p-8 h-full flex flex-col transition-all duration-300 hover:-translate-y-[3px] hover:shadow-lg bg-white"
                style={{
                  border: '1px solid #E5E7EB',
                }}
              >
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-11 h-11 rounded-sm bg-gray-100 flex items-center justify-center">
                    <UserIcon className="w-6 h-6 text-navy/70" />
                  </div>
                  <div>
                    <div
                      className="text-[11px] uppercase tracking-[0.18em] text-navy/50 font-semibold"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      {t('audience.single.eyebrow')}
                    </div>
                    <h3
                      className="text-xl lg:text-2xl font-bold text-navy leading-tight"
                      style={{ fontFamily: "'Playfair Display', serif" }}
                    >
                      {t('audience.single.title')}
                    </h3>
                  </div>
                </div>
                <p
                  className="text-gray-500 leading-relaxed mb-6 text-[15px]"
                  style={{ fontFamily: "'Inter', sans-serif" }}
                >
                  {t('audience.single.body')}
                </p>
                <ul className="space-y-3 mb-8">
                  {singleBullets.map((key) => (
                    <li
                      key={key}
                      className="flex items-start gap-3"
                      style={{ fontFamily: "'Inter', sans-serif" }}
                    >
                      <span
                        className="flex-shrink-0 inline-flex items-center justify-center rounded-full mt-0.5"
                        style={{
                          width: 22,
                          height: 22,
                          backgroundColor: 'rgba(201,168,76,0.15)',
                        }}
                      >
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: '#C9A84C' }}
                          strokeWidth={2.5}
                        />
                      </span>
                      <span className="text-navy/80 text-[14px]">
                        {t(key)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <Button
                    onClick={handleSeeDemo}
                    variant="outline"
                    size="lg"
                    className="!bg-transparent hover:!bg-transparent border-2 border-navy text-navy font-body font-bold text-base px-6 hover:opacity-80 transition-all hover:scale-[1.02]"
                  >
                    {t('audience.single.cta')}
                  </Button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 7 — PRICING (navy)
          ============================================================ */}
      <section id="pricing" className="bg-navy">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
          <div className="text-center mb-12">
            <Reveal delay={HEADING_DELAY}>
              <h2
                className="text-4xl lg:text-5xl font-bold text-white mb-4"
                style={{ fontFamily: "'Playfair Display', serif" }}
              >
                {t('pricing.heading')}
              </h2>
            </Reveal>
            <Reveal delay={SUBTITLE_DELAY}>
              <p
                className="text-base text-gray-300 max-w-2xl mx-auto"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('pricing.subtitle')}
              </p>
            </Reveal>
          </div>

          <div className="grid lg:grid-cols-5 gap-6 max-w-5xl mx-auto items-stretch">
            {/* Block A — Firms (dominant: white bg, 2px gold border, drop
                shadow, navy heading on dark grey body text). */}
            <Reveal delay={GROUP_BASE} className="lg:col-span-3">
              <div
                className="rounded-2xl p-8 lg:p-10 h-full flex flex-col"
                style={{
                  backgroundColor: '#FFFFFF',
                  border: '2px solid #C9A84C',
                  boxShadow:
                    '0 20px 45px rgba(0,0,0,0.18), 0 0 32px rgba(201,168,76,0.10)',
                }}
              >
                <div
                  className="text-[11px] uppercase tracking-[0.22em] font-semibold mb-3"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: '#C9A84C',
                  }}
                >
                  {t('pricing.firm.eyebrow')}
                </div>
                <h3
                  className="text-2xl lg:text-3xl font-bold text-navy mb-4 leading-tight"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {t('pricing.firm.title')}
                </h3>
                <p
                  className="leading-relaxed mb-4"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: '#374151',
                  }}
                >
                  {t('pricing.firm.line1')}
                </p>
                <p
                  className="leading-relaxed mb-8 text-[14px]"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: '#6B7280',
                  }}
                >
                  {t('pricing.firm.line2')}
                </p>
                <div className="mt-auto">
                  <Button
                    onClick={handleRequestFirmPricing}
                    size="lg"
                    className="bg-gold text-navy font-body font-bold text-base px-8 hover:bg-gold/90 transition-all hover:scale-[1.02]"
                  >
                    {t('pricing.firm.cta')}
                    <ArrowRight className="w-5 h-5 ml-2 rtl-mirror" />
                  </Button>
                </div>
              </div>
            </Reveal>

            {/* Block B — Single Filing (secondary: lighter navy #26385C
                on the navy section, muted grey-blue border, no gold border,
                light-grey body text, disabled Coming Soon button). */}
            <Reveal delay={GROUP_BASE + GROUP_STEP} className="lg:col-span-2">
              <div
                className="rounded-2xl p-8 h-full flex flex-col"
                style={{
                  backgroundColor: '#26385C',
                  border: '1px solid rgba(148,163,184,0.35)',
                }}
              >
                <div
                  className="text-[11px] uppercase tracking-[0.22em] font-semibold mb-3"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    color: 'rgba(226,232,240,0.7)',
                  }}
                >
                  {t('pricing.single.eyebrow')}
                </div>
                <h3
                  className="mb-4 leading-tight"
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    color: '#C9A84C',
                    fontSize: 34,
                    fontWeight: 700,
                  }}
                >
                  {t('pricing.single.title')}
                </h3>
                <ul className="space-y-2 mb-4">
                  {[
                    'pricing.single.b1',
                    'pricing.single.b2',
                    'pricing.single.b3',
                  ].map((key) => (
                    <li
                      key={key}
                      className="flex items-start gap-2 text-[14px]"
                      style={{
                        fontFamily: "'Inter', sans-serif",
                        color: 'rgba(226,232,240,0.9)',
                      }}
                    >
                      <Check
                        className="w-4 h-4 text-gold flex-shrink-0 mt-0.5"
                        strokeWidth={2.5}
                      />
                      <span>{t(key)}</span>
                    </li>
                  ))}
                </ul>
                <p
                  className="mb-8"
                  style={{
                    fontFamily: "'Inter', sans-serif",
                    fontSize: 13,
                    color: 'rgba(203,213,225,0.65)',
                  }}
                >
                  {t('pricing.single.launchNote')}
                </p>
                <div className="mt-auto">
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-lg text-base font-bold cursor-not-allowed"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.06)',
                      color: 'rgba(226,232,240,0.55)',
                      border: '1px solid rgba(148,163,184,0.3)',
                      paddingTop: 14,
                      paddingBottom: 14,
                      fontFamily: "'Inter', sans-serif",
                    }}
                  >
                    {t('pricing.single.cta')}
                  </button>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 8 — DISCLAIMER (thin off-white strip)
          ============================================================ */}
      <section style={{ backgroundColor: '#F8F7F4' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <Reveal delay={0}>
            <div className="flex items-start gap-3">
              <Shield
                className="w-4 h-4 text-gray-400 flex-shrink-0 mt-1"
                strokeWidth={2}
              />
              <p
                className="text-[13px] text-gray-500 leading-relaxed"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('disclaimer.text')}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ============================================================
          SECTION 9 — CONTACT (white) + Footer
          ============================================================ */}
      <section id="contact" className="bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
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
              style={{ fontFamily: "'Inter', sans-serif", gap: 20 }}
            >
              <ContactField
                label={t('contact.fullName')}
                type="text"
                name="fullName"
                required
              />
              <ContactField
                label={t('contact.firmName')}
                type="text"
                name="firmName"
                required
              />
              <ContactField
                label={t('contact.email')}
                type="email"
                name="email"
                required
              />
              <ContactField
                label={t('contact.phone')}
                type="tel"
                name="phone"
                required
              />
              <ContactField
                label={t('contact.clientFiles')}
                type="number"
                name="clientFiles"
                min={0}
              />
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
              <p
                className="text-center text-xs text-gray-400 mt-1"
                style={{ fontFamily: "'Inter', sans-serif" }}
              >
                {t('contact.routeTo')}{' '}
                <a
                  href="mailto:support@qaydready.com"
                  className="text-gold hover:underline"
                  dir="ltr"
                >
                  support@qaydready.com
                </a>
              </p>
            </form>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-navy border-t border-white/10 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <span
              className="font-heading font-bold text-gold text-lg"
              dir="ltr"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              QaydReady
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
              <a
                href="mailto:support@qaydready.com"
                className="text-sm font-body text-white/60 hover:text-white transition-colors"
                dir="ltr"
              >
                support@qaydready.com
              </a>
            </div>
            <p className="text-sm font-body text-white/40">
              {t('footer.copyright')}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form field primitives
// ---------------------------------------------------------------------------
function ContactField({
  label,
  type,
  name,
  required,
  min,
}: {
  label: string;
  type: string;
  name: string;
  required?: boolean;
  min?: number;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label
        htmlFor={name}
        className="block text-sm font-semibold text-navy mb-1.5"
      >
        {label}
        {required && <span className="text-gold ms-1">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        min={min}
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

function ContactTextarea({
  label,
  name,
}: {
  label: string;
  name: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label
        htmlFor={name}
        className="block text-sm font-semibold text-navy mb-1.5"
      >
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
