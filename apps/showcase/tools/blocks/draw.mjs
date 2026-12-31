// Walks what a component draws and hands each thing to a dialect, which writes it for one framework.
import { bare, hasJsx, isFunction, isJsx, no, ts } from './read.mjs';

const nothing = (node) => ['null', 'undefined', 'false', "''"].includes(node.getText());
const HTML = { className: 'class', htmlFor: 'for', tabIndex: 'tabindex', dateTime: 'datetime', noValidate: 'novalidate', strokeWidth: 'stroke-width', strokeLinecap: 'stroke-linecap', strokeLinejoin: 'stroke-linejoin', strokeDasharray: 'stroke-dasharray', fillOpacity: 'fill-opacity', autoComplete: 'autocomplete' };
export const native = (tag) => /^[a-z]/.test(tag);

export function drawer(d) {
  /** A key of a list item, and the attributes without it. */
  const take = (opening) => {
    const tag = opening.tagName.getText();
    const attrs = [];
    let key;
    for (const one of opening.attributes.properties) {
      if (ts.isJsxSpreadAttribute(one)) {
        let from = bare(one.expression);
        const when = ts.isBinaryExpression(from) ? from.left : undefined;
        if (when) from = bare(from.right);
        if (!ts.isObjectLiteralExpression(from)) no(one, 'a spread');
        for (const set of from.properties) attrs.push({ name: set.name.text, own: set.name.text, node: set, value: bare(set.initializer), when });
        continue;
      }
      const name = one.name.getText();
      const init = one.initializer;
      const value = init && (ts.isStringLiteral(init) ? init : bare(init.expression));
      if (name === 'key') key = value;
      else attrs.push({ name: native(tag) ? (HTML[name] ?? name) : name === 'className' ? 'class' : name, own: name, node: one, value, text: value && (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) ? value.text : undefined, plain: !init, literal: !!init && ts.isStringLiteral(init) });
    }
    return { tag, attrs, key };
  };
  // As JSX reads text: a line break and the spaces around it are nothing beside words, and layout between elements.
  const words = (text, first, last) => (text.trim() ? d.text(text.replace(/^\s*\n\s*|\s*\n\s*$/g, '').replace(/\s*\n\s*/g, ' '), first, last) : text.includes('\n') ? text : d.space(text, first, last));
  const kids = (list) => list.map((child, i) => (ts.isJsxText(child) ? words(child.text, i === 0, i === list.length - 1) : ts.isJsxExpression(child) ? (child.expression ? value(child.expression) : '') : node(child))).join('');
  const inside = (list) => list.filter((child) => !ts.isJsxText(child) || child.text.trim());

  /** `listed` is true for the element of a list, whose key the list has. Elsewhere a new key makes a new element. */
  function node(given, extra = [], listed = false) {
    const one = bare(given);
    const key = !listed && !ts.isJsxFragment(one) && take(one.openingElement ?? one).key;
    if (key && !ts.isStringLiteral(key)) return d.keyed(key, (more = []) => node(one, [...extra, ...more], true));
    if (ts.isJsxFragment(one)) return kids(one.children);
    if (ts.isJsxSelfClosingElement(one)) { const { tag, attrs } = take(one); return d.element(tag, [...attrs, ...extra], undefined, one); }
    const { tag, attrs } = take(one.openingElement);
    if (tag === 'Fragment') return kids(one.children);
    const only = inside(one.children);
    const fn = only.length === 1 && ts.isJsxExpression(only[0]) && only[0].expression && isFunction(bare(only[0].expression)) ? bare(only[0].expression) : undefined;
    return d.element(tag, [...attrs, ...extra], fn ? { fn } : { drawn: kids(one.children), list: one.children }, one);
  }

  const and = (one) => ts.isBinaryExpression(one) && one.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken;
  /** The ways a condition can go: each with its test, the last without one. */
  function branches(one) {
    if (nothing(one)) return [];
    if (and(one)) return [{ test: one.left, node: bare(one.right) }];
    if (ts.isConditionalExpression(one) && hasJsx(one)) return [{ test: one.condition, node: bare(one.whenTrue) }, ...branches(bare(one.whenFalse))];
    return [{ node: one }];
  }

  /** What a pair of braces shows. */
  function value(given, listed = false) {
    const one = bare(given);
    if (isJsx(one)) return node(one, [], listed);
    if (nothing(one)) return '';
    if (hasJsx(one) || d.draws?.(one)) {
      if (ts.isConditionalExpression(one) || and(one)) return d.choose(branches(one), listed);
      if (ts.isCallExpression(one) && ts.isPropertyAccessExpression(one.expression) && one.expression.name.text === 'map' && isFunction(one.arguments[0])) return each(one);
      const own = d.draws?.(one);
      if (own !== undefined) return own;
      no(one, 'something drawn');
    }
    if (and(one)) return d.show(one.right, one.left);
    if (ts.isStringLiteral(one)) return one.text.trim() ? d.text(one.text, true, true) : d.space(one.text, true, true);
    return d.show(one);
  }

  /** The constants at the head of a function that draws, and what it draws. */
  function body(fn) {
    if (!ts.isBlock(fn.body)) return { consts: [], drawn: bare(fn.body) };
    const consts = [];
    let drawn;
    for (const one of fn.body.statements) {
      if (ts.isReturnStatement(one)) drawn = bare(one.expression);
      else if (ts.isVariableStatement(one)) for (const c of one.declarationList.declarations) consts.push(c);
      else no(one, 'a step inside a list');
    }
    return { consts, drawn };
  }

  function each(call) {
    const fn = call.arguments[0];
    const { consts, drawn } = body(fn);
    const opening = ts.isJsxElement(drawn) ? drawn.openingElement : ts.isJsxSelfClosingElement(drawn) ? drawn : undefined;
    const tagged = opening ?? branches(drawn).map(({ node: one }) => one.openingElement ?? one).find((one) => one.attributes);
    const key = tagged ? take(tagged).key : undefined;
    return d.each({ list: call.expression.expression, item: fn.parameters[0]?.name, index: fn.parameters[1]?.name, key, consts, drawn, body: (extra) => (extra ? node(drawn, extra, true) : value(drawn, true)), fn });
  }
  return { node, value, body, kids, one: (given) => isJsx(bare(given)) && !ts.isJsxFragment(bare(given)) && (bare(given).openingElement ?? bare(given)).tagName.getText() !== 'Fragment' };
}
