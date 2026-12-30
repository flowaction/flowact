const adopted = new WeakMap<Document | ShadowRoot, Set<string>>();

/**
 * Adds `css` to the root node of `el`, its shadow root or else its document, once per root and text: a constructed
 * `CSSStyleSheet` in `adoptedStyleSheets`. A strict CSP (`style-src 'self'`) blocks a `<style>` element and allows this.
 * The sheet stays while the root lives, so destroying one component leaves the rules another one shares.
 */
export function adoptStyle(el: Element, css: string): void {
  const node = el.getRootNode();
  const root = 'adoptedStyleSheets' in node ? (node as Document | ShadowRoot) : el.ownerDocument;
  let texts = adopted.get(root);
  if (!texts) adopted.set(root, (texts = new Set()));
  if (texts.has(css)) return;
  texts.add(css);
  // A sheet made by another window's constructor cannot be adopted here (an iframe's document).
  const sheet = new el.ownerDocument.defaultView!.CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}
