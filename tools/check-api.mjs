// Public API report gate. For each package in packages/*, emits the declarations of its "." entry
// (tsc declaration-only emit into a temp dir), prints the entry's exports as normalized d.ts text
// (comments removed, sorted by exported name), and compares it with the committed
// api/<package>.api.md snapshot. A difference fails with a unified diff; --update rewrites the
// snapshots. Re-exports from another workspace package are listed as the export statement, since
// that package's own report holds their declarations.
//   node tools/check-api.mjs [--update]
// The same check runs as a test in tools/check-api.test.mjs, so `pnpm check` covers it.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolvePreset } from '@flowact/theme';
import { defaultPreset } from '@flowact/theme/presets';

const root = new URL('..', import.meta.url).pathname;
const ts = createRequire(join(root, 'package.json'))('typescript');

function fail(diagnostics) {
	const text = ts.formatDiagnostics(diagnostics, { getCanonicalFileName: (f) => f, getCurrentDirectory: () => root, getNewLine: () => '\n' });
	throw new Error(`declaration emit failed:\n${text}`);
}

/** Emits the declarations of `pkgDir`'s entry; returns the emitted entry .d.ts path and the temp dir. */
function emit(pkgDir) {
	const config = ts.getParsedCommandLineOfConfigFile(join(pkgDir, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => fail([d]) });
	const main = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).exports['.'];
	const entry = join(pkgDir, main.types ?? main);
	const out = mkdtempSync(join(tmpdir(), 'fs-api-'));
	const base = dirname(pkgDir);
	const options = { ...config.options, noEmit: false, declaration: true, emitDeclarationOnly: true, declarationMap: false, sourceMap: false, outDir: out, rootDir: base };
	const program = ts.createProgram([...new Set([entry, ...config.fileNames])], options);
	const result = program.emit(undefined, undefined, undefined, true);
	const errors = [...ts.getPreEmitDiagnostics(program), ...result.diagnostics].filter((d) => d.category === ts.DiagnosticCategory.Error);
	if (errors.length || result.emitSkipped) fail(errors);
	return { dts: join(out, relative(base, entry)).replace(/\.tsx?$/, '.d.ts'), out };
}

const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });

/** The statement to print for one declaration: a variable's whole statement, anything else as is. */
const statementOf = (decl) => (ts.isVariableDeclaration(decl) ? decl.parent.parent : decl);

/** Normalized API text of a package's "." entry. */
export function apiReport(pkgDir) {
	const { dts, out } = emit(pkgDir);
	try {
		const program = ts.createProgram([dts], { noEmit: true, skipLibCheck: true, types: [], allowImportingTsExtensions: true, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX });
		const checker = program.getTypeChecker();
		const sf = program.getSourceFile(dts);
		const entries = new Map(); // exported name -> printed text
		const foreign = new Map(); // module -> names re-exported from another package
		const print = (name, symbol) => {
			const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
			const texts = [...new Set((target.declarations ?? []).map((d) => printer.printNode(ts.EmitHint.Unspecified, statementOf(d), d.getSourceFile())))];
			const local = target.getName();
			entries.set(name, (local !== name && local !== 'default' ? `// exported as ${name}\n` : '') + texts.join('\n'));
		};
		for (const statement of sf.statements) {
			if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && !statement.moduleSpecifier.text.startsWith('.')) {
				const names = foreign.get(statement.moduleSpecifier.text) ?? [];
				if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
					for (const s of statement.exportClause.elements) names.push(`${statement.isTypeOnly || s.isTypeOnly ? 'type ' : ''}${s.propertyName ? `${s.propertyName.text} as ` : ''}${s.name.text}`);
				} else names.push('*');
				foreign.set(statement.moduleSpecifier.text, names);
			}
		}
		const foreignNames = new Set([...foreign.values()].flat().map((n) => n.split(' ').at(-1)));
		for (const symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(sf))) {
			if (!foreignNames.has(symbol.getName())) print(symbol.getName(), symbol);
		}
		const body = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, text]) => text);
		const reexports = [...foreign].sort(([a], [b]) => (a < b ? -1 : 1)).map(([mod, names]) => `export { ${names.sort().join(', ')} } from '${mod}';`);
		return [...reexports, ...body].join('\n\n');
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
}

export const snapshotPath = (pkgDir) => join(root, 'api', `${basename(pkgDir)}.api.md`);

export function renderSnapshot(pkgDir, report) {
	const name = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).name;
	return `# ${name} API\n\nPublic surface of the package's \`.\` export, generated from its declarations with comments removed and exports sorted by name. Do not edit by hand: run \`node tools/check-api.mjs --update\` and review the diff with the change that caused it.\n\n\`\`\`ts\n${report}\n\`\`\`\n`;
}

/** The CSS custom properties a theme sets, one a line: an app overrides them by name, so losing one breaks it. */
const themeTokens = () => `${Object.keys(resolvePreset(defaultPreset)).sort().join('\n')}\n`;

/** Compares every package with its snapshot; returns the packages that differ with a diff each. */
export function checkApi({ update = false, packages = join(root, 'packages') } = {}) {
	const problems = [];
	const snapshots = readdirSync(packages)
		.sort()
		.filter((name) => existsSync(join(packages, name, 'package.json')))
		.map((name) => [name, snapshotPath(join(packages, name)), () => renderSnapshot(join(packages, name), apiReport(join(packages, name)))]);
	if (packages === join(root, 'packages')) snapshots.push(['theme tokens', join(root, 'api/theme-tokens.txt'), themeTokens]);
	for (const [name, file, render] of snapshots) {
		const want = render();
		const have = existsSync(file) ? readFileSync(file, 'utf8') : null;
		if (have === want) continue;
		if (update) {
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, want);
			continue;
		}
		const tmp = mkdtempSync(join(tmpdir(), 'fs-api-diff-'));
		const fresh = join(tmp, basename(file));
		writeFileSync(fresh, want);
		const diff = have === null ? `missing ${relative(root, file)}` : spawnSync('diff', ['-u', '--label', relative(root, file), '--label', 'emitted', file, fresh], { encoding: 'utf8', timeout: 60_000, killSignal: 'SIGKILL' }).stdout;
		rmSync(tmp, { recursive: true, force: true });
		problems.push({ package: name, diff });
	}
	return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const update = process.argv.includes('--update');
	const problems = checkApi({ update });
	for (const p of problems) console.error(`API of ${p.package} differs from its snapshot:\n${p.diff}`);
	if (problems.length) console.error('Run `node tools/check-api.mjs --update` if the change is intended, and commit api/.');
	else console.log(update ? 'api/ snapshots written' : 'api/ snapshots match');
	process.exit(problems.length ? 1 : 0);
}
