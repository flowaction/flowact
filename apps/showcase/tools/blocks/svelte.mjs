// Writes a React block as a Svelte component.
import { bare, ByHand, hasJsx, inPlace, isFunction, no, styles, ts } from './read.mjs';
import { drawer, native } from './draw.mjs';
import { around, coder, first, heard, HTML, imports, kebab, shift, simple } from './code.mjs';

const quoted = (text) => (text.includes('"') ? `'${text}'` : `"${text}"`);
const VOID = ['input', 'br', 'hr', 'img', 'path', 'circle', 'rect', 'line', 'polyline'];
const move = (module, name) => (name === 'GridColumn' ? ['@flowact/grid', 'ColumnDef'] : [module === '@flowact/ui-react' ? '@flowact/ui-svelte' : module === '@flowact/react' ? '@flowact/svelte' : module, name]);

export function svelte(block, { parts, note }, checker) {
  const main = parts.find((one) => one.main);
  const others = parts.filter((one) => one.kind === 'component' && !one.main);
  const file = (one) => `${block}-${kebab(one.node.name.text)}.svelte`;
  return Object.fromEntries([main, ...others].map((one) => [one === main ? `${block}.svelte` : file(one), component(one, one === main ? note : undefined).replace(/\bColumnDef as GridColumn\b|\bGridColumn\b/g, 'ColumnDef')]));

  function component(scope, about) {
    let live = false;
    const engines = new Set(scope.parts.filter(({ kind, node }) => kind === 'element' && /Engine/.test(node.getText())).map(({ name }) => name));
    const code = coder(scope, checker, {
      inPlace,
      get: (name) => (engines.has(name) ? `${name}?.engine()` : name),
      set: (name, text) => `${name} = ${text}`,
      inside: (text) => `(${text})`,
      live: () => { live = true; return 'live()'; },
    });
    const { ex } = code;
    const isNumber = (node) => { const type = checker.getTypeAtLocation(node); return [...(type.isUnion() ? type.types : [type])].every((one) => one.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.Undefined)); };

    const style = (node) => {
      const all = styles(node);
      const set = ({ plain, node: from, unitless, when, unless }) => {
        if (when || unless) {
          const value = plain !== undefined ? `'${plain}'` : `\`\${${ex(from)}}${!unitless && isNumber(from) ? 'px' : ''}\``;
          return `{${when ? `${ex(when)} ? ${value} : ''` : `${ex(unless)} ? '' : ${value}`}}`;
        }
        if (plain !== undefined) return plain;
        if (ts.isTemplateExpression(from)) return from.head.text + from.templateSpans.map((span) => `{${ex(span.expression)}}${span.literal.text}`).join('');
        return `{${ex(from)}}${!unitless && isNumber(from) ? 'px' : ''}`;
      };
      return `style=${quoted(all.map((one) => `${one.name}: ${set(one)}`).join('; '))}`;
    };
    const attr = (one, tag) => {
      let name = HTML[one.name] ?? one.name;
      if (name === 'ref') return `bind:this={${one.value.getText()}}`;
      if (name === 'style') return style(one.value);
      if (/^on(Click|Key|Pointer|Drag|Drop|Scroll|Focus|Blur|Mouse|Input)/.test(name) || (native(tag) && /^on[A-Z]/.test(name))) name = name.toLowerCase();
      if (one.plain) return name;
      if (one.text !== undefined && !one.when && !/[{}\\]/.test(one.text)) return `${name}=${quoted(one.text)}`;
      const text = one.when ? `${ex(one.when)} ? ${ex(one.value)} : undefined` : ex(one.value);
      return text === name ? `{${name}}` : `${name}={${text}}`;
    };
    const consts = (list) => list.map((one) => `{@const ${one.name.getText()} = ${ex(one.initializer)}}`).join('');
    const d = {
      // Svelte drops a space at the edge of an element or a block, where React keeps it.
      text: (text, atStart, atEnd) => text.replace(/[{}]/g, (c) => `{'${c}'}`).replace(/^ /, atStart ? "{' '}" : ' ').replace(/ $/, atEnd ? "{' '}" : ' '),
      space: (text, atStart, atEnd) => (atStart || atEnd ? `{' '}` : text),
      show: (node, when) => (when ? `{${ex(when)} ? ${ex(node)} : ''}` : `{${ex(node)}}`),
      choose: (list, listed) => `${list.map(({ test, node }, i) => `{${i ? ':else' : '#'}${test ? `${i ? ' ' : ''}if ${ex(test)}` : ''}}${draw.value(node, listed)}`).join('')}{/if}`,
      keyed: (key, draws) => `{#key ${ex(key)}}${draws()}{/key}`,
      each: ({ list, item, index, key, consts: own, body }) => `{#each ${ex(list)} as ${item ? item.getText() : '_'}${index ? `, ${index.getText()}` : ''}${key ? ` (${ex(key)})` : ''}}${consts(own)}${body()}{/each}`,
      element: (tag, attrs, inner) => {
        const shown = [];
        const slots = [];
        const fn = (name, node, params) => { const { consts: own, drawn } = draw.body(node); slots.push(`{#snippet ${name}(${params})}${consts(own)}${draw.value(drawn)}{/snippet}`); };
        for (const one of attrs) {
          if (one.props) shown.push('{...props}');
          else if (one.name === 'renderCard') fn('card', one.value, `{ record${one.value.parameters[0].name.getText() === 'record' ? '' : `: ${one.value.parameters[0].name.getText()}`} }`);
          else if (one.name === 'trigger') slots.push(`{#snippet trigger(props)}${draw.node(one.value, [{ props: true }])}{/snippet}`);
          else if (one.value && hasJsx(one.value)) no(one.node, 'an element as a value');
          else shown.push(attr(one, tag));
        }
        if (inner?.fn) fn('children', inner.fn, inner.fn.parameters.map((p) => p.name.getText()).join(', '));
        const open = `<${tag}${shown.length ? ` ${shown.join(' ')}` : ''}`;
        const content = slots.join('') + (inner?.drawn ?? '');
        return content || inner ? `${open}>${content}</${tag}>` : native(tag) && !VOID.includes(tag) ? `${open}></${tag}>` : `${open} />`;
      },
    };
    const draw = drawer(d);

    const script = [];
    const early = [];
    let view;
    const extra = new Map();
    const add = (text) => script.push(`  ${text}`);
    if (scope.props) add(`let ${scope.props.name.getText()}: ${scope.props.type.getText()} = $props();`);
    const kindOnly = scope.parts.filter(({ kind }) => !['draw', 'early'].includes(kind));
    for (const part of kindOnly) {
      const { name } = part;
      const text = typeof name === 'string' ? name : name?.getText();
      const type = part.type ? `<${part.type}>` : '';
      for (const line of part.node.getFullText().slice(0, part.node.getStart() - part.node.getFullStart()).split('\n').map((one) => one.trim()).filter((one) => one.startsWith('//'))) add(line);
      if (part.kind === 'state') add(`let ${name} = $state${!part.first || simple(part.first) ? '' : '.raw'}${type}(${first(part, ex)});`);
      else if (part.kind === 'once') add(`const ${text} = ${first(part, ex)};`);
      else if (part.kind === 'derived') add(part.block ? `const ${text} = $derived.by(${ex(part.block)});` : `const ${text}${part.type ? `: ${part.type}` : ''} = $derived(${ex(part.value)});`);
      else if (part.kind === 'function') add(`const ${text} = ${ex(part.fn)};`);
      else if (part.kind === 'plain') add(`const ${text}${part.type ? `: ${part.type}` : ''} = ${ex(part.value)};`);
      else if (part.kind === 'element') add(`let ${name} = $state<${engines.has(name) ? 'GanttExports' : part.type}>();`);
      else if (part.kind === 'ref') add(`let ${name}${part.type ? `: ${part.type} | undefined` : ''} = ${part.first ? ex(part.first) : 'undefined'};`);
      else if (part.kind === 'listen') { extra.set('svelte', ['onMount']); add('let version = $state(0);'); add(`onMount(() => ${part.store}.subscribe(() => { version++; }));`); }
      else if (part.kind === 'effect') {
        const { wants, missing } = heard(part, scope);
        if (!wants.length) { extra.set('svelte', ['onMount']); add(`onMount(${ex(part.run)});`); }
        else if (!missing.length) add(`$effect(${ex(part.run)});`);
        else add(`$effect(() => {\n    void ${missing.join(', ')};${ts.isBlock(part.run.body) ? ex(part.run.body).slice(1) : `\n    ${ex(part.run.body)};\n  }`});`);
      } else if (part.kind === 'drawer') throw new ByHand(`${block}: a function that draws`);
      else throw new ByHand(`${block}: ${part.kind}`);
    }
    for (const part of scope.parts) {
      if (part.kind === 'draw') view = draw.value(part.node);
      if (part.kind === 'early') early.push(part.node);
    }
    for (const node of early.reverse()) {
      const then = ts.isBlock(node.thenStatement) ? node.thenStatement.statements : [node.thenStatement];
      if (then.length !== 1 || !ts.isReturnStatement(then[0])) no(node, 'an early return with steps');
      view = `{#if ${ex(node.expression)}}\n      ${draw.value(bare(then[0].expression))}\n    {:else}\n      ${shift(view, 2)}\n    {/if}`;
    }
    if (live) { const i = script.findIndex((one) => one.includes('version++')); script.splice(i + 1, 0, '  // The store as it is now: what reads it here is drawn again when it changes.', `  const live = () => (void version, ${scope.parts.find(({ kind }) => kind === 'listen').store});`); }
    const top = around(parts, scope.node, checker).map(({ node }) => `  ${shift(node.getFullText().replace(/^\s*\/\*\*[\s\S]*?\*\/\s*(?=import)/, '').trim().replace(/^export /, ''), 2)}`);
    const all = [...top, ...script].join('\n');
    const uses = `${all}\n${view}`;
    if (engines.size) extra.set('@flowact/svelte', ['type GanttExports']);
    const own = others.filter((one) => new RegExp(`<${one.node.name.text}[ />]`).test(view)).map((one) => `import ${one.node.name.text} from './${file(one)}';`);
    const lines = imports(parts, uses, move, extra);
    return `${about ? `<!-- ${about.replace(/\s*\n\s*\*?\s*/g, ' ')} -->\n` : ''}<script lang="ts">\n${[...lines, ...own].map((one) => `  ${one}`).join('\n')}\n${top.length ? `\n${top.join('\n')}\n` : ''}${script.length ? `\n${script.join('\n')}\n` : ''}</script>\n\n${shift(view, -4)}\n`;
  }
}
void isFunction;
