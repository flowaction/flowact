/** Font sets: names only, no font file ships. The page provides any web font. */
export interface FontSet {
  readonly body: string;
  readonly heading: string;
}

const SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
const KOREAN_FALLBACK = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR"';
export const MONO = '"JetBrains Mono", "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const set = (body: string, heading = body): FontSet => ({ body, heading });

export const FONTS = {
  system: set(SYSTEM),
  'neutral-sans': set(`Inter, Geist, ${SYSTEM}`),
  korean: set(`Pretendard, SUIT, ${KOREAN_FALLBACK}, ${SYSTEM}`),
  plex: set(`"IBM Plex Sans", "IBM Plex Sans KR", ${SYSTEM}`),
  humanist: set(`"Source Sans 3", "Public Sans", ${SYSTEM}`),
  legible: set(`"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", ${SYSTEM}`),
  mono: set(MONO),
  'serif-heading': set(SYSTEM, `"Source Serif 4", Charter, Georgia, "Noto Serif KR", serif`),
} as const satisfies Record<string, FontSet>;

export type FontName = keyof typeof FONTS;
