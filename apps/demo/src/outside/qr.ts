/** An address as a QR code. Nothing here knows a framework: the result is the `src` of an image. */
import { renderSVG } from 'uqr';

/** The full address, if it is one of the web. What a person typed can also be `javascript:`, which must not become a link. */
export function webAddress(text: string): string | undefined {
  const url = URL.canParse(text.trim()) ? new URL(text.trim()) : undefined;
  return url && (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : undefined;
}

/**
 * The picture, or undefined when the text is too long for one. Its ground is part of it and is always light, with the
 * four empty squares around the code that scanners look for, so it also scans on a dark page. `ecc` says how much of it
 * may be dirty or covered: 7, 15, 25 or 30 percent.
 */
export function qrImage(text: string, ecc: 'L' | 'M' | 'Q' | 'H' = 'M'): string | undefined {
  try {
    return `data:image/svg+xml,${encodeURIComponent(renderSVG(text, { ecc, border: 4 }))}`;
  } catch {
    return undefined;
  }
}
