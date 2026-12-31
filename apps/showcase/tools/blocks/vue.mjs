// Writes a React block as Vue single-file components.
import { bare, ByHand, hasJsx, inPlace, isFunction, no, some, styles, ts } from './read.mjs';
import { drawer, native } from './draw.mjs';
import { around, coder, first, heard, HTML, imports, kebab, numeric, shift, simple } from './code.mjs';
import { vueKit } from './kit.mjs';

const VOID = ['input', 'br', 'hr', 'img'];
const move = (module, name) => (name === 'GridColumn' ? ['@flowact/grid', 'ColumnDef'] : [module === '@flowact/ui-react' ? '@flowact/ui-vue' : module === '@flowact/react' ? '@flowact/vue' : module, name]);
/** What a template can reach without the script. */
const GLOBALS = /(?<![\w$.'-])(crypto|print|requestAnimationFrame|document|window|navigator|setTimeout|clearTimeout|setInterval|structuredClone|File|Blob|URL|CSS|getComputedStyle)(?=[.(])/;
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
let kit;

export function vue(block, { parts, note }, checker) {
  kit ??= vueKit();
  const main = parts.find((one) => one.main);
  const others = parts.filter((one) => one.kind === 'component' && !one.main);
  const file = (one) => `${block}-${kebab(one.node.name.text)}.vue`;
  const own = new Map(others.map((one) => [one.node.name.text, one]));
  return Object.fromEntries([main, ...others].map((one) => [one === main ? `${block}.vue` : file(one), component(one, one === main ? note : undefined).replace(/\bColumnDef as GridColumn\b|\bGridColumn\b/g, 'ColumnDef')]));

  function component(scope, about) {
    let live = false;
    const hoisted = [];
    const engines = new Set(scope.parts.filter(({ kind, node }) => kind === 'element' && /Engine/.test(node.getText())).map(({ name }) => name));
    const value = (name, drawing) => (drawing ? name : `${name}.value`);
    const code = coder(scope, checker, {
      inPlace,
      get: (name, kind, drawing) => (engines.has(name) ? `${value(name, drawing)}?.engine` : ['state', 'derived', 'element'].includes(kind) ? value(name, drawing) : name),
      set: (name, text, drawing) => `${value(name, drawing)} = ${text}`,
      inside: (text) => `(${text})`,
      live: () => { live = true; return 'live()'; },
      emit: () => undefined,
      swap: (node, ex, drawing) => {
        // The events of an element come without its type here.
        if (drawing && ts.isPropertyAccessExpression(node) && node.name.text === 'currentTarget') return `(${ex(node.expression)}.currentTarget as ${checker.typeToString(checker.getTypeAtLocation(node)).replace(/^.*?(HTML\w+).*$/, '$1')})`;
        return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && scope.kindOf(node.expression) === 'prop' && /^on[A-Z]/.test(node.expression.text) ? `emit('${kebab(node.expression.text.slice(2))}'${node.arguments.map((one) => `, ${ex(one)}`).join('')})` : undefined;
      },
    });
    const { ex, seen } = code;
    const quoted = (text) => (!text.includes('"') ? `"${text}"` : !text.includes("'") ? `'${text}'` : `"${text.replaceAll('"', '&quot;')}"`);

    const style = (node) => {
      const all = styles(node);
      if (all.every((one) => one.plain !== undefined && !one.when && !one.unless)) return `style=${quoted(all.map((one) => `${one.name}: ${one.plain}`).join('; '))}`;
      const set = ({ plain, node: from, unitless, when, unless }) => {
        const text = plain !== undefined ? `'${plain}'` : !unitless && numeric(checker, from) ? `\`\${${seen(from)}}px\`` : seen(from);
        return when ? `${seen(when)} ? ${text} : undefined` : unless ? `${seen(unless)} ? undefined : ${text}` : text;
      };
      return `:style=${quoted(`{ ${all.map((one) => `${one.name.startsWith('--') ? `'${one.name}'` : camel(one.name)}: ${set(one)}`).join(', ')} }`)}`;
    };

    /** The function of an event: what it does when it takes nothing, a function when it does. A name the template cannot reach moves it to the script. */
    const handler = (name, node, tag) => {
      if (isFunction(node)) {
        // The props of a control that takes one value or many do not say which one the function gets.
        const [param] = node.parameters;
        const typed = /^(Select|Combobox)$/.test(tag) && param && !param.type && ts.isIdentifier(param.name);
        const text = typed ? seen(node).replace(/^\((\w+)\)/, (_, one) => `(${one}: ${checker.typeToString(checker.getTypeAtLocation(param))})`) : seen(node);
        if (GLOBALS.test(text)) {
          const outer = new Set();
          some(node, (id) => { const symbol = ts.isIdentifier(id) && code.at(id); for (const d of symbol?.declarations ?? []) if (d.getSourceFile() === node.getSourceFile() && d.pos >= scope.fn.pos && d.end <= scope.fn.end && !(d.pos >= node.pos && d.end <= node.end) && !scope.kindOf(id) && !scope.setterOf(id)) outer.add(id.text); return false; });
          if (outer.size) no(node, `a function for the script that uses ${[...outer]}`);
          const title = `on${name.replace(/^on/, '')}${hoisted.length ? hoisted.length + 1 : ''}`;
          hoisted.push(`const ${title} = ${shift(ex(node), -(/\n( *)\S[^\n]*$/.exec(node.getSourceFile().text.slice(0, node.getStart()))?.[1].length ?? 2) + 2)};`);
          return title;
        }
        if (!node.parameters.length && !ts.isBlock(node.body) && !code.keeps(node) && !node.modifiers && tag !== 'Form') {
          const steps = code.steps(node.body);
          return steps.some((one) => one.startsWith('if')) ? `() => { ${steps.join(' ')} }` : steps.join(' ').replace(/;$/, '').replace(/^void /, '');
        }
        return tag === 'Form' && !ts.isBlock(node.body) && code.acts(node.body) && !/^\([^)]*\) => \{/.test(text) ? text.replace(/=> ([\s\S]*)$/, '=> { $1; }') : text;
      }
      if (ts.isIdentifier(node) && scope.kindOf(node) === 'prop') return `(value) => emit('${kebab(node.text.slice(2))}', value)`;
      return seen(node);
    };
    /** The state a handler does nothing but set. */
    const sets = (node) => {
      const from = bare(node);
      if (ts.isIdentifier(from)) return scope.setterOf(from);
      if (!isFunction(from) || from.parameters.length !== 1 || ts.isBlock(from.body)) return undefined;
      const call = bare(from.body);
      return code.isSet(call) && bare(call.arguments[0]).getText() === from.parameters[0].name.getText() ? scope.setterOf(call.expression) : undefined;
    };

    const attributes = (tag, attrs) => {
      const known = kit.get(tag);
      const shown = [];
      const by = new Map(attrs.filter((one) => one.name).map((one) => [one.name, one]));
      const event = (name) => {
        const react = name.slice(2);
        if (native(tag)) return react.toLowerCase();
        if (own.has(tag)) return kebab(react);
        if (known.part) return react.toLowerCase();
        if (known.events.has(name)) return kebab(react);
        if (react === 'Change' && known.events.has('onUpdate:modelValue')) return 'update:model-value';
        const only = react === 'Change' && ['Selected', 'Items', 'Sizes'].map((one) => one.toLowerCase()).find((one) => known.events.has(`onUpdate:${one}`));
        if (only) return `update:${only}`;
        const model = /^(\w+)Change$/.exec(react)?.[1];
        if (model && known.events.has(`onUpdate:${model[0].toLowerCase()}${model.slice(1)}`)) return `update:${model[0].toLowerCase()}${model.slice(1)}`;
        return react.toLowerCase();
      };
      const title = (name) => {
        if (native(tag)) return HTML[name] ?? name;
        if (/^(aria-|data-)/.test(name) || own.has(tag)) return kebab(name);
        if (known.part) return HTML[name] ?? name;
        if (!known.props.has(name) && known.props.has('modelValue') && /^(value|checked|pressed)$/.test(name)) return 'model-value';
        if (!known.props.has(name) && /^default(Checked|Pressed)$/.test(name)) return 'default-value';
        return known.props.has(name) ? kebab(name) : (HTML[name] ?? name);
      };
      // A value and the function that does nothing but keep it are one `v-model`.
      const models = new Map();
      for (const one of attrs) {
        if (!/^on[A-Z]/.test(one.name ?? '') || native(tag) || one.when) continue;
        const told = event(one.name);
        if (!told.startsWith('update:')) continue;
        const prop = [...by.values()].find((two) => camel(`update:${title(two.name)}`) === camel(told));
        const state = sets(one.value);
        if (prop && state && !prop.when && prop.value && ts.isIdentifier(prop.value) && prop.value.text === state) { models.set(prop, `v-model${told === 'update:model-value' ? '' : `:${kebab(told.slice(7))}`}="${state}"`); models.set(one, ''); }
      }
      for (const one of attrs) {
        if (one.raw) { if (/^v-(for|if|else)/.test(one.raw)) shown.unshift(one.raw); else shown.push(one.raw); continue; }
        if (models.has(one)) { if (models.get(one)) shown.push(models.get(one)); continue; }
        const { name } = one;
        if (name === 'ref') shown.push(`ref="${one.value.getText()}"`);
        else if (name === 'style') shown.push(style(one.value));
        else if (/^on[A-Z]/.test(name)) {
          if (one.when) no(one.node, 'a listener that is not always there');
          shown.push(`@${event(name)}=${quoted(handler(name, one.value, tag))}`);
        } else if (one.plain) shown.push(title(name));
        else if (one.text !== undefined && !one.when && !one.text.includes('\\')) shown.push(`${title(name)}=${quoted(one.text)}`);
        else {
          const text = one.when ? `${seen(one.when)} ? ${seen(one.value)} : undefined` : seen(one.value);
          shown.push(`:${title(name)}=${quoted(text)}`);
        }
      }
      return shown;
    };

    const kids = (node, raw) => (draw.one(node) ? draw.node(node, [{ raw }], true) : `<template ${raw}>${draw.value(node, true)}</template>`);
    const d = {
      text: (text) => text.replace(/\{\{/g, "{{ '{{' }}"),
      space: (text, atStart, atEnd) => (atStart || atEnd ? "{{ ' ' }}" : text),
      show: (node, when) => (when ? `{{ ${seen(when)} ? ${seen(node)} : '' }}` : `{{ ${seen(node)} }}`),
      choose: (list) => list.map(({ test, node }, i) => kids(node, `v-${i ? 'else' : ''}${i && test ? '-' : ''}${test ? `if=${quoted(seen(test))}` : ''}`)).join(''),
      keyed: (key, draws) => draws([{ raw: `:key=${quoted(seen(key))}` }]),
      each: ({ list, item, index, key, consts, drawn }) => {
        if (consts.length) no(consts[0], 'a constant in a list');
        const raw = `v-for=${quoted(`${index ? `(${item ? item.getText() : '_'}, ${index.getText()})` : item ? item.getText() : '_'} in ${seen(list)}`)}${key ? ` :key=${quoted(seen(key))}` : ''}`;
        return kids(drawn, raw);
      },
      element: (tag, attrs, inner) => {
        const slots = [];
        const shown = attributes(tag, attrs.filter((one) => {
          if (one.name === 'renderCard') {
            const { consts, drawn } = draw.body(one.value);
            if (consts.length) no(consts[0], 'a constant in a card');
            const name = one.value.parameters[0].name.getText();
            slots.push(`<template #card="{ record${name === 'record' ? '' : `: ${name}`} }">${draw.value(drawn)}</template>`);
          } else if (one.name === 'trigger') slots.push(`<template #trigger="props">${draw.node(one.value, [{ raw: 'v-bind="props"' }])}</template>`);
          else if (one.value && hasJsx(one.value)) no(one.node, 'an element as a value');
          else return true;
          return false;
        }));
        if (inner?.fn) slots.push(`<template #default="{ ${tag === 'Carousel' ? 'item: ' : ''}${inner.fn.parameters[0].name.getText()} }">${draw.value(draw.body(inner.fn).drawn)}</template>`);
        const open = `<${tag}${shown.length ? ` ${shown.join(' ')}` : ''}`;
        const drawn = inner?.drawn ?? '';
        const content = slots.length && drawn.trim() ? `${slots.join('')}<template #default>${drawn}</template>` : slots.join('') + drawn;
        return VOID.includes(tag) || !content ? `${open} />` : `${open}>${content}</${tag}>`;
      },
    };
    const draw = drawer(d);

    const script = [];
    const early = [];
    let view;
    const add = (text) => script.push(text);
    const emits = [];
    if (scope.props) {
      const type = checker.getTypeAtLocation(scope.props);
      for (const one of type.getProperties().filter(({ name }) => /^on[A-Z]/.test(name))) {
        const [call] = checker.getTypeOfSymbolAtLocation(one, scope.props).getCallSignatures();
        emits.push([one.name, call.parameters.map((param) => `${param.name}: ${checker.typeToString(checker.getTypeOfSymbolAtLocation(param, scope.props))}`).join(', ')]);
      }
      const names = scope.props.name.elements.map((one) => one.getText()).filter((one) => !/^on[A-Z]/.test(one));
      const given = scope.props.type;
      const typed = ts.isTypeLiteralNode(given) ? `{ ${given.members.filter((one) => !/^on[A-Z]/.test(one.name.getText())).map((one) => one.getText().replace(/;$/, '')).join('; ')} }` : `Omit<${given.getText()}, ${emits.map(([name]) => `'${name}'`).join(' | ')}>`;
      add(`const { ${names.join(', ')} } = defineProps<${typed}>();`);
      if (emits.length) add(`const emit = defineEmits<{ ${emits.map(([name, params]) => `${kebab(name.slice(2))}: [${params}]`).join('; ')} }>();`);
    }
    /** Every name of a pattern with the way to its value. */
    const paths = (name, text) => (ts.isIdentifier(name) ? [[name.text, text]] : name.elements.flatMap((one, i) => {
      if (ts.isOmittedExpression(one)) return [];
      if (one.initializer || one.dotDotDotToken) no(one, 'a default or a rest');
      return paths(one.name, ts.isArrayBindingPattern(name) ? `${text}[${i}]` : `${text}.${(one.propertyName ?? one.name).text}`);
    }));
    const computed = (text) => `computed(() => ${/^\{/.test(text) ? `(${text})` : text})`;
    /** An effect, whose last word may be how it is undone. */
    const effect = (run, before = '') => {
      const text = ex(run);
      const undone = ts.isBlock(run.body) && some(run.body, (one) => ts.isReturnStatement(one) && one.expression && one.parent === run.body);
      if (!ts.isBlock(run.body)) return checker.getTypeAtLocation(run.body).getCallSignatures().length ? { undo: ex(run.body) } : { text: `() => { ${before}${ex(run.body)}; }` };
      return { undone, text: `(${undone ? 'onCleanup' : ''}) => {${before && `\n    ${before}`}${ex(run.body).slice(1).replace(/\n( *)return ([^;]*(?:\([^)]*\) => [^;]*|subscribe\([^;]*));(?=\n\s*\}$)/, '\n$1onCleanup($2);')}` };
    };
    for (const part of scope.parts) {
      const { name } = part;
      if (['draw', 'early'].includes(part.kind)) continue;
      const text = typeof name === 'string' ? name : name?.getText();
      const type = part.type ? `<${part.type}>` : '';
      for (const line of part.node.getFullText().slice(0, part.node.getStart() - part.node.getFullStart()).split('\n').map((one) => one.trim()).filter((one) => one.startsWith('//'))) add(line);
      if (part.kind === 'state') add(`const ${name} = ${!part.first || simple(part.first) ? 'ref' : 'shallowRef'}${type}(${first(part, ex)});`);
      else if (part.kind === 'once') add(`const ${text} = ${first(part, ex)};`);
      else if (part.kind === 'derived') {
        if (part.block) add(`const ${text} = computed(${shift(ex(part.block), -2)});`);
        else if (ts.isIdentifier(name)) add(`const ${text} = ${part.type ? `computed<${part.type}>(() => ${ex(part.value).replace(/^\{[\s\S]*\}$/, '($&)')})` : computed(shift(ex(part.value), -2))};`);
        else for (const [one, path] of paths(name, `${/^[\w.[\]!()]+$/.test(ex(part.value)) ? ex(part.value) : `(${ex(part.value)})`}`)) add(`const ${one} = computed(() => ${path});`);
      } else if (part.kind === 'function') add(`const ${text} = ${shift(ex(part.fn), -2)};`);
      else if (part.kind === 'plain') add(`const ${text}${part.type ? `: ${part.type}` : ''} = ${shift(ex(part.value), -2)};`);
      else if (part.kind === 'element') add(`const ${name} = useTemplateRef<${engines.has(name) ? 'InstanceType<typeof Gantt>' : part.type}>('${name}');`);
      else if (part.kind === 'ref') add(`let ${name} = ${part.first ? ex(part.first) : 'undefined'}${part.type ? ` as ${part.type} | undefined` : ''};`);
      else if (part.kind === 'listen') { add('const version = ref(0);'); add(`onUnmounted(${part.store}.subscribe(() => { version.value++; }));`); }
      else if (part.kind === 'effect') {
        const { wants, missing } = heard(part, scope);
        const made = effect(part.run, wants.length && missing.length ? `void [${missing.map((one) => ex(part.deps.elements.find((d) => d.getText() === one))).join(', ')}];${ts.isBlock(part.run.body) ? '' : ' '}` : '');
        const now = shift(made.text ?? '', -2);
        if (made.undo) add(`onUnmounted(${shift(made.undo, -2)});`);
        else if (wants.length || made.undone) add(`watchEffect(${now}, { flush: 'post' });`);
        else add(`onMounted(${now});`);
      } else if (part.kind === 'drawer') throw new ByHand(`${block}: a function that draws`);
      else throw new ByHand(`${block}: ${part.kind}`);
    }
    for (const part of scope.parts) {
      if (part.kind === 'draw') view = { node: part.node };
      if (part.kind === 'early') early.push(part.node);
    }
    const shows = [];
    for (const node of early) {
      const then = ts.isBlock(node.thenStatement) ? node.thenStatement.statements : [node.thenStatement];
      if (then.length !== 1 || !ts.isReturnStatement(then[0])) no(node, 'an early return with steps');
      shows.push({ test: node.expression, node: bare(then[0].expression) });
    }
    view = shows.length ? d.choose([...shows, view]).replace(/></g, '>\n    <') : draw.value(view.node);
    if (live) { const i = script.findIndex((one) => one.includes('version.value++')); script.splice(i + 1, 0, '// The store as it is now: what reads it here is drawn again when it changes.', `const live = () => (void version.value, ${scope.parts.find(({ kind }) => kind === 'listen').store});`); }
    script.push(...hoisted);
    const top = around(parts, scope.node, checker).map(({ node }) => node.getFullText().replace(/^\s*\/\*\*[\s\S]*?\*\/\s*(?=import)/, '').trim().replace(/^export /, ''));
    const all = [...top, ...script].join('\n');
    const uses = `${all}\n${view}`;
    const extra = new Map([['vue', ['computed', 'onMounted', 'onUnmounted', 'ref', 'shallowRef', 'useTemplateRef', 'watchEffect'].filter((one) => new RegExp(`(?<![\\w.])${one}[(<]`).test(all))]]);
    if (!extra.get('vue').length) extra.delete('vue');
    const used = others.filter((one) => new RegExp(`<${one.node.name.text}[ />]`).test(view)).map((one) => `import ${one.node.name.text} from './${file(one)}';`);
    const lines = imports(parts, uses, move, extra);
    return `${about ? `<!-- ${about.replace(/\s*\n\s*\*?\s*/g, ' ')} -->\n` : ''}<script setup lang="ts">\n${[...lines, ...used].join('\n')}\n${top.length ? `\n${top.join('\n')}\n` : ''}${script.length ? `\n${script.join('\n')}\n` : ''}</script>\n\n<template>\n  ${shift(view, -2)}\n</template>\n`;
  }
}
