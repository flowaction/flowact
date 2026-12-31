// What each component of a kit takes and tells, read from the types of the kit itself.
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
