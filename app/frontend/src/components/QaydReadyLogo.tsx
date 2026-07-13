import type { CSSProperties } from 'react';

/**
 * QaydReady two-tone wordmark.
 *
 * The wordmark is a single word ("QaydReady") with no space, gap, or
 * separator between the two halves. Only the color differs:
 *
 * - On light backgrounds (tone="dark"): `Qayd` = navy #1B2A4A, `Ready` = gold #C9A84C
 * - On dark backgrounds (tone="light"): `Qayd` = white #FFFFFF, `Ready` = gold #C9A84C
 *
 * Font (Playfair Display), weight, and size stay consistent everywhere the
 * logo appears. Callers can override the visual scale via `size` (fontSize
 * in px) and `weight` (fontWeight number) but the two halves always share
 * the same typographic settings — only color changes.
 */
export type QaydReadyLogoTone = 'light' | 'dark';

interface QaydReadyLogoProps {
  /**
   * "dark" = wordmark rendered for LIGHT backgrounds (Qayd in navy).
   * "light" = wordmark rendered for DARK backgrounds (Qayd in white).
   */
  tone?: QaydReadyLogoTone;
  size?: number;
  weight?: number;
  className?: string;
  style?: CSSProperties;
}

const NAVY = '#1B2A4A';
const GOLD = '#C9A84C';
const WHITE = '#FFFFFF';

export default function QaydReadyLogo({
  tone = 'dark',
  size = 28,
  weight = 900,
  className,
  style,
}: QaydReadyLogoProps) {
  const qaydColor = tone === 'light' ? WHITE : NAVY;
  const commonStyle: CSSProperties = {
    fontFamily: "'Playfair Display', serif",
    fontSize: `${size}px`,
    fontWeight: weight,
    letterSpacing: '-0.01em',
    lineHeight: 1,
    ...style,
  };
  return (
    <span
      className={className}
      style={{ ...commonStyle, whiteSpace: 'nowrap' }}
      dir="ltr"
    >
      <span style={{ color: qaydColor }}>Qayd</span>
      <span style={{ color: GOLD }}>Ready</span>
    </span>
  );
}