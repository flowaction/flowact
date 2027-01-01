// Builds the reference pages from the package READMEs (packages/*/README.md).
// The READMEs are the only source: the pages land in src/content/docs/reference/, which git ignores, so no copy
// of a README is ever committed.
//
// A README under BUDGET words becomes one page. A longer one is split at its headings: one page per `##` section,
// and a `##` section still over the budget is split again at its `###` sections. Each split level keeps an index
// page with the text before the first child and a list of the children.
//
// The basic UI READMEs list their components by category, below a marker their generator writes.
// That list belongs to the index page, and groups the sidebar.
//
// The READMEs are written for GitHub, so their links point at github.com and raw.githubusercontent.com. Links to
// another package README become site links, and the pictures are copied next to the pages, so that a reader never
// leaves the site and the page makes no request to another host. A link to a heading of the same README follows it to
// the page the split put it on. Links to files and galleries that the site does
// not hold stay as they are: the reader clicks them to reach the repository.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const repo = new URL('../../../', import.meta.url).pathname;
const packages = join(repo, 'packages');

/** Words after which a README is split at its headings. Set so that a page stays readable in one sitting. */
const BUDGET = 3500;

// The sidebar: what a reader looks for first, under the name they know it by. A package name is for the import line.
// Every package README must sit in one of these groups, so a new package cannot be added to the suite and quietly
// stay out of the reference.
const GROUPS = [
  ['Views', { gantt: 'Gantt', scheduler: 'Scheduler', kanban: 'Kanban', 'timeline-view': 'Timeline', grid: 'Grid', chart: 'Charts', graph: 'Diagrams', 'time-editor': 'Time editors' }],
  ['Theme and shared rules', { theme: 'Presets and tokens', ui: 'What every component follows', locales: 'Language packs', 'ui-css': 'Control styles' }],
  ['Data and calculation', { data: 'Store and server data', scheduling: 'Scheduling engine', time: 'Dates and times', recurrence: 'Recurrence', timeline: 'Time axis', dom: 'Virtual list', virtual: 'Virtual window', 'first-view': 'First view from the server' }],
  ['Import and export', { export: 'CSV, XLSX, PDF, and PNG', icalendar: 'iCalendar', mspdi: 'Project XML (MSPDI)' }],
];
/** Each framework is a group of its own: its components, and the views as components of it. */
const FRAMEWORKS = ['react', 'vue', 'svelte', 'angular'];
const LABELS = Object.assign({}, ...GROUPS.map(([, names]) => names), ...FRAMEWORKS.map((name) => ({ [name]: `Views in ${title(name)}`, [`ui-${name}`]: title(name) })));

// A picture becomes a tag of its own, so it can be loaded late: a reference page carries up to six screenshots.
const PICTURE = /!\[([^\]]*)\]\(https:\/\/raw\.githubusercontent\.com\/flowaction\/flowact\/main\/([^)\s]+)\)/g;
const CATALOGUE = /<!-- ui-docs:start[^>]*-->\n([\s\S]*?)(?=\n## )/;
/** `- Actions: [Button](#button), ...` in a catalogue: a category and its components. */
const CATEGORY = /^- ([^:[]+): (\[.*)$/gm;
/** Components that open a list or a dialog over the page. Their running example keeps room for it. */
export const OPENS = new Set(['AlertDialog', 'ColorPicker', 'Combobox', 'CommandDialog', 'ContextMenu', 'DatePicker', 'DateTimePicker', 'Dialog', 'Drawer', 'DropdownMenu', 'Menubar', 'MonthPicker', 'NavigationMenu', 'Popover', 'Select', 'Sheet', 'SplitButton', 'TimePicker']);
const ANCHOR = /\]\(#([^)\s]+)\)/g;
const README_LINK = /\[([^\]]+)\]\(https:\/\/github\.com\/flowaction\/flowact\/blob\/main\/packages\/([a-z-]+)\/README\.md\)/g;

export function slug(text) {
  return text.toLowerCase().replace(/[`'"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** The README's headings and the lines under each, in order. The first entry holds the text before the first heading. */
export function sections(markdown) {
  const items = [{ level: 0, title: null, body: [] }];
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) fenced = !fenced;
    const heading = fenced ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (heading) items.push({ level: heading[1].length, title: heading[2], body: [] });
    else items.at(-1).body.push(line);
  }
  return items;
}

/** The `sections` list as a tree under the README's `#` heading. */
export function nest(items) {
  const first = items.findIndex((i) => i.level === 1);
  if (first === -1) throw new Error('no `#` heading');
  const root = { ...items[first], children: [] };
  const stack = [root];
  for (const item of items.slice(first + 1)) {
    const node = { ...item, children: [] };
    while (stack.length > 1 && stack.at(-1).level >= node.level) stack.pop();
    stack.at(-1).children.push(node);
    stack.push(node);
  }
  return root;
}

export function words(node) {
  const own = node.body.join(' ').split(/\s+/).filter(Boolean).length;
  return node.children.reduce((n, c) => n + words(c), own);
}

/** The README with its component list moved up to the opening text, and the list's categories. */
export function catalogue(markdown) {
  const list = CATALOGUE.exec(markdown)?.[1].trim();
  if (!list) return { markdown, categories: [] };
  const categories = [...list.matchAll(CATEGORY)].map(([, label, links]) => ({ label, anchors: [...links.matchAll(ANCHOR)].map(([, id]) => id) }));
  return { markdown: markdown.replace(CATALOGUE, '').replace('\n## ', () => `\n${list}\n\n## `), categories };
}

/** The node's text, with its own heading left out and its children shifted so the page starts at `##`. */
function body(node, shift) {
  const out = [...node.body];
  for (const child of node.children) {
    out.push(`${'#'.repeat(Math.max(2, child.level - shift))} ${child.title}`, ...body(child, shift));
  }
  return out;
}

const trim = (lines) => lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

/**
 * The pages one README becomes: `{ path, title, label, lines, children }`, `path` without an extension and
 * relative to the reference folder.
 */
export function plan(name, root) {
  const title = root.title;
  const whole = { path: name, title, label: name, lines: body(root, root.level) };
  if (words(root) <= BUDGET || !root.children.length) return [whole];

  const pages = [];
  const taken = new Set();
  const once = (base) => {
    let id = base || 'section';
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
  };
  const index = { path: `${name}/index`, title, label: 'Overview', lines: body({ ...root, children: [] }, root.level), children: [] };
  pages.push(index);
  for (const h2 of root.children) {
    const id = once(slug(h2.title));
    if (words(h2) <= BUDGET || !h2.children.length) {
      const page = { path: `${name}/${id}`, title: h2.title, label: h2.title, lines: body(h2, h2.level) };
      pages.push(page);
      index.children.push(page);
      continue;
    }
    const group = { path: `${name}/${id}/index`, title: h2.title, label: h2.title, lines: body({ ...h2, children: [] }, h2.level), children: [] };
    pages.push(group);
    index.children.push(group);
    const inner = new Set();
    for (const h3 of h2.children) {
      let child = slug(h3.title) || 'section';
      for (let n = 2; inner.has(child); n++) child = `${slug(h3.title)}-${n}`;
      inner.add(child);
      const page = { path: `${name}/${id}/${child}`, title: h3.title, label: h3.title, lines: body(h3, h3.level) };
      pages.push(page);
      group.children.push(page);
    }
  }
  return pages;
}

/** The page's URL on the site. Starlight puts the base in front of a sidebar link itself, so this one has none. */
const href = (path) => `/reference/${path.replace(/\/index$/, '')}/`;

/** Frontmatter needs the title quoted, and a title of its own cannot carry a quote. */
const quote = (text) => `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

function title(word) {
  return `${word[0].toUpperCase()}${word.slice(1)}`;
}

/** `ui-react` is React. */
const framework = (name) => title(name.slice(3));

/**
 * What a search result says about a page, as plain text: as many whole sentences of its first paragraph as fit. A page
 * without one gives its first list item, and a page of tables or parts the names in them.
 */
function lead(lines, parts = [], most = 155) {
  const blocks = lines.join('\n').replace(/^```[\s\S]*?^```/gm, '').split(/\n\s*\n/).map((one) => one.trim());
  const rows = blocks.find((one) => one.startsWith('|'))?.split('\n').slice(2).filter((row) => row.startsWith('|')).map((row) => row.split(/(?<!\\)\|/)[1].trim()) ?? [];
  const names = [...blocks.flatMap((one) => /^#+ (.*)/.exec(one)?.[1] ?? []), ...parts, ...rows];
  const prose = blocks.find((one) => /^[^|#<!-]/.test(one) && !one.startsWith('Install [') && !one.startsWith('[Source]'))
    ?? blocks.find((one) => one.startsWith('- '))?.split(/\n *- /)[0].slice(2)
    ?? (names.length ? `${names.join(', ')}.` : 'An example in code.');
  const text = prose.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/ ?\(?https?:[^\s)]+\)?|<[A-Z]\w*>|`|\*\*/g, '').replace(/\s+/g, ' ');
  let out = '';
  for (const sentence of text.split(/(?<=[.!?:]) (?=[A-Z`])/)) {
    if (out && out.length + sentence.length >= most) break;
    out += `${out && ' '}${sentence}`;
  }
  return out.length <= most ? out : `${out.slice(0, most - 3).replace(/[\s.,;:(]*\s\S*$/, '')}...`;
}

/** The running example of a component, above the code it runs. tools/parts.mjs builds the page in the frame. */
function running(name, title, lines, at) {
  const code = lines.findIndex((line) => line.startsWith('```'));
  if (code < 0) return lines;
  const page = at(`/parts/${name.slice(3)}.html?name=${title}`);
  return lines.toSpliced(code, 0, `<iframe class="site-part"${OPENS.has(title) ? ' data-opens' : ''} src="${page}&theme=default&mode=system" data-fs-example="${page}" title="${title}, running in ${framework(name)}" loading="lazy"></iframe>`, '');
}

/** A link to another page of the site. */
const link = (target, text) => `[${text}](${target})`;

/**
 * Writes the reference pages into `out` and the pictures they use into `images`.
 * Returns the sidebar the site config reads.
 */
export function generate({ out, images, base = '/', repository }) {
  const at = (path) => `${base.replace(/\/$/, '')}${path}`;
  const names = readdirSync(packages).filter((n) => !n.startsWith('.')).sort();
  const ungrouped = names.filter((n) => !LABELS[n]);
  if (ungrouped.length) throw new Error(`packages in no reference group: ${ungrouped.join(', ')}. Name them in GROUPS in apps/site/tools/reference.mjs`);

  rmSync(out, { recursive: true, force: true });
  const pictures = new Set();
  const byName = new Map();
  /** Every page as it goes to disk, written once all are known, since a component names its page in the other frameworks. */
  const written = [];
  for (const name of names) {
    const { markdown: readme, categories } = catalogue(readFileSync(join(packages, name, 'README.md'), 'utf8'));
    const markdown = readme
      .replace(PICTURE, (_, alt, path) => {
        pictures.add(path);
        return `<img src="${at(`/img/${path}`)}" alt="${alt.replaceAll('"', '&quot;')}" loading="lazy" decoding="async">`;
      })
      .replace(README_LINK, (whole, text, target) => (names.includes(target) ? link(at(href(target)), text) : whole));
    const pages = plan(name, nest(sections(markdown)));
    byName.set(name, pages);
    // The page each heading of the README ended up on.
    const place = new Map();
    for (const page of pages) {
      for (const title of [page.title, ...sections(page.lines.join('\n')).slice(1).map((s) => s.title)]) if (!place.has(slug(title))) place.set(slug(title), page);
    }
    const listed = new Set(categories.flatMap((c) => c.anchors));
    if (listed.size && pages.length > 1) pages[0].categories = categories.map(({ label, anchors }) => ({ label, pages: anchors.map((id) => place.get(id)) }));
    for (const page of pages) {
      page.lines = page.lines.join('\n').replace(ANCHOR, (whole, id) => {
        const target = place.get(slug(id));
        if (!target) throw new Error(`${name}: a link to #${id}, which is no heading of its README`);
        if (target === page) return whole;
        return `](${at(href(target.path))}${slug(target.title) === slug(id) ? '' : `#${id}`})`;
      }).split('\n');
      const rest = (page.children ?? []).filter((c) => !(page === pages[0] && listed.has(slug(c.title))));
      const contents = rest.length ? ['', ...rest.map((c) => `- ${link(at(href(c.path)), c.title)}`)] : [];
      const file = join(out, `${page.path}.md`);
      mkdirSync(dirname(file), { recursive: true });
      // Where the package itself is. A reader who wants the code should not have to
      // guess the folder from the name.
      const source = repository ? ['', link(`${repository}/tree/main/packages/${name}`, 'Source')] : [];
      const component = listed.has(slug(page.title));
      const about = component ? `${page.title} for ${framework(name)}. ` : page === pages[0] ? (FRAMEWORKS.includes(name) ? `${LABELS[name]}. ` : '') : `${LABELS[name]}: ${page.title.replaceAll('`', '')}. `;
      written.push({ name, page, file, component, description: `${about}${lead(page.lines, page.children?.map((c) => c.title))}`.trim(), lines: [...page.lines, ...contents, ...source] });
    }
  }
  // Four packages have a page called Button. Search holds the React one, or the first that has the component, and
  // every one of them leads to the others.
  for (const { name, page, file, component, description, lines } of written) {
    const same = component ? written.filter((other) => other.component && other.page.title === page.title) : [];
    const others = same.filter((other) => other.name !== name).map((other) => link(at(href(other.page.path)), framework(other.name)));
    const front = [`title: ${quote(component ? `${page.title} (${framework(name)})` : page.title)}`, `description: ${quote(description)}`, ...(component && same.find((one) => one.name === 'ui-react' || !same.some((two) => two.name === 'ui-react')).name !== name ? ['pagefind: false'] : [])];
    const also = others.length ? [`The same component for ${others.join(', ')}.`, ''] : [];
    writeFileSync(file, `---\n${front.join('\n')}\n---\n\n${trim([...also, ...(component ? running(name, page.title, lines, at) : lines)])}\n`);
  }

  rmSync(images, { recursive: true, force: true });
  for (const path of pictures) {
    const target = join(images, path);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(repo, path), target);
  }

  const item = (page) => (page.children?.length ? { label: page.label, collapsed: true, items: [{ label: 'Overview', link: href(page.path) }, ...page.children.map(item)] } : { label: page.label, link: href(page.path) });
  const entry = (name) => {
    const [first, ...rest] = byName.get(name);
    const label = LABELS[name];
    if (!rest.length) return { label, link: href(first.path) };
    // A hundred components in one list is no way to find one, so they sit under the categories of their README. The
    // categories stay open: one press on a framework shows every component it has.
    const inGroup = new Set(first.categories?.flatMap((c) => c.pages));
    const groups = (first.categories ?? []).map((c) => ({ label: c.label, items: c.pages.map(item) }));
    return { label, collapsed: true, items: [{ label: 'Overview', link: href(first.path) }, ...first.children.filter((c) => !inGroup.has(c)).map(item), ...groups] };
  };
  const kit = (name) => {
    const { items: [overview, ...items], ...group } = entry(`ui-${name}`);
    return { ...group, items: [overview, entry(name), ...items] };
  };
  const sidebar = [
    { label: 'Components', items: FRAMEWORKS.map(kit) },
    ...GROUPS.map(([label, names]) => ({ label, collapsed: true, items: Object.keys(names).map(entry) })),
  ];
  return { sidebar, pages: [...byName.values()].flat().length, pictures: pictures.size };
}
