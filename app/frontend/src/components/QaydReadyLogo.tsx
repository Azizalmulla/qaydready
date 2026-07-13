import type { CSSProperties } from 'react';

/**
 * QaydReady single-color wordmark.
 *
 * The wordmark is a single word ("QaydReady") with no space, gap, or
 * separator. Both halves share the same solid color, determined by the
 * background tone the logo sits on:
 *
 * - tone="dark"  → wordmark rendered on LIGHT backgrounds  → NAVY  #1B2A4A
 * - tone="light" → wordmark rendered on DARK backgrounds   → GOLD  #C9A84C
 *
 * Font (Playfair Display), weight, and size stay consistent everywhere
 * the logo appears. There is no two-tone treatment anywhere.
 */
export type QaydReadyLogoTone = 'light' | 'dark';

interface QaydReadyLogoProps {
  /**
   * "dark"  = wordmark rendered for LIGHT backgrounds (entire wordmark navy).
   * "light" = wordmark rendered for DARK backgrounds  (entire wordmark gold).
   */
  tone?: QaydReadyLogoTone;
  size?: number;
  weight?: number;
  className?: string;
  style?: CSSProperties;
}

const NAVY = '#1B2A4A';
const GOLD = '#C9A84C';

export default function QaydReadyLogo({
  tone = 'dark',
  size = 28,
  weight = 900,
  className,
  style,
}: QaydReadyLogoProps) {
  const color = tone === 'light' ? GOLD : NAVY;
  const commonStyle: CSSProperties = {
    fontFamily: "'Playfair Display', serif",
    fontSize: `${size}px`,
    fontWeight: weight,
    letterSpacing: '-0.01em',
    lineHeight: 1,
    color,
    whiteSpace: 'nowrap',
    ...style,
  };
  return (
    <span className={className} style={commonStyle} dir="ltr">
      QaydReady
    </span>
  );
}