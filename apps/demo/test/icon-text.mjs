// Screen text with each shown icon read as the glyph it replaced: a toggle chevron as ▸ (◂ in
// right-to-left text) or ▾ when open, sort arrows as ▲ and ▼, the column menu as ⋮, a remove mark as ×. A hidden icon
// (a leaf's toggle, the sort arrow not in use) reads as nothing. Tests that compared glyph text keep their expectations.

/** Text of `node` with its icons as glyphs. Runs in the page. */
function iconText(node) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return '';
  if (node.matches('svg.fs-icon')) {
    if (getComputedStyle(node).display === 'none') return '';
    const name = node.dataset.fsIcon;
    if (name === 'chevron-right') return node.hasAttribute('data-open') ? '▾' : getComputedStyle(node).direction === 'rtl' ? '◂' : '▸';
    return { 'arrow-up': '▲', 'arrow-down': '▼', 'more-vertical': '⋮', x: '×' }[name] ?? '';
  }
  return [...node.childNodes].map(iconText).join('');
}

/** Defines `window.iconText` in `page` (a page or frame). Runs outside the page's CSP. */
export const installIconText = (page) => page.evaluate(`window.iconText = ${iconText}`);
