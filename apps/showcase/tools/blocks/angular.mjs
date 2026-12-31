// Writes a React block as an Angular component with an inline template. A template takes less than JSX does: no type
// casts, no classes of the page, no functions with steps. What it cannot say becomes a member of the class.
import { bare, hasJsx, inPlace, isFunction, no, some, styles, ts } from './read.mjs';
import { drawer, native } from './draw.mjs';
import { around, coder, first, heard, HTML, imports, kebab, numeric, shift } from './code.mjs';
import { angularKit } from './kit.mjs';

const VOID = ['input', 'br', 'hr', 'img'];
const SVG = ['path', 'circle', 'rect', 'line', 'polyline'];
const NAMES = { IconButton: 'Button' };
const move = (module, name) => (name === 'GridColumn' ? ['@flowact/grid', 'ColumnDef'] : [module === '@flowact/ui-react' ? '@flowact/ui-angular' : module === '@flowact/react' ? '@flowact/angular' : module, name]);
const RESERVED = new Set('break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static await'.split(' '));
/** What a template has no word for. */
const HARD = new Set([ts.SyntaxKind.AsExpression, ts.SyntaxKind.SatisfiesExpression, ts.SyntaxKind.NewExpression, ts.SyntaxKind.RegularExpressionLiteral, ts.SyntaxKind.SpreadElement, ts.SyntaxKind.SpreadAssignment, ts.SyntaxKind.AwaitExpression, ts.SyntaxKind.TaggedTemplateExpression, ts.SyntaxKind.PrefixUnaryExpression + 100000]);
const CONTROLS = { valueChange: 'value', checkedChange: 'checked', pressedChange: 'pressed', selectedChange: 'selected', itemsChange: 'items' };
let kit;

export function angular(block, { parts, note }, checker) {
  kit ??= angularKit();
  const main = parts.find((one) => one.main);
  const others = parts.filter((one) => one.kind === 'component' && !one.main);
  const own = new Map(others.map((one) => [one.node.name.text, one]));
  const shared = new Map();
  const uses = { ui: new Set(), views: new Set(), core: new Set(['Component']) };
  const classes = [...others, main].map((one) => component(one, one === main ? note : undefined));
  const top = parts.filter((one) => one.kind === 'top' && [main, ...others].some((c) => around(parts, c.node, checker).includes(one))).map(({ node }) => node.getFullText().replace(/^\s*\/\*\*[\s\S]*?\*\/\s*(?=import)/, '').trim().replace(/^export /, ''));
  const body = `${top.length ? `${top.join('\n')}\n\n` : ''}${classes.join('\n\n')}`;
  const from = new Map([['@angular/core', [...uses.core]]]);
  for (const [name, module] of shared) from.set(module, [...(from.get(module) ?? []), `type ${name}`]);
  if (uses.ui.size) from.set('@flowact/ui-angular', [...uses.ui]);
  if (uses.views.size) from.set('@flowact/angular', [...uses.views]);
  const lines = imports(parts, body.replace(/imports: \[[^\]]*\]/g, ''), move, from).sort((a, b) => Number(b.includes('@angular/core')) - Number(a.includes('@angular/core')));
  return { [`${block}.ts`]: `${lines.join('\n')}\n\n${body}\n`.replace(/\bColumnDef as GridColumn\b|\bGridColumn\b/g, 'ColumnDef') };

  function component(scope, about) {
    const members = [];
    const taken = new Set(scope.parts.flatMap(({ name }) => (typeof name === 'string' ? [name] : name ? names(name).map((id) => id.text) : [])));
    const used = new Set();
    const imported = new Set();
    const aliases = new Map();
    const refs = new Map();
    const locals = new Map();
    let live = false;
    const engines = new Set(scope.parts.filter(({ kind, node }) => kind === 'element' && /Engine/.test(node.getText())).map(({ name }) => name));
    function names(name) { return ts.isIdentifier(name) ? [name] : name.elements.flatMap((one) => (ts.isOmittedExpression(one) ? [] : names(one.name))); }

    const mine = (name, drawing) => (drawing ? name : `this.${name}`);
    const empty = (type) => (type.isUnion() ? type.types : [type]).some((one) => one.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null));
    /** React keeps a value it has checked once. A signal is a call, which the types take for a new value each time. */
    const sure = (id) => {
      if (!id || ts.isShorthandPropertyAssignment(id.parent)) return '';
      const declared = checker.getTypeOfSymbol(code.at(id));
      return empty(declared) && !empty(checker.getTypeAtLocation(id)) ? '!' : '';
    };
    /** The type of a parameter, whose name may need an import here. */
    const typeText = (type) => {
      const text = checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope);
      for (const [name] of text.matchAll(/(?<![\w.'])[A-Z]\w+/g)) if (kit.exports.has(name) && !parts.some((one) => one.kind === 'top' && one.node.name?.text === name)) uses[kit.exports.get(name)].add(`type ${name}`);
      for (const module of ['./plan.ts', './orders.ts']) for (const [name] of text.matchAll(/(?<![\w.'])[A-Z]\w+/g)) if (type.symbol?.name === name && type.symbol.declarations?.[0].getSourceFile().fileName.endsWith(module.slice(1)) && !parts.some((one) => one.kind === 'import' && one.node.importClause.namedBindings.elements.some((two) => two.name.text === name))) shared.set(name, module);
      return text;
    };
    const isEvent = (node) => ts.isCallExpression(node) && ts.isIdentifier(node.expression) && scope.kindOf(node.expression) === 'prop' && /^on[A-Z]/.test(node.expression.text);
    const outputOf = (name) => name.slice(2).replace(/^./, (c) => c.toLowerCase());
    const code = coder(scope, checker, {
      inPlace,
      get: (name, kind, drawing, node) => {
        if (engines.has(name)) return `${mine(name, drawing)}()?.engine`;
        if (kind === 'element') return `${mine(name, drawing)}()?.nativeElement`;
        if (['state', 'derived', 'prop'].includes(kind)) return `${mine(name, drawing)}()${sure(node)}`;
        return mine(name, drawing);
      },
      set: (name, text, drawing) => `${mine(name, drawing)}.set(${text})`,
      update: (name, text, drawing) => `${mine(name, drawing)}.update(${text})`,
      live: (drawing) => { live = true; return `${mine('live', drawing)}()`; },
      bound: (symbol, node) => (node.parent && ts.isCallExpression(node.parent) && node.parent.expression === node ? locals.get(symbol)?.text : (locals.get(symbol)?.value ?? locals.get(symbol)?.text)),
      outer: (name) => { if (!taken.has(name)) aliases.set(name, `protected readonly ${name} = ${name};`); return name; },
      emit: () => undefined,
      type: (node) => (some(node, (one) => ts.isIdentifier(one) && !!scope.kindOf(one)) ? typeText(checker.getTypeFromTypeNode(node)) : undefined),
      swap: (node, ex, drawing) => {
        if (isEvent(node)) return `${mine(outputOf(node.expression.text), drawing)}.emit(${node.arguments.map((one) => ex(one)).join(', ')})`;
        if (ts.isPropertyAccessExpression(node) && node.name.text === 'currentTarget') return `(${ex(node.expression)}.currentTarget as ${checker.typeToString(checker.getTypeAtLocation(node)).replace(/^.*?(HTML\w+).*$/, '$1')})`;
        if (ts.isPropertyAccessExpression(node)) {
          let root = node;
          while (ts.isPropertyAccessExpression(root) || ts.isNonNullExpression(root)) root = root.expression;
          const symbol = checker.getSymbolAtLocation(node.name);
          if (ts.isIdentifier(root) && ['state', 'derived', 'prop'].includes(scope.kindOf(root)) && symbol && !ts.isNonNullExpression(node.parent) && empty(checker.getTypeOfSymbol(symbol)) && !empty(checker.getTypeAtLocation(node))) return `${ex(node.expression)}${node.questionDotToken ? '?.' : '.'}${node.name.text}!`;
        }
        if (!drawing) return undefined;
        if (ts.isTemplateExpression(node)) return joined(node, ex);
        if (ts.isNoSubstitutionTemplateLiteral(node)) return `'${node.text}'`;
        if (ts.isVoidExpression(node)) return ex(node.expression);
        return undefined;
      },
    });
    const { ex } = code;
    /** `a ${b} c` as 'a ' + b + ' c'. */
    const joined = (node, write) => {
      const list = [node.head.text && `'${node.head.text}'`, ...node.templateSpans.flatMap((one) => { const text = write(one.expression); return [/^[\w.()$!'[\]]+$/.test(text) ? text : `(${text})`, one.literal.text && `'${one.literal.text}'`]; })].filter(Boolean);
      if (!list[0].startsWith("'")) list.unshift("''");
      return ts.isParenthesizedExpression(node.parent) || ts.isJsxExpression(node.parent) || ts.isPropertyAssignment(node.parent) || (ts.isCallExpression(node.parent) && node.parent.expression !== node) ? list.join(' + ') : `(${list.join(' + ')})`;
    };

    /** Whether a template can say it as it stands. */
    const fits = (node) => !some(node, (one) => {
      if (HARD.has(one.kind)) return true;
      if (isFunction(one)) return ts.isBlock(one.body) || code.acts(one.body) || !!one.modifiers || one.parameters.some((p) => !ts.isIdentifier(p.name) || p.type || p.initializer);
      if (ts.isBinaryExpression(one) && [ts.SyntaxKind.CommaToken, ts.SyntaxKind.InstanceOfKeyword].includes(one.operatorToken.kind)) return true;
      if ((ts.isStringLiteralLike(one) || ts.isTemplateHead(one) || ts.isTemplateMiddleOrTemplateTail(one)) && /['"\\{}]/.test(one.text)) return true;
      if (ts.isIdentifier(one) && !(ts.isPropertyAccessExpression(one.parent) && one.parent.name === one) && !ts.isPropertyAssignment(one.parent) && one.text !== 'undefined') return code.at(one)?.declarations?.every((d) => d.getSourceFile().isDeclarationFile || d.getSourceFile().hasNoDefaultLib) ?? false;
      return false;
    });
    const reactive = (node) => some(node, (one) => ts.isIdentifier(one) && ['state', 'derived', 'prop', 'reads', 'store'].includes(scope.kindOf(one)));
    const plainType = (node) => { const type = checker.getTypeAtLocation(node); return (type.isUnion() ? type.types : [type]).every((one) => one.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.Undefined | ts.TypeFlags.Null)); };
    /** The names of a list that `node` uses, with their types. */
    const given = (node) => {
      const found = new Map();
      some(node, (one) => { const symbol = ts.isIdentifier(one) && code.at(one); if (symbol && locals.has(symbol)) found.set(one.text, { text: (locals.get(symbol).value ?? locals.get(symbol).text) + (symbol.declarations && empty(checker.getTypeOfSymbol(symbol)) && !empty(checker.getTypeAtLocation(one)) ? '!' : ''), type: locals.get(symbol).type && typeText(checker.getTypeAtLocation(one)) }); return false; });
      return [...found].map(([name, { text, type }]) => ({ name, text, type }));
    };
    const words = (text) => { const name = text.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 3).map((one, i) => (i ? one[0].toUpperCase() + one.slice(1) : (one[0] ?? '').toLowerCase() + one.slice(1))).join(''); return /^[a-z]/.test(name) ? name : ''; };
    const naming = (...wishes) => {
      for (const wish of wishes.filter(Boolean)) if (!taken.has(wish) && !RESERVED.has(wish) && !used.has(wish) && !own.has(wish)) { used.add(wish); return wish; }
      const base = wishes.filter(Boolean).at(-1);
      for (let i = 2; ; i++) if (!taken.has(`${base}${i}`) && !used.has(`${base}${i}`)) { used.add(`${base}${i}`); return `${base}${i}`; }
    };
    const deep = (node) => /\n( *)\S[^\n]*$/.exec(node.getSourceFile().text.slice(0, node.getStart()))?.[1].length ?? 2;
    const known = new Map();
    /** A member of the class in the place of `node`, and how the template reads it. */
    const hoist = (node, ...wishes) => {
      const args = given(node);
      let text = shift(ex(node), 2 - deep(node));
      const fn = bare(node);
      // React knows these types from where the function stands.
      if (isFunction(fn) && fn.parameters.length && fn.parameters.every((one) => !one.type)) text = text.replace(/^(async )?(?:\((?:[^()]|\([^()]*\))*\)|\w+)(?= =>)/, (_, wait = '') => `${wait}(${fn.parameters.map((one) => `${one.name.getText()}: ${eventType(one)}`).join(', ')})`);
      if (wishes.includes('onSubmit') && isFunction(fn) && !ts.isBlock(fn.body) && !/^\([^=]*\) => \{/.test(text) && plainType(fn.body)) text = text.replace(/=> ([\s\S]*)$/, '=> { $1; }');
      const wanted = some(fn, ts.isObjectLiteralExpression) && !isFunction(fn) && ts.isExpression(fn) && checker.getContextualType(fn);
      const list0 = wanted && checker.typeToString(wanted);
      const as = list0 && /^readonly \w+\[\]$/.test(list0) && kit.exports.has(list0.slice(9, -2)) ? typeText(wanted) : undefined;
      const key = `${text}|${args.map(({ type }) => type)}`;
      const list = args.map((one) => one.text).join(', ');
      if (known.has(key)) return known.get(key)(list);
      const name = naming(...wishes);
      const value = /^\{/.test(text) ? `(${text})` : text;
      const read = args.length ? (all) => `${name}(${all})` : isFunction(bare(node)) || !reactive(node) ? () => name : () => `${name}()`;
      if (args.length) members.push(`protected readonly ${name} = (${args.map((one) => `${one.name}: ${one.type}`).join(', ')})${as ? `: ${as}` : ''} => ${value};`);
      else if (isFunction(bare(node)) || !reactive(node)) members.push(`protected readonly ${name}${as ? `: ${as}` : ''} = ${text};`);
      else { uses.core.add('computed'); members.push(`protected readonly ${name} = computed${as ? `<${as}>` : ''}(() => ${value});`); }
      known.set(key, read);
      return read(list);
    };
    const seen = (node, ...wishes) => (fits(node) ? code.seen(node) : hoist(node, ...wishes, 'shown'));
    const quoted = (text) => (text.includes('"') ? text.replaceAll('"', '&quot;') : text);

    /** What an event does: steps the template can take, or a call of a method. */
    const handler = (name, node, title, map) => {
      const from = bare(node);
      if (ts.isIdentifier(from)) {
        const set = scope.setterOf(from);
        if (set) return `${set}.set(${map[0] ?? ''})`;
        if (scope.kindOf(from) === 'prop') return `${outputOf(from.text)}.emit(${map[0] ?? ''})`;
        const count = checker.getTypeAtLocation(from).getCallSignatures()[0]?.parameters.length ?? 0;
        return `${code.seen(from)}(${map.slice(0, count).join(', ')})`;
      }
      if (!isFunction(from)) no(node, 'a listener');
      const params = from.parameters.map((one, i) => [one, map[i] ?? '$event']);
      const simple = params.every(([one]) => ts.isIdentifier(one.name)) && !from.modifiers && !ts.isBlock(from.body) && !code.keeps(from);
      if (simple && stepsFit(from.body)) {
        for (const [one, text] of params) locals.set(checker.getSymbolAtLocation(one.name), { text });
        const nested = some(from.body, (one) => isFunction(one) && some(one, (id) => ts.isIdentifier(id) && params.some(([p]) => code.at(id) === checker.getSymbolAtLocation(p.name))));
        const steps = nested ? undefined : code.steps(from.body);
        for (const [one] of params) locals.delete(checker.getSymbolAtLocation(one.name));
        if (steps?.every((one) => !one.startsWith('if')) && steps.join('').length < 110) return steps.join(' ').replace(/;$/, '').replace(/void /g, '');
      }
      const args = given(from);
      const typed = params.map(([one]) => `${one.name.getText()}: ${eventType(one)}`);
      const list = [...args.map(({ text }) => text), ...params.map(([, text]) => text)].join(', ');
      let text = shift(ex(from), 2 - deep(from));
      const open = `(${[...args.map((one) => `${one.name}: ${one.type}`), ...typed].join(', ')})`;
      text = text.replace(/^(async )?\((?:[^()]|\([^()]*\))*\)/, (_, wait = '') => `${wait}${open}`).replace(/^(async )?(\w+) =>/, (_, wait = '') => `${wait}${open} =>`);
      const key = `on|${text}`;
      if (!known.has(key)) { const own = naming(...title, name); known.set(key, own); members.push(`protected readonly ${own} = ${text};`); }
      return `${known.get(key)}(${list})`;
    };
    const stepsFit = (given) => {
      const node = bare(given);
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.CommaToken) return stepsFit(node.left) && stepsFit(node.right);
      if (ts.isVoidExpression(node)) return stepsFit(node.expression);
      if (code.isSet(node)) { const arg = node.arguments[0] && bare(node.arguments[0]); return !arg || (isFunction(arg) ? false : fits(arg)); }
      return fits(node);
    };
    const eventType = (param) => {
      const text = typeText(checker.getTypeAtLocation(param));
      const react = /^(?:React\.)?(\w+Event)<.*>$/.exec(text)?.[1];
      return react ? ({ SyntheticEvent: 'Event', ChangeEvent: 'Event', UIEvent: 'Event', FormEvent: 'Event' }[react] ?? react) : text;
    };

    const title = (attrs, inner) => {
      const label = attrs.find((one) => ['label', 'aria-label', 'title', 'name'].includes(one.name));
      const text = (node) => (node.text !== undefined ? node.text : node.value && ts.isTemplateExpression(node.value) ? node.value.head.text : '');
      return [words(inner?.list ? inner.list.filter(ts.isJsxText).map((one) => one.text).join(' ') : ''), label ? words(text(label)) : ''];
    };

    const component = (tag) => kit.get(NAMES[tag] ?? tag) ?? no(scope.node, `<${tag}> is not in the Angular kit`);
    const element = (tag, attrs, inner) => {
      const html = native(tag);
      const part = html || own.has(tag) ? undefined : component(tag);
      if (part) { imported.add(NAMES[tag] ?? tag); (part.from === '@flowact/angular' ? uses.views : uses.ui).add(NAMES[tag] ?? tag); }
      if (own.has(tag)) imported.add(tag);
      const as = part?.attribute && attrs.find((one) => one.name === 'as');
      const holds = html ? tag : own.has(tag) ? `app-${kebab(tag)}` : as ? as.text : part.tag;
      const onElement = html || !!part?.attribute;
      const shown = part?.attribute ? [part.attribute] : [];
      const slots = [];
      const aria = [];
      let wrap;
      let before = '';
      let self;
      const called = title(attrs, inner);
      const by = new Map(attrs.map((one) => [one.name, one]));
      const done = new Set();
      for (const one of attrs) {
        if (one.raw) { shown.push(one.raw); continue; }
        if (one === as || done.has(one)) continue;
        const { name } = one;
        if (name === 'ref') { if (!engines.has(one.value.getText())) shown.push(`#${one.value.getText()}`); continue; }
        if (name === 'renderCard') {
          const { consts, drawn } = draw.body(one.value);
          const id = one.value.parameters[0].name;
          bind(id, id.getText());
          slots.push(`<ng-template fsKanbanCard let-${id.getText()}>${lets(consts)}${draw.value(drawn)}</ng-template>`);
          imported.add('KanbanCard'); uses.views.add('KanbanCard');
          continue;
        }
        if (name === 'trigger') {
          const short = kebab(tag).split('-').at(-1);
          const base = taken.has(short) || used.has(short) ? tag[0].toLowerCase() + tag.slice(1) : short;
          const count = (refs.get(base) ?? 0) + 1;
          refs.set(base, count);
          const id = count > 1 ? `${base}${count}` : base;
          before = draw.node(one.value, [{ raw: `[fsTrigger]="${id}"` }]);
          shown.unshift(`#${id}`);
          self = id;
          imported.add('Trigger'); uses.ui.add('Trigger');
          continue;
        }
        if (one.value && hasJsx(one.value)) no(one.node, 'an element as a value');
        if (name === 'style') {
          const text = style(one.value);
          if (part?.bare) wrap = text; else shown.push(text);
          continue;
        }
        if (/^on[A-Z]/.test(name) && !part?.inputs.has(name)) {
          if (one.when) no(one.node, 'a listener that is not always there');
          const plain = name.slice(2);
          let out;
          if (onElement && html) out = plain.toLowerCase();
          else if (own.has(tag)) out = outputOf(name);
          else out = [outputOf(name), ...(plain === 'Change' ? Object.keys(CONTROLS) : [])].find((two) => part.outputs.has(two)) ?? plain.toLowerCase();
          const type = part?.outputs.get(out) ?? '';
          const pair = /<\{ (?:readonly )?(\w+): [^;]+; (?:readonly )?(\w+):/.exec(type);
          const map = pair ? [`$event.${pair[1]}`, `$event.${pair[2]}`] : [/DateValue/.test(type) ? '$any($event)' : '$event'];
          // A value and the function that does nothing but keep it are one two-way binding.
          const prop = out.endsWith('Change') && by.get(out.slice(0, -6));
          const state = prop && !prop.when && prop.value && ts.isIdentifier(prop.value) && scope.kindOf(prop.value) === 'state' && keeps(one.value) === prop.value.text && prop.value.text;
          if (state && part.inputs.has(prop.name)) { shown.push(`[(${prop.name})]="${state}"`); done.add(prop); const at = shown.findIndex((two) => two.startsWith(`[${prop.name}]=`)); if (at >= 0) shown.splice(at, 1); continue; }
          shown.push(`(${out})="${quoted(handler(`on${plain}`, one.value, called, map))}"`);
          continue;
        }
        const input = own.has(tag) || part?.inputs.has(name);
        if (input) {
          if (one.plain) { shown.push(part?.from === '@flowact/angular' ? `[${name}]="true"` : name); continue; }
          if (one.text !== undefined && !one.when && !/["{}\\]/.test(one.text)) { shown.push(`${name}="${one.text}"`); continue; }
          if (!one.when && ts.isTemplateExpression(one.value) && fits(one.value)) { shown.push(`${name}="${filled(one.value)}"`); continue; }
          shown.push(`[${name}]="${quoted(value(one, name, called))}"`);
          continue;
        }
        if (!onElement) {
          // The element inside takes it.
          const text = one.plain ? 'true' : one.text !== undefined ? `'${one.text}'` : value(one, name, called);
          aria.push(`${/^\w+$/.test(name) ? name : `'${name}'`}: ${text}`);
          continue;
        }
        const attr = (HTML[name] ?? name).replace(/^(for)$/, 'for');
        if (one.plain) shown.push(attr);
        else if (one.text !== undefined && !one.when && !/["{}\\]/.test(one.text)) shown.push(`${attr}="${one.text}"`);
        else if (!one.when && ts.isNumericLiteral(one.value)) shown.push(`${attr}="${one.value.getText()}"`);
        else if (['value', 'checked', 'disabled'].includes(attr)) shown.push(`[${attr}]="${quoted(value(one, name, called))}"`);
        else {
          const type = checker.getTypeAtLocation(one.value);
          const text = value(one, name, called);
          // `false` takes an attribute away, except where it is a word of ARIA.
          shown.push(`[attr.${attr}]="${quoted(!/^aria-/.test(attr) && type.flags & ts.TypeFlags.BooleanLike ? `(${text}) || null` : text)}"`);
        }
      }
      if (aria.length) shown.push(`[aria]="{ ${aria.join(', ')} }"`);
      let drawn = inner?.drawn ?? '';
      if (inner?.fn && tag !== 'Carousel') {
        // The function that closes it is a method of the window.
        if (!self) { self = naming('panel'); shown.unshift(`#${self}`); }
        const [id] = inner.fn.parameters;
        const { consts, drawn: shows } = draw.body(inner.fn);
        locals.set(checker.getSymbolAtLocation(id.name), { text: `${self}.close`, value: `() => ${self}.close()`, type: checker.getTypeAtLocation(id.name) });
        drawn = lets(consts) + draw.value(shows);
      } else if (inner?.fn) {
        const id = inner.fn.parameters[0].name;
        const { consts, drawn: shows } = draw.body(inner.fn);
        bind(id, id.getText());
        slots.push(`<ng-template fsCarouselSlide let-${id.getText()}>${lets(consts)}${draw.value(shows)}</ng-template>`);
        imported.add('CarouselSlide'); uses.ui.add('CarouselSlide');
      }
      if (tag === 'TraceStep' && drawn.trim()) { drawn = `<ng-template fsTraceDetail>${drawn}</ng-template>`; imported.add('TraceDetail'); uses.ui.add('TraceDetail'); }
      // React makes the content of a window anew at each opening.
      const opens = part?.bare && by.get('open');
      if (opens && /fsForm|fsInput|fs-/.test(drawn)) drawn = `@if (${seen(opens.value, 'isOpen')}) {${drawn}}`;
      const open = `<${holds}${shown.length ? ` ${shown.join(' ')}` : ''}`;
      const content = slots.join('') + drawn;
      const all = `${before}${SVG.includes(holds) || (!content && !native(holds.replace('-', '')) ) || (!content && holds.includes('-')) ? `${open} />` : VOID.includes(holds) ? `${open} />` : `${open}>${content}</${holds}>`}`;
      return wrap ? `<div ${wrap}>${all}</div>` : all;
    };
    /** The state a handler does nothing but keep. */
    const keeps = (node) => {
      const from = bare(node);
      if (ts.isIdentifier(from)) return scope.setterOf(from);
      if (!isFunction(from) || from.parameters.length !== 1 || ts.isBlock(from.body)) return undefined;
      const call = bare(from.body);
      return code.isSet(call) && bare(call.arguments[0]).getText() === from.parameters[0].name.getText() ? scope.setterOf(call.expression) : undefined;
    };
    /** The value of an attribute. A list or an object made by a call is kept, or each look at the page would make a new one. */
    const value = (one, name, called) => {
      const wish = name === 'items' || name === 'value' ? [called.find(Boolean) && `${called.find(Boolean)}${name === 'items' ? 'Items' : 'Value'}`, name] : /^on[A-Z]/.test(name) ? [name.slice(2).toLowerCase(), name] : [`${name.replace(/-(\w)/g, (_, c) => c.toUpperCase())}Of`];
      if (one.when) return `${seen(one.when, 'when')} ? ${seen(one.value, ...wish)} : undefined`;
      if (/^on[A-Z]/.test(name) && isFunction(bare(one.value))) return hoist(one.value, ...wish);
      const made = !plainType(one.value) && !isFunction(bare(one.value)) && some(one.value, (two) => ts.isCallExpression(two) || isFunction(two));
      return made && !given(one.value).length ? hoist(one.value, ...wish) : seen(one.value, ...wish);
    };
    const filled = (node) => quoted(node.head.text + node.templateSpans.map((one) => `{{ ${code.seen(one.expression)} }}${one.literal.text}`).join(''));
    const style = (node) => {
      const all = styles(node);
      const fixed = all.filter((one) => one.plain !== undefined && !one.when && !one.unless);
      const moving = all.filter((one) => !fixed.includes(one));
      return [fixed.length && `style="${fixed.map((one) => `${one.name}: ${one.plain}`).join('; ')}"`, ...moving.map(({ name, plain, node: from, unitless, when, unless }) => {
        const unit = plain === undefined && !unitless && numeric(checker, from) ? '.px' : '';
        const text = plain !== undefined ? `'${plain}'` : seen(from, `${name.replace(/^-+/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase())}Of`);
        return `[style.${name}${unit}]="${quoted(when ? `${seen(when, 'when')} ? ${text} : null` : unless ? `${seen(unless, 'when')} ? null : ${text}` : text)}"`;
      })].filter(Boolean).join(' ');
    };
    /** Gives the names of a pattern their place in the template. */
    function bind(name, text) {
      if (ts.isIdentifier(name)) { locals.set(checker.getSymbolAtLocation(name), { text, type: checker.getTypeAtLocation(name) }); return; }
      name.elements.forEach((one, i) => {
        if (ts.isOmittedExpression(one)) return;
        if (one.initializer || one.dotDotDotToken) no(one, 'a default or a rest');
        bind(one.name, ts.isArrayBindingPattern(name) ? `${text}[${i}]` : `${text}.${(one.propertyName ?? one.name).text}`);
      });
    }
    const lets = (list) => list.map((one) => {
      const from = one.initializer;
      if (!ts.isIdentifier(one.name)) { const id = naming('each'); const text = `@let ${id} = ${seen(from, 'each')};`; bind(one.name, id); return text; }
      const text = `@let ${one.name.text} = ${seen(from, `${one.name.text}Of`)};`;
      bind(one.name, one.name.text);
      return text;
    }).join('');

    let deepest = 0;
    const d = {
      text: (text) => text.replace(/[{}@]/g, (c) => `&#${c.charCodeAt(0)};`),
      space: () => '&ngsp;',
      show: (node, when) => (when ? `{{ ${seen(when, 'when')} ? ${seen(node, 'text')} : '' }}` : `{{ ${seen(node, 'text')} }}`),
      choose: (list, listed) => list.map(({ test, node }, i) => `${i ? ' @else ' : '@'}${test ? `if (${seen(test, 'when')}) ` : ''}{${draw.value(node, listed)}}`).join(''),
      keyed: (key, draws) => `@for (key of [${seen(key, 'key')}]; track key) {${draws()}}`,
      each: ({ list, item, index, key, consts, body }) => {
        const from = seen(list, 'rows');
        const depth = deepest++;
        const id = !item ? '_' : ts.isIdentifier(item) ? item.text : ['row', 'each', 'one2', 'one3'][depth] ?? `row${depth}`;
        if (item) bind(item, id);
        if (index) bind(index, index.text);
        const track = key && fits(key) ? code.seen(key) : '$index';
        const text = `@for (${id} of ${from}; track ${track.includes(index?.text ?? '\0') && index && track === index.text ? '$index' : track}${index ? `; let ${index.text} = $index` : ''}) {${lets(consts)}${body()}}`;
        deepest--;
        return text;
      },
      element,
    };
    const draw = drawer(d);

    const add = (text) => members.push(text);
    const start = [];
    if (scope.props) {
      for (const one of checker.getTypeAtLocation(scope.props).getProperties()) {
        const type = checker.getTypeOfSymbolAtLocation(one, scope.props);
        const [call] = type.getCallSignatures();
        const show = (of) => checker.typeToString(of, undefined, ts.TypeFormatFlags.NoTruncation);
        if (/^on[A-Z]/.test(one.name) && call) { uses.core.add('output'); add(`readonly ${outputOf(one.name)} = output<${call.parameters[0] ? show(checker.getTypeOfSymbolAtLocation(call.parameters[0], scope.props)) : 'void'}>();`); }
        else { uses.core.add('input'); add(`readonly ${one.name} = input.required<${show(type)}>();`); }
      }
    }
    const paths = (name, text) => (ts.isIdentifier(name) ? [[name.text, text]] : name.elements.flatMap((one, i) => (ts.isOmittedExpression(one) ? [] : one.initializer || one.dotDotDotToken ? no(one, 'a default or a rest') : paths(one.name, ts.isArrayBindingPattern(name) ? `${text}[${i}]` : `${text}.${(one.propertyName ?? one.name).text}`))));
    const early = [];
    let view;
    for (const part of scope.parts) {
      const { name } = part;
      const said = part.node.getFullText().slice(0, part.node.getStart() - part.node.getFullStart()).split('\n').map((one) => one.trim()).filter((one) => one.startsWith('//'));
      if (!['draw', 'early', 'effect'].includes(part.kind)) said.forEach(add);
      const type = part.type ? `<${part.type}>` : '';
      const block = (text) => (/^\{/.test(text) ? `(${text})` : text);
      if (part.kind === 'state') { uses.core.add('signal'); add(`protected readonly ${name} = signal${part.type && !part.first ? `<${part.type} | undefined>` : type}(${first(part, ex) || 'undefined'});`); }
      else if (part.kind === 'once') {
        if (ts.isIdentifier(name)) add(`protected readonly ${name.text} = ${first(part, ex)};`);
        else { const id = naming('made', 'first'); add(`private readonly ${id} = ${first(part, ex)};`); for (const [one, path] of paths(name, `this.${id}`)) add(`protected readonly ${one} = ${path};`); }
      } else if (part.kind === 'derived') {
        uses.core.add('computed');
        if (part.block) add(`protected readonly ${name.getText()} = computed(${ex(part.block)});`);
        else if (ts.isIdentifier(name)) add(`protected readonly ${name.text} = computed${type}(() => ${block(ex(part.value))});`);
        else { const from = ex(part.value); for (const [one, path] of paths(name, /^[\w.[\]!()]+$/.test(from) ? from : `(${from})`)) add(`protected readonly ${one} = computed(() => ${path});`); }
      } else if (part.kind === 'function') add(`protected readonly ${name.getText()} = ${ex(part.fn)};`);
      else if (part.kind === 'plain') { for (const [one, path] of paths(name, ts.isIdentifier(name) ? ex(part.value) : `(${ex(part.value)})`)) add(`protected readonly ${one}${part.type ? `: ${part.type}` : ''} = ${path};`); }
      else if (part.kind === 'element') { uses.core.add('viewChild'); if (engines.has(name)) add(`protected readonly ${name} = viewChild(Gantt);`); else { uses.core.add('type ElementRef'); add(`private readonly ${name} = viewChild<ElementRef<${part.type}>>('${name}');`); } }
      else if (part.kind === 'ref') add(`private ${name}${part.type ? `: ${part.type} | undefined` : ''} = ${part.first ? ex(part.first) : 'undefined'};`);
      else if (part.kind === 'listen') { uses.core.add('signal').add('DestroyRef').add('inject'); add('private readonly version = signal(0);'); start.push(`inject(DestroyRef).onDestroy(this.${part.store}.subscribe(() => this.version.update((now) => now + 1)));`); }
      else if (part.kind === 'effect') {
        const { wants, missing } = heard(part, scope);
        const { run } = part;
        const looks = some(run, (one) => ts.isIdentifier(one) && scope.kindOf(one) === 'element');
        const undoes = ts.isBlock(run.body) ? run.body.statements.some((one) => ts.isReturnStatement(one) && one.expression) : false;
        const text = shift(ex(run), 2);
        start.push(...said);
        if (!ts.isBlock(run.body) && checker.getTypeAtLocation(run.body).getCallSignatures().length) { uses.core.add('DestroyRef').add('inject'); start.push(`inject(DestroyRef).onDestroy(${shift(ex(run.body), 2)});`); continue; }
        const kind = looks || !wants.length ? 'afterRenderEffect' : 'effect';
        uses.core.add(kind);
        const before = missing.map((one) => `\n      this.${one}();`).join('');
        const inside = ts.isBlock(run.body) ? text.slice(text.indexOf('{') + 1) : `\n      ${ex(run.body)};\n    }`;
        start.push(`${kind}((${undoes ? 'onCleanup' : ''}) => {${before}${inside.replace(/\n( *)return ([^;]*(?:\([^)]*\) => [^;]*|subscribe\([^;]*));(?=\n\s*\}$)/, '\n$1onCleanup($2);')});`);
      } else if (part.kind === 'draw') view = { node: part.node };
      else if (part.kind === 'early') early.push(part.node);
      else no(part.node, part.kind);
    }
    if (live) add(`// The store as it is now: what reads it here is drawn again when it changes.\n  protected readonly live = () => (this.version(), this.${scope.parts.find(({ kind }) => kind === 'listen').store});`);
    const early2 = early.map((node) => {
      const then = ts.isBlock(node.thenStatement) ? node.thenStatement.statements : [node.thenStatement];
      if (then.length !== 1 || !ts.isReturnStatement(then[0])) no(node, 'an early return with steps');
      return { test: node.expression, node: bare(then[0].expression) };
    });
    view = (early2.length ? d.choose([...early2, view]) : draw.value(view.node)).replace(/\}\}&ngsp;\{\{/g, '}} {{')
      // A space after a block is left out, however it is written.
      .replace(/(\}\}\}|(?<!\})\})&ngsp;/g, "$1{{ ' ' }}");
    if (live && !members.some((one) => one.includes('readonly live'))) add(`// The store as it is now: what reads it here is drawn again when it changes.\n  protected readonly live = () => (this.version(), this.${scope.parts.find(({ kind }) => kind === 'listen').store});`);
    const title2 = scope.node.name.text;
    const list = [...imported].filter((one) => one !== title2).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    const template = shift(view, 0).replace(/[`\\]|\$(?=\{)/g, '\\$&');
    return `${about ? `/** ${about.replace(/\s*\n\s*\*?\s*/g, ' ')} */\n` : ''}@Component({\n  selector: 'app-${main === scope ? block : kebab(title2)}',\n  imports: [${list.join(', ')}],${main === scope ? '' : "\n  host: { style: 'display: contents' },"}\n  template: \`\n    ${template}\n  \`,\n})\nexport class ${title2} {\n${[...[...aliases].filter(([name]) => new RegExp(`(?<![\\w$.'-])${name}(?![\\w$'])`).test(template)).map(([, text]) => text), ...members].map((one) => `  ${one}`).join('\n')}${start.length ? `\n\n  constructor() {\n${start.map((one) => `    ${one}`).join('\n')}\n  }` : ''}\n}`;
  }
}
