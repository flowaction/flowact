const SVG_NS = 'http://www.w3.org/2000/svg';

/** A `marker` `id` that draws the head of a link line, in `color` unless the view's CSS gives one. */
export function arrowMarker(doc: Document, id: string, color?: string): SVGMarkerElement {
  const m = doc.createElementNS(SVG_NS, 'marker');
  m.id = id;
  for (const [k, v] of Object.entries({ viewBox: '0 0 7 8', refX: '7', refY: '4', markerWidth: '3.5', markerHeight: '4', orient: 'auto' })) m.setAttribute(k, v);
  const p = doc.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M0,0L7,4L0,8z');
  if (color) p.style.fill = color;
  m.append(p);
  return m;
}
