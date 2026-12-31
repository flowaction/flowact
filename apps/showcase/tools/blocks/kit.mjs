// What each component of a kit takes and tells, read from the types of the kit itself.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ts } from './read.mjs';

/** Name to `{ props, events, part }`. A part takes every attribute and listener of its element as it stands. */
export function vueKit() {
  const roots = ['ui-vue', 'vue'].map((name) => fileURLToPath(new URL(`../../../../packages/${name}/src/index.ts`, import.meta.url)));
  const program = ts.createProgram(roots, { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ESNext, strict: true, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] });
  const checker = program.getTypeChecker();
  const kit = new Map();
  for (const root of roots) {
    for (const symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(root)))) {
      const own = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      if (!(own.flags & ts.SymbolFlags.Value) || !/^[A-Z][a-z]/.test(symbol.name)) continue;
      const type = checker.getTypeOfSymbol(own);
      const made = type.getConstructSignatures()[0]?.getReturnType().getProperty('$props') ?? type.getCallSignatures()[0]?.parameters[0];
      if (!made) continue;
      const names = checker.getPropertiesOfType(checker.getTypeOfSymbol(made)).map((one) => one.name);
      const events = new Set(names.filter((one) => /^on[A-Z]/.test(one) && !one.startsWith('onVnode')));
      kit.set(symbol.name, { props: new Set(names.filter((one) => !events.has(one))), events, part: events.size > 40 });
    }
  }
  return kit;
}

/** The components of the Angular kit: the selector as `{ tag, attribute }`, what goes in and what comes out. */
export function angularKit() {
  const kit = new Map();
  // Every name that can be imported, by the half of the kit it is in.
  kit.exports = new Map();
  for (const name of ['ui-angular', 'angular']) {
    const folder = new URL(`../../../../packages/${name}/`, import.meta.url);
    const readme = readFileSync(new URL('README.md', folder), 'utf8');
    const root = fileURLToPath(new URL('src/index.ts', folder));
    const program = ts.createProgram([root], { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ESNext, strict: true, experimentalDecorators: true, allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] });
    const checker = program.getTypeChecker();
    for (const symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(root)))) {
      kit.exports.set(symbol.name, name === 'angular' ? 'views' : 'ui');
      const own = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      const node = own.declarations?.find(ts.isClassDeclaration);
      const said = node && ts.getDecorators(node)?.[0]?.getText();
      const selector = said && /selector: ['`]([^'`]+)['`]/.exec(said)?.[1];
      if (!selector) continue;
      const file = node.getSourceFile().text;
      const [, tag, attribute] = /^([\w-]*)(?:\[([\w]+)\])?/.exec(selector);
      const inputs = new Map();
      const outputs = new Map();
      for (const list of said.matchAll(/inputs: \[([^\]]*)\]/g)) for (const [, one] of list[1].matchAll(/'([^']+)'/g)) inputs.set(one.split(':').at(-1).trim(), '');
      for (const list of said.matchAll(/outputs: \[([^\]]*)\]/g)) for (const [, one] of list[1].matchAll(/'([^']+)'/g)) outputs.set(one.split(':').at(-1).trim(), '');
      for (const one of checker.getPropertiesOfType(checker.getDeclaredTypeOfSymbol(own))) {
        const type = checker.typeToString(checker.getTypeOfSymbol(one));
        const alias = /alias: '([^']+)'/.exec(one.declarations?.[0]?.getText() ?? '')?.[1] ?? one.name;
        const head = one.declarations?.[0]?.getText() ?? '';
        if (/^@Input/.test(head)) inputs.set(alias, type);
        if (/^@Output/.test(head) || type.startsWith('EventEmitter')) outputs.set(alias, type);
        if (/^(InputSignal|ModelSignal)/.test(type)) inputs.set(alias, type);
        if (/^(OutputEmitterRef|ModelSignal)/.test(type)) outputs.set(type.startsWith('Model') ? `${alias}Change` : alias, type);
      }
      const meant = new RegExp(`Selector: \`${selector.replace(/[[\]]/g, '\\$&')}\`\\. Meant for \`(\\w+)\``).exec(readme)?.[1];
      kit.set(symbol.name, { tag: tag || meant || 'div', attribute, inputs, outputs, bare: /'contents'/.test(said) || (/host: HOST/.test(said) && /const HOST[^\n]*'contents'/.test(file)), from: `@flowact/${name}` });
    }
  }
  return kit;
}
