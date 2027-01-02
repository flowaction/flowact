// Checks the types of the Angular blocks, templates included: node test/ng-check.mjs. tools/skills.test.mjs gives it
// another folder and tsconfig. The compiler asks for a later
// TypeScript than the rest of this repository uses, and works with this one.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCompilerHost, formatDiagnostics, performCompilation, readConfiguration } from '@angular/compiler-cli';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const [folder = here('../src/blocks/angular/'), config = here('../tsconfig.blocks.json')] = process.argv.slice(2);
const { options } = readConfiguration(config, { noEmit: true, disableTypeScriptVersionCheck: true });
const wrong = performCompilation({ rootNames: readdirSync(folder).map((file) => join(folder, file)), options, host: createCompilerHost({ options }) }).diagnostics.filter((one) => one.category === 1);
if (wrong.length) console.error(formatDiagnostics(wrong));
process.exitCode = wrong.length ? 1 : 0;
