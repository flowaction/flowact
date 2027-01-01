/** Turns HTML nobody vouches for into nodes that are safe to show. Run it on everything that comes from a person, a model or a database. */
import DOMPurify from 'dompurify';

const ALLOWED_TAGS = ['p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'code', 'pre', 'a', 'ul', 'ol', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td'];

/**
 * Only the formats above, and links to the web and to mail. No images: the address of a picture can carry what the
 * reader wrote to a stranger. The result is nodes and not text, so a page that enforces Trusted Types takes it. A policy
 * that lists names, `trusted-types dompurify`, needs that one.
 */
export function safeNodes(html: string): DocumentFragment {
  const nodes = DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR: ['href', 'start', 'align'], ADD_URI_SAFE_ATTR: ['start', 'align'], ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i, ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, RETURN_DOM_FRAGMENT: true }) ?? new DocumentFragment();
  // A link that lost its address is text.
  for (const link of nodes.querySelectorAll('a:not([href])')) link.replaceWith(...link.childNodes);
  return nodes;
}
