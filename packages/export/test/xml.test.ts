import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeXml, ImportError, XmlScanner, type XmlToken } from '@flowact/export';

const tokens = (xml: string) => {
  const s = new XmlScanner(xml);
  const out: [XmlToken, string, string][] = [];
  for (let t = s.next(); ; t = s.next()) {
    out.push([t, xml.slice(s.start, s.end), t === 'text' ? s.text : t === 'end' ? '' : s.name]);
    if (t === 'end') return out;
  }
};

test('element offsets point into the original CRLF text', () => {
  const xml = '<?xml version="1.0"?>\r\n<p:a x="1\r\n2">\r\n  <!-- c -->\r\n  <b>l1\r\nl2&#13;</b><c/><![CDATA[x\r\ny]]>\r</p:a>\r\n';
  assert.deepEqual(tokens(xml), [
    ['text', '\r\n', '\n'],
    ['open', '<p:a x="1\r\n2">', 'a'],
    ['text', '\r\n  ', '\n  '],
    ['text', '\r\n  ', '\n  '],
    ['open', '<b>', 'b'],
    ['text', 'l1\r\nl2&#13;', 'l1\nl2\r'],
    ['close', '</b>', 'b'],
    ['open', '<c/>', 'c'],
    ['close', '', 'c'],
    ['text', '<![CDATA[x\r\ny]]>', 'x\ny'],
    ['text', '\r', '\n'],
    ['close', '</p:a>', 'a'],
    ['text', '\r\n', '\n'],
    ['end', '', ''],
  ]);
  const s = new XmlScanner(xml);
  while (s.next() !== 'open');
  assert.equal(s.attr('x'), '1 2', 'an attribute CRLF reads as one space');
  for (let t = s.next(); t !== 'end'; t = s.next()) if (t === 'close' && s.name === 'c') assert.equal(s.start, xml.indexOf('<c/>') + 4, 'a self-closing close sits at the tag end');
  assert.equal(s.start, xml.length);
});

test('refuses malformed XML with a typed error', () => {
  for (const [xml, code] of [
    ['<a><b></a>', 'bad-xml'],
    ['<a>', 'bad-xml'],
    ['<a x="1>', 'bad-xml'],
    ['<a>&nbsp;</a>', 'bad-xml'],
    ['<a><!-- x</a>', 'bad-xml'],
    ['<!DOCTYPE a [<!ENTITY e "x">]><a>&e;</a>', 'doctype'],
  ] as const) {
    assert.throws(() => tokens(xml), (e: unknown) => e instanceof ImportError && e.code === code, xml);
  }
  assert.throws(() => decodeXml('a & b'), (e: unknown) => e instanceof ImportError && e.code === 'bad-xml');
  assert.throws(() => tokens('<a>\r\n</b>'), /<\/b> at 5 closes nothing open/, 'the error offset is in the original text');
});
