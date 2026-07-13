import { useI18n } from '@/contexts/I18nContext';

/**
 * Small "EN | AR" language toggle.
 *
 * Rendered in the top navigation bar to the left of the Sign Out button on
 * every page. Clicking it instantly flips the whole UI between English and
 * Arabic without a page reload — language selection persists in
 * localStorage (handled by the I18nContext).
 *
 * Styling is kept intentionally minimal so it works on both the transparent
 * navy landing navbar and the white dashboard navbar. The caller controls
 * the text color via the `tone` prop.
 */
export default function LanguageToggle({
  tone = 'dark',
}: {
  /**
   * "dark" — dark navy text for light navbars (dashboard + scrolled landing).
   * "light" — white/gold text for the transparent navy landing navbar.
   */
  tone?: 'dark' | 'light';
}) {
  const { lang, setLang } = useI18n();

  const baseColor =
    tone === 'light' ? 'text-white/80 hover:text-white' : 'text-navy/70 hover:text-navy';
  const activeColor =
    tone === 'light' ? 'text-gold' : 'text-navy font-bold';
  const dividerColor =
    tone === 'light' ? 'text-white/40' : 'text-navy/30';

  const enClass = lang === 'en' ? activeColor : baseColor;
  const arClass = lang === 'ar' ? activeColor : baseColor;

  return (
    <div
      className="inline-flex items-center gap-1.5 text-sm font-body font-semibold select-none"
      aria-label="Language toggle"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`transition-colors ${enClass}`}
        aria-pressed={lang === 'en'}
      >
        EN
      </button>
      <span className={dividerColor}>|</span>
      <button
        type="button"
        onClick={() => setLang('ar')}
        className={`transition-colors ${arClass}`}
        aria-pressed={lang === 'ar'}
      >
        AR
      </button>
    </div>
  );
}