// Reads a React block for the writers beside this file: what is state, what follows from it, and what is a function.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ts = createRequire(import.meta.url)('typescript');
const app = fileURLToPath(new URL('../../', import.meta.url));
export class ByHand extends Error {}
const no = (node, why) => {
  const file = node.getSourceFile();
  throw new ByHand(`${file.fileName.split('/').at(-1)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${why}: ${node.getText().slice(0, 90)}`);
};
export { no };

export function program(names, texts = new Map(), old) {
  const { config } = ts.readConfigFile(`${app}tsconfig.json`, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent({ ...config, include: [] }, ts.sys, app);
  const path = (name) => `${app}src/blocks/${name}.tsx`;
  const own = new Map([...texts].map(([name, text]) => [path(name), text]));
  const host = ts.createCompilerHost({ ...options, noEmit: true }, true);
  const load = host.getSourceFile;
  host.getSourceFile = (file, ...rest) => (own.has(file) ? (old?.getSourceFile(file)?.text === own.get(file) ? old.getSourceFile(file) : ts.createSourceFile(file, own.get(file), ts.ScriptTarget.ESNext, true)) : (old?.getSourceFile(file) ?? load(file, ...rest)));
  const made = ts.createProgram(names.map(path), { ...options, incremental: false, noEmit: true }, host);
  return { program: made, checker: made.getTypeChecker(), file: (name) => made.getSourceFile(path(name)) };
}

export const isJsx = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
export const some = (node, test) => test(node) || !!ts.forEachChild(node, (child) => some(child, test) || undefined);
export const hasJsx = (node) => some(node, isJsx);
export const bare = (node) => (ts.isParenthesizedExpression(node) ? bare(node.expression) : node);
export const isFunction = (node) => ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node);
const callOf = (node, name) => node && ts.isCallExpression(node) && node.expression.getText() === name;

/** One component of the file: `state`, `derived`, `ref` and `prop` names by symbol, and its statements by kind. */
export function component(fn, checker) {
  const kinds = new Map();
  const setters = new Map();
  const states = new Map();
  const at = (id) => (id.parent && ts.isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id));
  const kindOf = (id) => kinds.get(at(id));
  const setterOf = (id) => setters.get(at(id));
  const mark = (name, kind) => {
    if (ts.isIdentifier(name)) kinds.set(checker.getSymbolAtLocation(name), kind);
    else for (const one of name.elements) if (ts.isBindingElement(one)) mark(one.name, kind);
  };
  const member = (name) => ts.isIdentifier(name) && !kinds.has(checker.getSymbolAtLocation(name)) && mark(name, 'member');
  /** Whether it is read as the component draws, not later in a function. */
  const follows = (node) => some(node, (one) => ts.isIdentifier(one) && ['state', 'derived', 'prop', 'reads'].includes(kindOf(one)));
  const parts = [];
  for (const param of fn.parameters) mark(param.name, 'prop');
  const list = fn.body.statements;
  list.forEach((node, i) => {
    if (ts.isReturnStatement(node)) return parts.push({ kind: 'draw', node: bare(node.expression) });
    if (ts.isIfStatement(node)) return parts.push({ kind: 'early', node });
    if (ts.isExpressionStatement(node)) {
      const call = node.expression;
      if (callOf(call, 'useEffect')) return parts.push({ kind: 'effect', node, run: call.arguments[0], deps: call.arguments[1] });
      if (callOf(call, 'useSyncExternalStore')) {
        kinds.set(checker.getSymbolAtLocation(call.arguments[0].body.expression.expression), 'store');
        return parts.push({ kind: 'listen', node, store: call.arguments[0].body.expression.expression.getText() });
      }
      no(node, 'a statement');
    }
    if (!ts.isVariableStatement(node) || !(node.declarationList.flags & ts.NodeFlags.Const)) no(node, 'a statement');
    for (const d of node.declarationList.declarations) {
      const init = d.initializer && bare(d.initializer);
      if (callOf(init, 'useState')) {
        const [value, setter] = d.name.elements;
        const first = init.arguments[0];
        const lazy = first && checker.getTypeAtLocation(first).getCallSignatures().length > 0;
        const type = init.typeArguments?.[0]?.getText();
        if (!setter) {
          for (const one of ts.isObjectBindingPattern(value.name) ? value.name.elements : [value]) member(one.name);
          parts.push({ kind: 'once', node, name: value.name, first, lazy });
        } else {
          if (value.name && !ts.isIdentifier(value.name)) no(node, 'a state taken apart');
          const name = value.name?.text ?? `${setter.name.text.replace(/^set/, '').replace(/^./, (c) => c.toLowerCase())}Count`;
          if (value.name) mark(value.name, 'state');
          setters.set(checker.getSymbolAtLocation(setter.name), name);
          states.set(checker.getSymbolAtLocation(setter.name), checker.getSymbolAtLocation(value.name ?? setter.name));
          parts.push({ kind: 'state', node, name, first, lazy, type });
        }
      } else if (callOf(init, 'useRef')) {
        const first = init.arguments[0];
        const type = init.typeArguments?.[0]?.getText();
        const drawn = some(list.at(-1), (one) => ts.isJsxAttribute(one) && one.name.getText() === 'ref' && one.initializer.expression.getText() === d.name.text) || some(fn, (one) => ts.isJsxAttribute(one) && one.name.getText() === 'ref' && one.initializer.expression.getText() === d.name.text);
        mark(d.name, drawn ? 'element' : 'ref');
        parts.push({ kind: drawn ? 'element' : 'ref', node, name: d.name.text, first, type });
      } else if (callOf(init, 'useCallback')) {
        member(d.name);
        parts.push({ kind: 'function', node, name: d.name, fn: init.arguments[0] });
      } else if (callOf(init, 'useMemo')) {
        const made = bare(init.arguments[0]).body;
        mark(d.name, 'derived');
        parts.push({ kind: 'derived', node, name: d.name, type: d.type?.getText(), value: ts.isBlock(made) ? undefined : bare(made), block: ts.isBlock(made) ? init.arguments[0] : undefined });
      } else if (init && isFunction(init)) {
        mark(d.name, follows(init) ? 'reads' : 'member');
        parts.push({ kind: hasJsx(init) ? 'drawer' : 'function', node, name: d.name, fn: init });
      } else if (init && hasJsx(init)) parts.push({ kind: 'piece', node, name: d.name, value: init });
      else if (init && (follows(init) || some(init, (one) => ts.isIdentifier(one) && kindOf(one) === 'store'))) {
        mark(d.name, 'derived');
        parts.push({ kind: 'derived', node, name: d.name, type: d.type?.getText(), value: init });
      } else {
        member(d.name);
        parts.push({ kind: 'plain', node, name: d.name, value: init, type: d.type?.getText() });
      }
    }
  });
  return { fn, parts, kindOf, setterOf, stateOf: (id) => states.get(at(id)), props: fn.parameters[0] };
}

/** The file: what stands before the components, and the components. */
export function read(file, checker) {
  const parts = [];
  for (const node of file.statements) {
    if (ts.isImportDeclaration(node)) parts.push({ kind: 'import', node });
    else if (ts.isFunctionDeclaration(node) && hasJsx(node)) parts.push({ kind: 'component', node, main: !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword), ...component(node, checker) });
    else parts.push({ kind: 'top', node, jsx: hasJsx(node) });
  }
  return { parts, note: /^\/\*\*([\s\S]*?)\*\//.exec(file.text)?.[1].trim() ?? '' };
}

/**
 * The text of a node with some of its children written another way. `swap(node, write)` gives the new text, or undefined
 * to go on inside.
 */
export function writer(swap) {
  const write = (node) => {
    const own = swap(node, write);
    if (own !== undefined) return own;
    const { text } = node.getSourceFile();
    let out = '';
    let from = node.getStart();
    ts.forEachChild(node, (child) => {
      const start = child.getStart();
      if (start < from) return;
      out += text.slice(from, start) + write(child);
      from = child.end;
    });
    return out + text.slice(from, node.end);
  };
  return write;
}

/**
 * The states a function reads after it set them. React hands a function the values of its own drawing, so such a
 * read has to be taken before the change.
 */
export function kept(fn, { kindOf, setterOf }) {
  const sets = [];
  const reads = [];
  const visit = (node, later, branch) => {
    if (ts.isIdentifier(node)) {
      const set = setterOf(node);
      if (set && !later) sets.push({ name: set, end: ts.isCallExpression(node.parent) && node.parent.expression === node ? node.parent.end : node.end, branch });
      else if (!set && ['state', 'derived'].includes(kindOf(node))) reads.push({ name: node.text, at: node.pos, node, branch });
    }
    // Of `if (what === 'a')` and `if (what === 'b')` only one runs.
    if (ts.isIfStatement(node) && ts.isBinaryExpression(node.expression) && ts.isStringLiteral(node.expression.right)) {
      visit(node.expression, later, branch);
      visit(node.thenStatement, later, node);
      return;
    }
    ts.forEachChild(node, (child) => visit(child, later || (child !== fn && isFunction(child) && !inPlace(child)), branch));
  };
  visit(fn, false);
  return new Set(reads.filter((one) => sets.some((set) => set.end <= one.at && (!set.branch || set.branch === one.branch) && (set.name === one.name || kindOf(one.node) === 'derived'))).map((one) => one.name));
}
/** A function that is called at once by the method it is given to. */
export const inPlace = (fn) => ts.isCallExpression(fn.parent) && ts.isPropertyAccessExpression(fn.parent.expression) && /^(map|filter|find|findIndex|findLast|findLastIndex|some|every|reduce|flatMap|sort|toSorted|forEach|from)$/.test(fn.parent.expression.name.text);

const UNITLESS = /^(opacity|zIndex|flex|flexGrow|flexShrink|order|lineHeight|fontWeight|gridRow|gridColumn|aspectRatio|scale|--.*)$/;
const dash = (name) => (name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^(webkit|moz)-/, '-$1-'));
/** `style={{…}}` as [property, text or node to write, unit]. */
export function styles(node) {
  let value = bare(node);
  while (ts.isAsExpression(value) || ts.isSatisfiesExpression?.(value)) value = bare(value.expression);
  if (ts.isConditionalExpression(value) && value.whenFalse.getText() === 'undefined') return styles(value.whenTrue).map((each) => ({ ...each, when: value.condition }));
  if (ts.isConditionalExpression(value) && value.whenTrue.getText() === 'undefined') return styles(value.whenFalse).map((each) => ({ ...each, unless: value.condition }));
  if (!ts.isObjectLiteralExpression(value)) no(node, 'a style that is no object');
  return value.properties.flatMap((one) => {
    if (ts.isSpreadAssignment(one)) {
      const from = bare(one.expression);
      if (ts.isBinaryExpression(from)) return styles(from.right).map((each) => ({ ...each, when: from.left }));
      return styles(from);
    }
    if (!ts.isPropertyAssignment(one)) no(node, 'a style');
    const name = one.name.text ?? no(one, 'a style name');
    const set = bare(one.initializer);
    const plain = ts.isStringLiteral(set) || ts.isNoSubstitutionTemplateLiteral(set) ? set.text : ts.isNumericLiteral(set) || (ts.isPrefixUnaryExpression(set) && ts.isNumericLiteral(set.operand)) ? `${set.getText()}${UNITLESS.test(name) || set.getText() === '0' ? '' : 'px'}` : undefined;
    return { name: dash(name), plain, node: set, unitless: UNITLESS.test(name) };
  });
}
