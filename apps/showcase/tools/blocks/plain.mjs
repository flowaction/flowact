// Puts the small helpers of a block where they are used: an arrow function that draws, an element kept in a constant,
// and a function that makes a style. Vue and Angular have no place for them in a template.
import { bare, hasJsx, isFunction, isJsx, no, program, some, ts, writer } from './read.mjs';

const isStyle = (node) => ts.isJsxAttribute(node) && node.name.getText() === 'style';
/** `fn` as it is used: what it takes and what it gives. */
const gives = (fn) => {
  if (!ts.isBlock(fn.body)) return { consts: [], value: bare(fn.body) };
  const consts = [];
  for (const one of fn.body.statements) {
    if (ts.isReturnStatement(one)) return { consts, value: bare(one.expression) };
    if (!ts.isVariableStatement(one)) no(one, 'a step in a helper');
    consts.push(...one.declarationList.declarations);
  }
  return no(fn, 'a helper without a return');
};

function once(file, checker, { consts: listConsts }) {
  const at = (id) => (ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id));
  const inStyle = new Set();
  const styleCalls = (node) => {
    if (isStyle(node) && node.initializer.expression) some(node.initializer.expression, (one) => { if (ts.isCallExpression(one) && ts.isIdentifier(one.expression) && (bare(one.parent) === one || true) && !ts.isPropertyAssignment(one.parent) && !ts.isTemplateSpan(one.parent)) inStyle.add(at(one.expression)); return false; });
    ts.forEachChild(node, styleCalls);
  };
  styleCalls(file);

  const helpers = new Map();
  const find = (node, list) => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = bare(node.initializer);
      const symbol = ts.isIdentifier(node.name) && checker.getSymbolAtLocation(node.name);
      if (isFunction(init) && symbol && (gives2(init, hasJsx) || inStyle.has(symbol))) helpers.set(symbol, { fn: init, node });
      else if (isJsx(init) && symbol) helpers.set(symbol, { value: init, node });
      else if (symbol && ts.isArrayLiteralExpression(stripped(init)) && some(init, isJsx) && list !== 'top') helpers.set(symbol, { value: init, node });
      else if (listConsts && list === 'each') for (const [id, path] of leaves(node.name, init.getText(), init)) helpers.set(checker.getSymbolAtLocation(id), { text: path, from: init, node });
    }
    const each = isFunction(node) && ts.isCallExpression(node.parent) && ts.isPropertyAccessExpression(node.parent.expression) && node.parent.expression.name.text === 'map' && hasJsx(node) ? 'each' : isFunction(node) ? 'function' : list;
    ts.forEachChild(node, (child) => find(child, each));
  };
  const gives2 = (fn, test) => (ts.isBlock(fn.body) ? fn.body.statements.some((one) => ts.isReturnStatement(one) && one.expression && test(one.expression)) : test(fn.body));
  find(file, 'top');
  if (!helpers.size) return undefined;

  const uses = [];
  const collect = (node) => {
    let inner = false;
    ts.forEachChild(node, (child) => { inner = collect(child) || inner; });
    let use;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = (ts.isJsxElement(node) ? node.openingElement : node).tagName;
      if (ts.isIdentifier(name) && helpers.has(checker.getSymbolAtLocation(name))) use = { node, helper: helpers.get(checker.getSymbolAtLocation(name)) };
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && helpers.get(at(node.expression))?.fn) use = { node, helper: helpers.get(at(node.expression)) };
    else if (ts.isIdentifier(node) && helpers.has(at(node)) && !helpers.get(at(node)).fn && !(ts.isVariableDeclaration(node.parent) && node.parent.name === node) && !ts.isBindingElement(node.parent)) use = { node, helper: helpers.get(at(node)) };
    if (use && !inner) uses.push(use);
    return inner || !!use;
  };
  collect(file);

  const edits = [];
  if (!uses.length) {
    // Nothing is left that uses them.
    const gone = new Set([...helpers.values()].map(({ node }) => node));
    for (const node of gone) {
      const list = node.parent;
      const kept = list.declarations.filter((one) => !gone.has(one));
      if (kept.length) { if (list.declarations[0] === node || !edits.some(([from]) => from === list.getStart())) edits.push([list.getStart(), list.end, `const ${kept.map((one) => one.getText()).join(', ')}`]); }
      else if (list.declarations[0] === node) edits.push([list.parent.getFullStart(), list.parent.end, '']);
    }
    return edit(file.text, edits);
  }
  const later = new Set(uses.map(({ node }) => node));
  void later;
  for (const { node, helper } of uses) edits.push([node.getStart(), node.end, put(node, helper)]);
  return edit(file.text, edits);

  /** Every name a pattern binds, with what it stands for. */
  function leaves(name, text, value) {
    if (!name) return [];
    if (ts.isIdentifier(name)) return [[name, text, value]];
    const from = value && bare(value);
    return name.elements.flatMap((one, i) => {
      if (ts.isOmittedExpression(one)) return [];
      if (one.initializer || one.dotDotDotToken) no(one, 'a default or a rest in a helper');
      if (ts.isArrayBindingPattern(name)) return from && ts.isArrayLiteralExpression(from) && from.elements[i] ? leaves(one.name, from.elements[i].getText(), from.elements[i]) : leaves(one.name, `${paren(text, from)}[${i}]`);
      const key = (one.propertyName ?? one.name).text;
      const own = from && ts.isObjectLiteralExpression(from) && from.properties.find((p) => p.name?.text === key);
      if (own) return leaves(one.name, ts.isShorthandPropertyAssignment(own) ? own.name.text : own.initializer.getText(), ts.isShorthandPropertyAssignment(own) ? own.name : own.initializer);
      return leaves(one.name, `${paren(text, from)}.${key}`);
    });
  }

  function put(use, helper) {
    if (helper.text !== undefined) return inPlace(use, helper.text, helper.from);
    if (helper.value) return asIs(use, helper.value.getText(), helper.value);
    const { fn } = helper;
    const given = new Map();
    const bind = (name, text, value, extra = {}) => { for (const [id, path, from] of leaves(name, text, value)) given.set(checker.getSymbolAtLocation(id), { text: path, from, ...extra }); };
    if (ts.isCallExpression(use)) fn.parameters.forEach((param, i) => bind(param.name, use.arguments[i]?.getText() ?? 'undefined', use.arguments[i]));
    else {
      const opening = ts.isJsxElement(use) ? use.openingElement : use;
      const attrs = new Map(opening.attributes.properties.map((one) => [one.name.getText(), one.initializer ? (ts.isStringLiteral(one.initializer) ? one.initializer : one.initializer.expression) : true]));
      const [param] = fn.parameters;
      for (const one of param ? param.name.elements : []) {
        const key = (one.propertyName ?? one.name).text;
        if (key === 'children') { given.set(checker.getSymbolAtLocation(one.name), { kids: file.text.slice(use.openingElement.end, use.closingElement.getStart()) }); continue; }
        const value = attrs.get(key);
        if (value === true || value === undefined) given.set(checker.getSymbolAtLocation(one.name), { text: String(value), always: value === true });
        else bind(one.name, value.getText(), value);
      }
    }
    const { consts, value } = gives(fn);
    const body = writer((node, write) => {
      if (ts.isJsxExpression(node) && node.expression && ts.isIdentifier(bare(node.expression))) {
        const kid = given.get(checker.getSymbolAtLocation(bare(node.expression)));
        if (kid?.kids !== undefined) return kid.kids;
      }
      if (ts.isConditionalExpression(node) && ts.isIdentifier(node.condition)) {
        const known = given.get(checker.getSymbolAtLocation(node.condition));
        if (known && 'always' in known) return write(known.always ? node.whenTrue : node.whenFalse);
      }
      if (!ts.isIdentifier(node) || (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) || (ts.isPropertyAssignment(node.parent) && node.parent.name === node)) return undefined;
      const set = given.get(at(node));
      if (!set) return undefined;
      if (set.text === undefined) no(node, 'children');
      return ts.isShorthandPropertyAssignment(node.parent) ? `${node.text}: ${set.text}` : inPlace(node, set.text, set.from);
    });
    for (const one of consts) { const text = body(one.initializer); for (const [id, path] of leaves(one.name, text, undefined)) given.set(checker.getSymbolAtLocation(id), { text: path, from: ts.isIdentifier(one.name) ? one.initializer : undefined }); }
    captured(fn, given);
    return asIs(use, body(value), value);
  }
  /** A name of what is put in must not mean something else there. */
  function captured(fn, given) {
    const own = new Set();
    some(fn.body, (one) => { if (isFunction(one)) for (const p of one.parameters) some(p.name, (id) => { if (ts.isIdentifier(id)) own.add(id.text); return false; }); return false; });
    for (const { from } of given.values()) if (from) some(from, (one) => { if (ts.isIdentifier(one) && own.has(one.text) && !(ts.isPropertyAccessExpression(one.parent) && one.parent.name === one) && !ts.isPropertyAssignment(one.parent) && !inside(checker.getSymbolAtLocation(one), from)) no(one, `the name ${one.text} means two things`); return false; });
  }
}
const inside = (symbol, node) => symbol?.declarations?.some((one) => one.pos >= node.pos && one.end <= node.end && one.getSourceFile() === node.getSourceFile());
const stripped = (node) => { let one = bare(node); while (ts.isAsExpression(one)) one = bare(one.expression); return one; };
const short = (from) => !from || ts.isIdentifier(from) || ts.isPropertyAccessExpression(from) || ts.isCallExpression(from) || ts.isElementAccessExpression(from) || ts.isLiteralExpression(from) || ts.isTemplateExpression(from) || ts.isArrayLiteralExpression(from) || ts.isNonNullExpression(from) || ts.isParenthesizedExpression(from);
const paren = (text, from) => (short(from) ? text : `(${text})`);
/** A value in the place of a name. */
function inPlace(node, text, from) {
  const { parent } = node;
  if (ts.isShorthandPropertyAssignment(parent)) return `${node.text}: ${text}`;
  const alone = ts.isJsxExpression(parent) || ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent) || ts.isTemplateSpan(parent) || (ts.isCallExpression(parent) && parent.expression !== node) || ts.isArrayLiteralExpression(parent) || (ts.isElementAccessExpression(parent) && parent.expression !== node) || ts.isParenthesizedExpression(parent) || (ts.isConditionalExpression(parent) && from && !ts.isArrowFunction(from) && parent.condition !== node);
  return alone ? text : paren(text, from);
}
/** What a helper gives in the place of its use: an element among elements stands as it is, a value wants braces. */
function asIs(use, text, value) {
  const { parent } = use;
  if (ts.isJsxElement(parent) || ts.isJsxFragment(parent)) return isJsx(value) ? text : `{${text}}`;
  if (ts.isJsxExpression(parent) && isJsx(value) && !ts.isJsxAttribute(parent.parent)) return text;
  return short(value) || isJsx(value) || ts.isJsxExpression(parent) || ts.isPropertyAssignment(parent) ? text : `(${text})`;
}
const edit = (text, edits) => [...edits].sort((a, b) => b[0] - a[0]).reduce((all, [from, to, put]) => all.slice(0, from) + put + all.slice(to), text);

export function plain(names, options = {}) {
  const texts = new Map();
  const failed = new Map();
  let made = program(names, texts);
  let open = names;
  for (let round = 0; open.length; round++) {
    if (round > 12) throw new Error(`no end in ${open}`);
    open = open.filter((name) => {
      try {
        const next = once(made.file(name), made.checker, options);
        if (next === undefined || next === made.file(name).text) return false;
        texts.set(name, next);
        return true;
      } catch (error) {
        if (error.constructor.name !== 'ByHand') throw Object.assign(error, { message: `${name}: ${error.message}` });
        failed.set(name, error);
        return false;
      }
    });
    if (open.length) made = program(names, texts, made.program);
  }
  return { ...made, failed, texts };
}
