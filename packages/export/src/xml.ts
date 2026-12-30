/**
 * Pull tokenizer for XML: elements, attributes, text, CDATA. A DOCTYPE is refused, so no entity can be declared and
 * only the five predefined entities and character references are expanded. Checks that tags nest; does not validate
 * names or namespaces. `start` and `end` index the string as given (CRLF kept), so a reader can slice the source of
 * every token; line ends are normalized only in `text` and `attr()`.
 */
import { ImportError } from './sheet.ts';

export type XmlToken = 'open' | 'close' | 'text' | 'end';

const PREDEFINED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const bad = (why: string) => new ImportError('bad-xml', `XML: ${why}`);

/** Expands entity and character references; any other `&` is malformed. */
export function decodeXml(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&([^;&<]*)(;?)/g, (_, ref: string, semi: string) => {
    if (!semi) throw bad(`unterminated reference &${ref}`);
    if (ref[0] !== '#') {
      const text = PREDEFINED[ref];
      if (text === undefined) throw bad(`undeclared entity &${ref};`);
      return text;
    }
    const code = /^#x[0-9a-fA-F]{1,6}$/.test(ref) ? parseInt(ref.slice(2), 16) : /^#[0-9]{1,7}$/.test(ref) ? parseInt(ref.slice(1), 10) : -1;
    if (code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) throw bad(`bad character reference &${ref};`);
    return String.fromCodePoint(code);
  });
}

/** XML end-of-line handling: CRLF and a lone CR read as LF, before references expand, so `&#13;` stays a CR. */
const lf = (s: string) => (s.includes('\r') ? s.replace(/\r\n?/g, '\n') : s);

const localName = (qname: string) => qname.slice(qname.indexOf(':') + 1);

export class XmlScanner {
  /** Local name (prefix dropped) of the element just opened or closed. */
  name = '';
  /** Local name of the element that holds it, empty at the document root: what tells `col` from `xdr:col`'s neighbour. */
  parent = '';
  /** Decoded text of the last `text` token. */
  text = '';
  /** Offset in the source of the last token's first character. */
  start = 0;
  /** Offset in the source just past the last token. A self-closing tag's `close` is empty at the tag's end. */
  end = 0;
  readonly #xml: string;
  readonly #stack: string[] = [];
  #attrSource = '';
  #attrs: Map<string, string> | null = null;
  #pendingClose = false;

  constructor(xml: string) {
    this.#xml = xml;
  }

  /** The next token. A self-closing tag yields `open` and then `close`. */
  next(): XmlToken {
    const xml = this.#xml;
    if (this.#pendingClose) {
      this.#pendingClose = false;
      this.start = this.end;
      return 'close';
    }
    for (;;) {
      const at = this.end;
      this.start = at;
      if (at >= xml.length) {
        if (this.#stack.length) throw bad(`<${this.#stack.at(-1)}> is never closed`);
        return 'end';
      }
      if (xml.charCodeAt(at) !== 0x3c) {
        const lt = xml.indexOf('<', at);
        this.end = lt < 0 ? xml.length : lt;
        this.text = decodeXml(lf(xml.slice(at, this.end)));
        return 'text';
      }
      if (xml.startsWith('<?', at)) {
        this.end = this.#after('?>', at);
        continue;
      }
      if (xml.startsWith('<!--', at)) {
        this.end = this.#after('-->', at);
        continue;
      }
      if (xml.startsWith('<![CDATA[', at)) {
        this.end = this.#after(']]>', at);
        this.text = lf(xml.slice(at + 9, this.end - 3));
        return 'text';
      }
      if (xml.startsWith('<!DOCTYPE', at)) throw new ImportError('doctype', 'XML: a DOCTYPE is refused, so no entity can be declared or expanded');
      if (xml.startsWith('<!', at)) throw bad(`unexpected markup at ${at}`);
      if (xml.startsWith('</', at)) {
        this.end = this.#after('>', at);
        const qname = xml.slice(at + 2, this.end - 1).trim();
        if (this.#stack.pop() !== qname) throw bad(`</${qname}> at ${at} closes nothing open`);
        this.name = localName(qname);
        this.parent = localName(this.#stack.at(-1) ?? '');
        return 'close';
      }
      return this.#openTag(at);
    }
  }

  /** A decoded attribute of the element just opened, matched by local name. */
  attr(name: string): string | undefined {
    if (this.#attrs === null) {
      this.#attrs = new Map();
      for (const m of this.#attrSource.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        this.#attrs.set(localName(m[1]!), decodeXml((m[2] ?? m[3]!).replace(/\r\n?|[\t\n]/g, ' ')));
      }
    }
    return this.#attrs.get(name);
  }

  #openTag(at: number): XmlToken {
    const xml = this.#xml;
    let quote = 0;
    let end = at + 1;
    for (; end < xml.length; end++) {
      const c = xml.charCodeAt(end);
      if (quote) {
        if (c === quote) quote = 0;
      } else if (c === 0x22 || c === 0x27) quote = c;
      else if (c === 0x3e) break;
    }
    if (end >= xml.length) throw bad(`tag at ${at} never ends`);
    this.end = end + 1;
    const selfClosing = xml.charCodeAt(end - 1) === 0x2f;
    const body = xml.slice(at + 1, selfClosing ? end - 1 : end);
    const space = body.search(/\s/);
    const qname = space < 0 ? body : body.slice(0, space);
    if (qname === '') throw bad(`empty tag at ${at}`);
    this.name = localName(qname);
    this.parent = localName(this.#stack.at(-1) ?? '');
    this.#attrSource = space < 0 ? '' : body.slice(space);
    this.#attrs = null;
    if (selfClosing) this.#pendingClose = true;
    else this.#stack.push(qname);
    return 'open';
  }

  #after(terminator: string, from: number): number {
    const i = this.#xml.indexOf(terminator, from);
    if (i < 0) throw bad(`markup at ${from} never ends`);
    return i + terminator.length;
  }
}
