// Proves the Get started page. For each framework it makes a fresh app outside this repo, installs the one
// packed package (tools/one-package.mjs) into it, uses the page's own snippet as the app's entry, type-checks
// it, builds it, and opens the build in Chrome to count the three bars. The page and this check read the same
// files under apps/site/examples/start, so a snippet a reader copies is a snippet that was run. The snippets the
// guides show (apps/site/examples/guides) are type-checked in the app without a framework, against that same
// installed package. The component the basic UI guide shows (apps/site/examples/basic-ui) is built in the same app and
// used once: the dialog opens, refuses an empty form, and adds a task.
//   node apps/site/tools/prove-start.mjs [--keep] [--only react]
// It is not part of pnpm test: it packs every package and installs five apps, which takes minutes. Run it
// when the page or the entry snippets change.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, suiteLock } from '../../../tools/browser-gate.mjs';
import { serve } from '../../../tools/check-external-urls.mjs';
import { APPS, appManifest, CHECK } from '../../../tools/check-one.mjs';
import { packOne } from '../../../tools/one-package.mjs';

const repo = new URL('../../../', import.meta.url).pathname;
const examples = new URL('../examples/start/', import.meta.url).pathname;
const guides = new URL('../examples/guides/', import.meta.url).pathname;
const basicUi = new URL('../examples/basic-ui/', import.meta.url).pathname;
/** The component each framework's tab of the basic UI guide shows, and an entry that mounts it. */
const BASIC_UI = {
  react: { file: 'App.tsx', entry: "import { createRoot } from 'react-dom/client';\nimport { App } from './App';\ncreateRoot(document.getElementById('app') as HTMLElement).render(<App />);\n" },
  vue: { file: 'App.vue', entry: "import { createApp } from 'vue';\nimport App from './App.vue';\ncreateApp(App).mount('#app');\n" },
  svelte: { file: 'App.svelte', entry: "import { mount } from 'svelte';\nimport App from './App.svelte';\nmount(App, { target: document.getElementById('app') as HTMLElement });\n" },
  angular: { file: 'app.ts', entry: "import { bootstrapApplication } from '@angular/platform-browser';\nimport { App } from './app.js';\nvoid bootstrapApplication(App);\n" },
};
const execFileAsync = promisify(execFile);

/**
 * The apps the page covers. The four framework ones take their dependency list and their toolchain from
 * tools/check-one.mjs, so the page is proven against the same app shape the release gate uses; the plain one
 * is the same app without a framework. `entry` is the file the page shows, and `mount` is what index.html
 * gives it to draw in.
 */
const PAGES = [
  { name: 'vanilla', deps: ['vite'], entry: 'main.ts', from: 'vue', mount: '<div id="app"></div>' },
  ...APPS.map((app) => ({
    ...app,
    // The basic UI example is a `.vue` file, which the gate's app has none of.
    deps: app.name === 'vue' ? [...app.deps, '@vitejs/plugin-vue'] : app.deps,
    entry: app.name === 'react' ? 'main.tsx' : 'main.ts',
    from: app.name,
    mount: app.name === 'angular' ? '<app-root></app-root>' : '<div id="app"></div>',
  })),
];

async function run(cmd, args, cwd) {
  try {
    return (await execFileAsync(cmd, args, { cwd, encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024 })).stdout;
  } catch (e) {
    throw new Error(`${cmd} ${args.join(' ')} failed in ${cwd}\n${e.stdout ?? ''}${e.stderr ?? ''}`);
  }
}

/** Builds one app from the page's snippet, then again from the basic UI component, and returns where the builds landed. */
async function build(app, tarball, dir) {
  const out = join(dir, app.name);
  // The config files of the release gate's app of the same framework: the Vite plugin, the tsconfig, and for
  // Angular the linker. They are the empty app the page assumes, and the page does not show them.
  cpSync(join(repo, 'tools/fixtures/one-consumer', app.from), out, { recursive: true });
  rmSync(join(out, 'server.mjs'), { force: true });
  for (const name of ['main.ts', 'main.tsx']) rmSync(join(out, name), { force: true });
  cpSync(join(examples, app.name, app.entry), join(out, app.entry));
  const script = app.name === 'angular' ? '/aot/main.js' : `/${app.entry}`;
  writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${app.name}</title></head><body>${app.mount}<script type="module" src="${script}"></script></body></html>\n`);
  const tsconfig = JSON.parse(readFileSync(join(out, 'tsconfig.json'), 'utf8'));
  tsconfig.include = [app.entry];
  // The snippets the guides show, type-checked against the same installed package as the entry file, in the app
  // that needs no framework. They are not built: the app's entry is the only module the bundle starts from.
  if (app.name === 'vanilla') {
    cpSync(guides, join(out, 'guides'), { recursive: true });
    // `./globals.css?raw` is a Vite import, and a Vite app has these types.
    writeFileSync(join(out, 'guides/vite-env.d.ts'), '/// <reference types="vite/client" />\n');
    tsconfig.include.push('guides');
  }
  writeFileSync(join(out, 'tsconfig.json'), `${JSON.stringify(tsconfig, null, 2)}\n`);
  writeFileSync(join(out, 'package.json'), `${JSON.stringify(appManifest(app, tarball), null, 2)}\n`);
  // Also ends pnpm's search for a workspace, so the app installs as an app outside this repo would.
  writeFileSync(join(out, 'pnpm-workspace.yaml'), JSON.stringify({ allowBuilds: { esbuild: false } }));
  await run('pnpm', ['install', '--prefer-offline'], out);
  if (app.name === 'vue') writeFileSync(join(out, 'vite.config.js'), "import vue from '@vitejs/plugin-vue';\nexport default { plugins: [vue()] };\n");
  const compile = async (dist) => {
    await run('pnpm', ['exec', ...(CHECK[app.name] ?? CHECK.react), 'tsconfig.json'], out);
    await run('pnpm', ['exec', 'vite', 'build', '--outDir', dist], out);
    return join(out, dist);
  };
  const start = await compile('dist');
  const kit = BASIC_UI[app.name];
  if (!kit) return { start };
  cpSync(join(basicUi, app.name, kit.file), join(out, kit.file));
  writeFileSync(join(out, app.entry), kit.entry);
  return { start, kit: await compile('dist-basic-ui') };
}

/** Opens one build and reports what the Gantt drew. */
async function draw(browser, dist) {
  const server = await serve(dist);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    const bars = page.locator('.fs-gantt-bars .fs-gantt-bar[data-kind=task]');
    await bars.first().waitFor({ timeout: 20_000 }).catch(() => {});
    // Visible rows only: the grid keeps an empty footer row, and rows it has scrolled past, in the markup.
    // On screen: an element with no height keeps its bars in the markup, and the reader sees a blank page.
    return { bars: await bars.evaluateAll((all) => all.filter((bar) => { const { x, y, width } = bar.getBoundingClientRect(); return document.elementFromPoint(x + width / 2, y + 4)?.closest('.fs-gantt-bar') === bar; }).length), rows: await page.locator('.fs-gantt [role=row]:visible').count(), errors };
  } finally {
    await page.close();
    server.close();
  }
}

/** Uses the basic UI component once, the way the guide says it works. Returns what went wrong. */
async function use(browser, dist) {
  const server = await serve(dist);
  const page = await browser.newPage({ locale: 'en-US' });
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await page.getByRole('button', { name: 'New task' }).click();
    const dialog = page.getByRole('dialog', { name: 'New task' });
    await dialog.getByRole('button', { name: 'Add' }).click();
    await dialog.getByText('This field is required').first().waitFor();
    await dialog.getByLabel('Name', { exact: true }).fill('Draw the plan');
    await dialog.getByRole('spinbutton').first().click();
    await page.keyboard.type('03022026');
    await dialog.getByRole('button', { name: 'Add' }).click();
    await page.getByText('Draw the plan, due 2026-03-02').waitFor();
    await dialog.waitFor({ state: 'hidden' });
  } catch (e) {
    errors.push(e.message.split('\n').slice(0, 3).join(' '));
  } finally {
    await page.close();
    server.close();
  }
  return errors;
}

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const apps = PAGES.filter((a) => !only || a.name === only);
const dir = mkdtempSync(join(tmpdir(), 'fs-start-'));
let failed = 0;
try {
  const { file: tarball } = packOne(join(dir, 'pkgs'));
  // Every build ends before the folder is removed, or the removal fails and hides why a build did.
  const builds = await Promise.allSettled(apps.map((app) => build(app, tarball, dir).then((dist) => ({ app, dist }))));
  const broken = builds.find((one) => one.status === 'rejected');
  if (broken) throw broken.reason;
  const built = builds.map((one) => one.value);
  // The lock only covers the browser pass, so the installs above do not keep another run's browser waiting.
  await suiteLock();
  const browser = await launch();
  try {
    for (const { app, dist } of built) {
      const { bars, rows, errors } = await draw(browser, dist.start);
      // Three tasks, so three bars. The grid draws a header row beside the three task rows.
      const ok = bars === 3 && rows === 4 && errors.length === 0;
      if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${app.name}: ${bars} bars, ${rows} rows${errors.length ? `, ${errors.join('; ')}` : ''}`);
      if (!dist.kit) continue;
      const wrong = await use(browser, dist.kit);
      if (wrong.length) failed++;
      console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${app.name}: basic UI${wrong.length ? `, ${wrong.join('; ')}` : ''}`);
    }
  } finally {
    await browser.close();
  }
} finally {
  if (!process.argv.includes('--keep')) rmSync(dir, { recursive: true, force: true });
  else console.log(`kept ${dir}`);
}
process.exitCode = failed ? 1 : 0;
