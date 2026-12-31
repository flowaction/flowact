// Checks the types of the Angular blocks, templates included: node test/ng-check.mjs. The compiler asks for a later
// TypeScript than the rest of this repository uses, and works with this one.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCompilerHost, formatDiagnostics, performCompilation, readConfiguration } from '@angular/compiler-cli';

const folder = fileURLToPath(new URL('../src/blocks/angular/', import.meta.url));
const { options } = readConfiguration(fileURLToPath(new URL('../tsconfig.blocks.json', import.meta.url)), { noEmit: true, disableTypeScriptVersionCheck: true });
const wrong = performCompilation({ rootNames: readdirSync(folder).map((file) => folder + file), options, host: createCompilerHost({ options }) }).diagnostics.filter((one) => one.category === 1);
if (wrong.length) console.error(formatDiagnostics(wrong));
process.exitCode = wrong.length ? 1 : 0;
