/** What the four example pages share: which example to show, and how the frame around it behaves. */
import '../theme-query.ts';

const name = new URLSearchParams(location.search).get('name') ?? '';

/** The module of the example the address names, out of the modules of one framework. */
export async function example<M>(modules: Record<string, () => Promise<unknown>>): Promise<M> {
  const load = modules[Object.keys(modules).find((path) => path.slice(path.lastIndexOf('/') + 1).split('.')[0] === name) ?? ''];
  if (!load) throw new RangeError(`no example named ${name}`);
  document.title = `${name}, ${document.title}`;
  return (await load()) as M;
}

export const root = document.getElementById('root') as HTMLElement;

// The links of the examples lead to pages of an app that is not here.
addEventListener('click', (event) => (event.target as Element).closest('a[href]') && event.preventDefault(), true);

// The frame is as high as what it shows, and its two border lines. One with room for a list or a dialog keeps it.
const frame = window.frameElement as HTMLElement | null;
if (frame) {
  document.documentElement.toggleAttribute('data-opens', frame.hasAttribute('data-opens'));
  new ResizeObserver(() => frame.style.setProperty('--site-part-height', `${root.offsetHeight + 2}px`)).observe(root);
}
