import type { Attrs } from './types.ts';

export interface ImageProps {
  src: string;
  /** What the picture shows. Empty for one that only decorates. */
  alt: string;
  /** A second picture for when the first one fails. */
  fallbackSrc?: string;
  ratio?: '1/1' | '4/3' | '3/4' | '16/9' | '21/9';
  /** How the picture fills its box. `cover` unless said. */
  fit?: 'cover' | 'contain';
  shape?: 'rounded' | 'square' | 'circle';
}

const PULSE = 'animation:fs-image 1.6s ease-in-out infinite';
export const IMAGE_CSS: string =
  '.fs-image{position:relative;display:inline-block;box-sizing:border-box;max-width:100%;overflow:hidden;border-radius:var(--fs-radius-card);color:var(--fs-muted-fg);font-size:12px;vertical-align:middle}.fs-image[data-shape="square"]{border-radius:0}.fs-image[data-shape="circle"]{border-radius:50%}' +
  '.fs-image > img{display:block;max-width:100%;height:auto;transition:opacity var(--fs-duration) var(--fs-ease)}.fs-image[data-ratio]{display:block;width:100%}.fs-image[data-ratio] > img{width:100%;height:100%;object-fit:cover}.fs-image[data-fit="contain"] > img{object-fit:contain}' +
  ['1/1', '4/3', '3/4', '16/9', '21/9'].map((r) => `.fs-image[data-ratio="${r}"]{aspect-ratio:${r}}`).join('') +
  // `data-state` is written by `mountImage`. Without it, on the server's page, the picture simply shows.
  '.fs-image:is([data-state="loading"],[data-state="failed"]):not([data-ratio]){min-width:48px;min-height:48px}.fs-image:is([data-state="loading"],[data-state="failed"]) > img{opacity:0}' +
  `.fs-image-over{position:absolute;inset:0;display:none;place-items:center;align-content:center;box-sizing:border-box;overflow:hidden;background:var(--fs-muted);text-align:center;overflow-wrap:anywhere}.fs-image-over > img{width:100%;height:100%;object-fit:cover}.fs-image[data-state="loading"] > .is-loading,.fs-image[data-state="failed"] > .is-failed{display:grid}.fs-image-over.is-failed{padding:8px}.fs-image-over.is-loading:empty{${PULSE}}@keyframes fs-image{50%{opacity:.5}}` +
  '@media (prefers-reduced-motion:reduce){.fs-image-over.is-loading:empty{animation:none}.fs-image > img{transition:none}}@media (forced-colors:active){.fs-image[data-state="failed"]{border:1px solid GrayText}}';

export const imageAttrs = (props: Pick<ImageProps, 'ratio' | 'fit' | 'shape' | 'fallbackSrc'>): Attrs => ({ 'data-ratio': props.ratio, 'data-fit': props.fit, 'data-shape': props.shape, 'data-fallback': props.fallbackSrc });

const OF_IMG = /^(width|height|srcset|sizes|loading|decoding|crossorigin|referrerpolicy|fetchpriority|usemap|draggable|role|onload|onerror|aria-.*)$/i;
/** Native attributes that describe the picture go to the `img`, the rest to the box around it. */
export function splitImage(rest: Readonly<Record<string, unknown>>): { img: Record<string, unknown>; root: Record<string, unknown> } {
  const img: Record<string, unknown> = {};
  const root: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(rest)) (OF_IMG.test(name) ? img : root)[name] = value;
  return { img, root };
}

/** Follows the picture and writes `data-state` on its box: `loading`, `loaded` or `failed`. Tries the second picture once. */
export function mountImage(root: HTMLElement): () => void {
  const img = root.querySelector('img') as HTMLImageElement;
  const set = (state: 'loading' | 'loaded' | 'failed') => (root.dataset['state'] = state);
  const loaded = () => set('loaded');
  const failed = () => {
    const second = root.dataset['fallback'];
    if (second === undefined || img.getAttribute('src') === second) return set('failed');
    // The app's `srcset` would win over the new `src`.
    img.removeAttribute('srcset');
    img.src = second;
    return undefined;
  };
  const look = () => {
    if (!img.complete) return set('loading');
    if (img.naturalWidth > 0) return loaded();
    // Loaded before this ran, and a picture without a size of its own looks the same as a broken one.
    img.decode().then(loaded, () => img.complete && failed());
    return undefined;
  };
  img.addEventListener('load', loaded);
  img.addEventListener('error', failed);
  const changed = new MutationObserver(look);
  changed.observe(img, { attributes: true, attributeFilter: ['src'] });
  look();
  return () => {
    changed.disconnect();
    img.removeEventListener('load', loaded);
    img.removeEventListener('error', failed);
  };
}
