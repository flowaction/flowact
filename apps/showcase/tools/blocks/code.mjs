// The code of a block, with the state of React written as the state of another framework.
import { bare, isFunction, kept, no, some, ts, writer } from './read.mjs';

const REACT_TYPES = /^(CSSProperties|ReactNode|Fragment|useState|useMemo|useEffect|useRef|useCallback|useSyncExternalStore)$/;

/**
 * `lang.get(name, kind, drawing)` reads a name of the component, `lang.set(name, text, drawing)` writes a state,
 * `lang.emit(name)` is what a call of an `onSomething` prop becomes. `drawing` is true in a template.
 */
export function coder(scope, checker, lang) {
  let before = new Map();
  let drawing = false;
  const at = (id) => (ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id));
  const isSet = (node) => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && !!scope.setterOf(node.expression);
  const isRef = (node) => ts.isPropertyAccessExpression(node) && node.name.text === 'current' && ts.isIdentifier(node.expression) && ['element', 'ref', 'engine'].includes(scope.kindOf(node.expression));
  const later = (node) => { for (let one = node.parent; one; one = one.parent) if (isFunction(one) && !lang.inPlace(one)) return one !== scope.fn; return false; };

  function put(call) {
    const name = scope.setterOf(call.expression);
    const near = checker.resolveName(name, call, ts.SymbolFlags.Value, true);
    if (near && !scope.kindOf(near.declarations[0].name ?? near.declarations[0])) no(call, `a state behind another ${name}`);
    const arg = call.arguments[0] && bare(call.arguments[0]);
    if (!arg || arg.getText() === 'undefined') return lang.set(name, 'undefined', drawing);
    if (!isFunction(arg)) return lang.set(name, ex(call.arguments[0]), drawing);
    if (lang.update) return lang.update(name, ex(arg), drawing);
    const param = arg.parameters[0].name;
    const now = lang.get(name, 'state', drawing);
    if (ts.isBlock(arg.body) || !ts.isIdentifier(param)) return lang.set(name, `(${ex(arg)})(${now})`, drawing);
    const own = checker.getSymbolAtLocation(param);
    const text = writer((node) => (ts.isIdentifier(node) && at(node) === own ? (ts.isShorthandPropertyAssignment(node.parent) ? `${node.text}: ${now}` : now) : swap(node)))(bare(arg.body));
    return lang.set(name, text, drawing);
  }
  /** What an expression does, one step after the other. */
  function steps(given) {
    const node = bare(given);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.CommaToken) return [...steps(node.left), ...steps(node.right)];
    if (isSet(node)) return [`${put(node)};`];
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && acts(node.right)) {
      const inner = steps(node.right);
      return [`if (${ex(node.left)}) ${inner.length > 1 ? `{ ${inner.join(' ')} }` : inner[0]}`];
    }
    if (ts.isVoidExpression(node)) return [`void ${ex(node.expression)};`];
    return [`${ex(node)};`];
  }
  const acts = (given) => {
    const node = bare(given);
    return isSet(node) || (ts.isBinaryExpression(node) && ((node.operatorToken.kind === ts.SyntaxKind.CommaToken && (acts(node.left) || acts(node.right))) || (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && acts(node.right))));
  };

  function fn(node) {
    const names = [...kept(node, scope)];
    const block = ts.isBlock(node.body);
    if (!names.length && (block || !acts(node.body))) return undefined;
    const outer = before;
    const wasDrawing = drawing;
    const heads = names.map((name) => { let kind; some(node.body, (one) => { if (ts.isIdentifier(one) && one.text === name && scope.kindOf(one)) kind = scope.kindOf(one); return false; }); return `const ${name}Before = ${outer.get(name) ?? lang.get(name, kind, drawing)};`; });
    before = new Map([...outer, ...names.map((name) => [name, `${name}Before`])]);
    const head = writer(swap);
    const { text } = node.getSourceFile();
    let open = '';
    let from = node.getStart();
    for (const param of node.parameters) { open += text.slice(from, param.getStart()) + head(param); from = param.end; }
    open += text.slice(from, block ? node.body.getStart() : node.equalsGreaterThanToken.end);
    let out;
    if (block) {
      const first = node.body.statements[0];
      const gap = /\n( *)$/.exec(text.slice(0, first.getStart()));
      out = `${open}{${heads.map((one) => (gap ? `\n${gap[1]}${one}` : ` ${one}`)).join('')}${ex(node.body).slice(1)}`;
    } else out = `${open} { ${[...heads, ...steps(node.body)].join(' ')} }`;
    before = outer;
    drawing = wasDrawing;
    return out;
  }

  const swap = (node) => {
    if (ts.isExpressionStatement(node) && !ts.isAwaitExpression(node.expression) && acts(node.expression)) {
      const all = steps(node.expression);
      return all.length > 1 && !ts.isBlock(node.parent) ? `{ ${all.join(' ')} }` : all.join(' ');
    }
    if (ts.isReturnStatement(node) && node.expression && acts(node.expression)) {
      const text = `${steps(node.expression).join(' ')} return;`;
      return ts.isIfStatement(node.parent) ? `{ ${text} }` : text;
    }
    if (isSet(node)) return lang.inside ? lang.inside(put(node)) : put(node);
    if (isFunction(node)) return fn(node);
    if (isRef(node)) return lang.get(node.expression.text, scope.kindOf(node.expression), drawing, node);
    if (ts.isTypeNode(node)) return lang.type?.(node, drawing);
    if (ts.isIdentifier(node)) {
      if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) return undefined;
      if ((ts.isPropertyAssignment(node.parent) || ts.isBindingElement(node.parent)) && (node.parent.name === node || node.parent.propertyName === node)) return undefined;
      const set = scope.setterOf(node);
      const known = set && !drawing && checker.typeToString(checker.getTypeAtLocation(node).getCallSignatures()[0]?.parameters[0] ? checker.getTypeOfSymbolAtLocation(scope.stateOf(node), node) : checker.getAnyType());
      // The state itself may be called `next`.
      const param = set === 'next' ? 'value' : 'next';
      if (set) return `(${param}${/^(string|number|boolean)$/.test(known) ? `: ${known}` : ''}) => ${lang.block?.(lang.set(set, param, drawing)) ?? `{ ${lang.set(set, param, drawing)}; }`}`;
      const kind = scope.kindOf(node);
      let text;
      const near = !kind && drawing ? lang.bound?.(at(node), node) : undefined;
      if (near !== undefined) return ts.isShorthandPropertyAssignment(node.parent) ? (near === node.text ? undefined : `${node.text}: ${near}`) : near;
      if (kind === 'store') text = !later(node) && ts.isPropertyAccessExpression(node.parent) ? lang.live(drawing) : lang.get(node.text, 'member', drawing);
      else if (kind === 'prop' && /^on[A-Z]/.test(node.text) && ts.isCallExpression(node.parent) && node.parent.expression === node && lang.emit) return lang.emit(node.text, drawing);
      else if (kind) text = (['state', 'derived'].includes(kind) && before.get(node.text)) || lang.get(node.text, kind, drawing, node);
      else if (drawing && lang.outer && isOuter(at(node))) text = lang.outer(node.text);
      if (text === undefined || text === node.text) return undefined;
      return ts.isShorthandPropertyAssignment(node.parent) ? `${node.text}: ${text}` : text;
    }
    return lang.swap?.(node, ex, drawing);
  };
  const isOuter = (symbol) => symbol?.declarations?.some((one) => { let node = one; while (node.parent && !ts.isSourceFile(node.parent)) { if (isFunction(node.parent)) return false; node = node.parent; } return node.getSourceFile() === scope.fn.getSourceFile(); });
  const ex = writer((node) => swap(node));
  return {
    ex,
    /** In a template. */
    seen: (node) => { const was = drawing; drawing = true; try { return ex(node); } finally { drawing = was; } },
    steps: (node) => { const was = drawing; drawing = true; try { return steps(node); } finally { drawing = was; } },
    acts, isSet, at, put,
    keeps: (node) => kept(node, scope).size > 0,
  };
}

/** What stands outside the components and is used by `text`, in its order, with what that uses in turn. */
export function around(parts, node, checker) {
  const wanted = new Set();
  const visit = (from) => {
    some(from, (id) => {
      if (!ts.isIdentifier(id)) return false;
      const symbol = ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id);
      for (const one of parts) if (one.kind === 'top' && !wanted.has(one) && symbol?.declarations?.some((d) => d.getSourceFile() === one.node.getSourceFile() && d.pos >= one.node.pos && d.end <= one.node.end)) { wanted.add(one); visit(one.node); }
      return false;
    });
  };
  visit(node);
  return parts.filter((one) => wanted.has(one));
}

/** The imports whose names stand in `text`. `move` says where a module of React lives in the other framework. */
export function imports(parts, text, move, extra = new Map()) {
  const from = new Map([...extra].map(([module, names]) => [module, new Map([...names].map((name) => [name, name]))]));
  const has = (name, text) => new RegExp(`(?<![\\w$]|(?<!\\.)\\.)${name.replace('$', '\\$')}(?![\\w$])`).test(text);
  for (const { node } of parts.filter(({ kind }) => kind === 'import')) {
    for (const one of node.importClause.namedBindings.elements) {
      const name = one.name.text;
      const type = node.importClause.isTypeOnly || one.isTypeOnly;
      // A type is not meant by a text that is the same word.
      if (REACT_TYPES.test(name) || !has(name, type ? text.replaceAll(`'${name}'`, '') : text)) continue;
      const [module, own] = move(node.moduleSpecifier.text, one.propertyName?.text ?? name);
      if (!from.has(module)) from.set(module, new Map());
      from.get(module).set(name, `${type ? 'type ' : ''}${own === name ? name : `${own} as ${name}`}`);
    }
  }
  return [...from].map(([module, names]) => {
    const list = [...names.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { sensitivity: 'base' })).map(([, text]) => text);
    return list.every((one) => one.startsWith('type ')) ? `import type { ${list.map((one) => one.slice(5)).join(', ')} } from '${module}';` : `import { ${list.join(', ')} } from '${module}';`;
  });
}

/** What a state, a value kept once or a helper starts with. */
export const first = (part, ex) => {
  if (!part.first) return '';
  const from = bare(part.first);
  if (!part.lazy) return ex(part.first);
  return isFunction(from) && !ts.isBlock(from.body) ? ex(bare(from.body)) : isFunction(from) ? `(${ex(from)})()` : `${ex(from)}()`;
};
export const simple = (node) => !!node && (/^(true|false|null|undefined|-?[\d._]+)$/.test(bare(node).getText()) || ts.isStringLiteral(bare(node)) || ts.isTemplateExpression(bare(node)));
export const kebab = (name) => name.replace(/[A-Z]/g, (c, i) => (i ? '-' : '') + c.toLowerCase());
/** Whether a value of a style is a number, which wants its unit. */
export const numeric = (checker, node) => { const type = checker.getTypeAtLocation(node); return (type.isUnion() ? type.types : [type]).every((one) => one.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.Undefined)); };
/** Which states an effect hears of, and which of them it does not read by itself. */
export function heard({ run, deps }, scope) {
  if (!deps) no(run, 'an effect without a list');
  const reads = new Set();
  const visit = (node) => {
    if (isFunction(node) && node !== run) return;
    if (ts.isIdentifier(node) && ['state', 'derived', 'prop'].includes(scope.kindOf(node))) reads.add(node.text);
    ts.forEachChild(node, visit);
  };
  visit(run);
  const wants = deps.elements.filter((one) => ts.isIdentifier(one) && ['state', 'derived', 'prop'].includes(scope.kindOf(one))).map((one) => one.text);
  const more = [...reads].filter((one) => !wants.includes(one));
  if (more.length) no(run, `an effect that also reads ${more}`);
  return { wants, missing: wants.filter((one) => !reads.has(one)) };
}
/** The text of a statement that stood in a component, moved to the depth it has now. */
export const shift = (text, by) => (by === 0 ? text : text.replace(/\n( *)(?=\S)/g, (_, gap) => `\n${' '.repeat(Math.max(0, gap.length + by))}`));
export const HTML = { autoComplete: 'autocomplete', maxLength: 'maxlength', minLength: 'minlength', inputMode: 'inputmode', dateTime: 'datetime', colSpan: 'colspan', rowSpan: 'rowspan', tabIndex: 'tabindex', spellCheck: 'spellcheck', autoFocus: 'autofocus', enterKeyHint: 'enterkeyhint', className: 'class' };
