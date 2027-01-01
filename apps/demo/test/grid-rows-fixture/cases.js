// Records and options by `?case=`. Every record has an id, so a row is found by the text of its first data column.
import { connect, createStore, deriveTopPivot } from '@flowact/data';
import { readFont, toXlsx, unzip } from '@flowact/export';
import { calculatedColumns, createPivotPanel, formatRulesDialog, gridBands, gridCalculated, gridFormatRules, gridNotes, gridPivot, gridPivotFolds, gridPivotTop, gridPivotWith, gridScene, gridSheet, loadAllRows, pivotTopSettings, sheetFormatRules, sheetFormulas } from '@flowact/grid';

const make = (records) => createStore({ getId: (r) => r.id, records });
const id = { id: 'id', header: 'Id', value: (r) => r.id, width: 120 };
const text = (key, header, width = 140) => ({ id: key, header, value: (r) => r[key] ?? null, set: (r, v) => ({ ...r, [key]: v }), width });

export const cases = {
  /** Six rows and a tree of three, none with an order key yet. `?flat` leaves out the parent field. */
  order(params) {
    const store = make([
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: `Row ${id}`, parent: null })),
      { id: 'c1', name: 'Child 1', parent: 'c' },
      { id: 'c2', name: 'Child 2', parent: 'c' },
    ]);
    return {
      store,
      options: {
        source: store,
        columns: [id, { ...text('name', 'Name'), groupable: true }],
        query: { parent: (r) => r.parent },
        label: 'Rows',
        rowSelection: true,
        rowOrder: { field: 'rank', ...(!params.has('flat') && { parent: 'parent' }), canDrop: ({ to }) => to.parent !== 'f' },
      },
    };
  },
  /** `?rows` records (200) with a number each, whose sum is the summary row. */
  pins(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 200) }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, n: i })));
    return {
      store,
      gridScene,
      readFont,
      options: { source: store, columns: [id, text('name', 'Name'), { ...text('n', 'N'), type: 'number', aggregate: 'sum' }, { ...text('n', 'Odd'), id: 'odd', type: 'number', aggregate: (rows) => rows.filter((r) => r.n % 2).length }], label: 'Rows', cellSelection: true },
    };
  },
  /** Two regions of 300 records that a server groups and pages. `?totals` is `groupTotals`. */
  server(params) {
    const store = make([]);
    const connection = connect(
      store,
      {
        async loadRows({ parent, start, count }) {
          if (!parent.length) return { records: [], end: true, groups: ['East', 'West'].map((value) => ({ value, count: 300, aggregates: { n: 44850 } })) };
          return { end: start + count >= 300, records: Array.from({ length: Math.max(0, Math.min(300 - start, count)) }, (_, i) => ({ id: `${parent[0]}${start + i}`, region: parent[0] })) };
        },
        save: async () => ({}),
      },
      { getId: (r) => r.id },
    );
    const support = { sort: [], maxSort: 0, filter: {}, group: { keys: { region: ['value'] }, depth: 1 } };
    return { store, options: { source: store, connection, support, stickyGroups: true, ...(params.has('totals') && { groupTotals: params.get('totals') }), label: 'Rows', columns: [id, { ...text('region', 'Region'), groupable: true }, ...(params.has('totals') ? [{ ...text('n', 'N'), type: 'number', aggregate: 'sum' }] : [])], columnState: { columns: [], sort: [], filters: {}, group: [{ col: 'region' }] } } };
  },
  /**
   * `?rows` records (500) in a grid as tall as they are, 300 px down the page and 400 px over its end. `?box` puts all
   * that in an element of 400 px that scrolls, `?bar` leaves 40 px for a bar at the top, and `?high` is the row height.
   */
  tall(params) {
    const root = document.getElementById('root');
    // A wrapper puts its own element in this one, and only that one is the grid's to size.
    if ((params.get('wrapper') ?? 'vanilla') !== 'vanilla') root.style.setProperty('height', 'auto', 'important');
    const space = (px) => Object.assign(document.createElement('div'), { textContent: 'Text', style: `height:${px}px` });
    root.before(space(300));
    root.after(space(400));
    if (params.has('bar')) root.style.setProperty('--fs-grid-page-top', '40px');
    if (params.has('box')) {
      const box = Object.assign(document.createElement('div'), { id: 'box', style: 'height:400px;overflow:auto' });
      root.parentNode.prepend(box);
      box.append(...[...document.body.children].filter((e) => e !== box && e.tagName === 'DIV'));
    }
    const store = make(Array.from({ length: Number(params.get('rows') ?? 500) }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, n: i })));
    return { store, options: { source: store, columns: [id, text('name', 'Name'), { ...text('n', 'N'), type: 'number', aggregate: 'sum' }], label: 'Rows', autoHeight: true, ...(params.has('high') && { rowHeight: Number(params.get('high')) }) } };
  },
  /**
   * 40 tasks in a grid `?width` px wide (360), whose columns but the first leave it by priority. `?own` adds a detail of
   * the page's own, and the grid searches what `?search` holds.
   */
  narrow(params) {
    document.getElementById('root').style.width = `${params.get('width') ?? 360}px`;
    const store = make(Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, name: `Task ${i}`, owner: ['Ann', 'Bob'][i % 2], cost: i * 10, done: i % 3 === 0 })));
    return {
      store,
      gridScene,
      readFont,
      detail: params.has('own'),
      options: {
        source: store,
        columns: [
          { ...id, width: 100 },
          { ...text('name', 'Name'), width: 160 },
          { ...text('owner', 'Owner'), priority: 1 },
          { ...text('cost', 'Cost'), type: 'number', format: (v) => `$${v}`, validate: (v) => (v > 1000 ? 'Too much' : null), priority: 2 },
          { id: 'done', header: 'Done', value: (r) => r.done, render: (el, v) => void (el.textContent = v ? 'Yes' : 'No'), priority: 3 },
        ],
        label: 'Tasks',
        ...(params.has('search') && { search: { text: params.get('search'), filter: false } }),
      },
    };
  },
  /** 95 records, 20 a page, in four regions. `window.pages` holds what `onPageChange` said. */
  pages() {
    const store = make(Array.from({ length: 95 }, (_, i) => ({ id: `r${i}`, region: ['East', 'North', 'South', 'West'][i % 4], n: i })));
    const pages = [];
    return {
      store,
      pages,
      options: {
        source: store,
        columns: [id, { ...text('region', 'Region'), groupable: true }, { ...text('n', 'N'), type: 'number', aggregate: 'sum' }],
        label: 'Rows',
        checkboxSelection: true,
        page: { page: 1, size: 20 },
        onPageChange: (p) => pages.push([p.page, p.pages, p.total]),
        rowOrder: { field: 'rank' },
      },
    };
  },
  /** A server with 300 records that never says how many it has; `window.asked` lists the first row of each request. */
  blocks() {
    const store = make([]);
    const asked = [];
    const connection = connect(
      store,
      {
        async loadRows({ start, count }) {
          asked.push(start);
          return { end: start + count >= 300, records: Array.from({ length: Math.max(0, Math.min(300 - start, count)) }, (_, i) => ({ id: `r${start + i}`, region: 'East' })) };
        },
        save: async () => ({}),
      },
      { getId: (r) => r.id },
    );
    return { store, asked, options: { source: store, connection, support: { sort: [], maxSort: 0, filter: {} }, label: 'Rows', columns: [id, text('region', 'Region')], page: { page: 13, size: 20 } } };
  },
  /** Runs of ten equal teams in 100 rows, the first two of them without one. */
  merge() {
    const store = make(Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, team: i < 2 ? null : `Team ${Math.floor(i / 10)}`, n: 1 })));
    return { store, options: { source: store, columns: [id, { ...text('team', 'Team'), merge: true }, text('n', 'N')], label: 'Rows', cellSelection: true } };
  },
  /** A name column that takes spare width twice as fast as a note, and a note that a closed record does not take. */
  cells() {
    const store = make(['a', 'b', 'c'].map((id) => ({ id, name: `Row ${id}`, note: id, done: false, closed: id === 'b' })));
    const editable = (r) => !r.closed;
    return {
      store,
      options: {
        source: store,
        columns: [id, { ...text('name', 'Name'), flex: 2 }, { ...text('note', 'Note'), flex: 1, editable }, { ...text('done', 'Done'), editor: 'checkbox', editable }],
        label: 'Rows',
        cellSelection: true,
      },
    };
  },
  /**
   * 30 tasks that open a row at a time, in a grid `?width` px wide (900) whose note leaves it first. The end is pinned and
   * cannot come before the start, a count over 1000 is refused after a while, t2 takes no edit, and the id never does.
   * `?cells` opens one cell at a time. A task on hold has one cell over its name and its count, and a closed one keeps its start.
   */
  edit(params) {
    document.getElementById('root').style.width = `${params.get('width') ?? 900}px`;
    const store = make(Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, name: `Task ${i}`, n: i, start: '2026-03-02', end: '2026-03-06', done: false, note: `note ${i}` })));
    const source = Object.assign(Object.create(store), { editable: (id) => id !== 't2' });
    return {
      store,
      options: {
        source,
        columns: [
          { ...id, width: 80 },
          { ...text('name', 'Name'), validate: (v) => (v ? null : 'Needs a name'), colSpan: (r) => (r.name === 'On hold' ? 2 : 1) },
          { ...text('n', 'Count'), type: 'number', width: 100, validate: async (v) => (await new Promise((r) => setTimeout(r, 50)), v > 1000 ? 'Too many' : null) },
          { ...text('start', 'Start'), type: 'date', editable: (r) => !r.closed },
          { ...text('done', 'Done'), editor: 'checkbox', width: 80 },
          { ...text('note', 'Note'), priority: 1 },
          { ...text('end', 'End'), type: 'date', pin: 'end', validate: (v, r) => (v >= r.start ? null : 'Ends before it starts') },
        ],
        label: 'Tasks',
        rowEditing: !params.has('cells'),
      },
    };
  },
  /** Four parts whose stock cannot be empty, and the third of them closed. A copy has the headers and cells can be cut; `?plain` leaves that out. */
  clip(params) {
    const store = make(['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: `Part ${id}`, n: i + 1, closed: id === 'c' })));
    const editable = (r) => !r.closed;
    return {
      store,
      options: {
        source: store,
        columns: [id, { ...text('name', 'Name'), editable }, { ...text('n', 'In stock'), type: 'number', editable, validate: (v) => (v === null ? 'Needs a number' : null) }],
        label: 'Parts',
        cellSelection: true,
        ...(!params.has('plain') && { clipboard: { headers: true, cut: true } }),
      },
    };
  },
  /**
   * Three months of six parts: the plan of c and d is one text over the months, and the state of f covers its owner,
   * both pinned at the end. Equal plans stand as one cell.
   */
  spans(params) {
    document.getElementById('root').style.width = `${params.get('width') ?? 900}px`;
    const store = make(['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, jan: 'cd'.includes(id) ? 'On hold' : i + 1, feb: i + 2, mar: i + 3, state: `State ${id}`, owner: `Owner ${id}` })));
    return {
      store,
      gridScene,
      readFont,
      options: {
        source: store,
        columns: [
          id,
          { ...text('jan', 'January'), colSpan: (r) => (r.jan === 'On hold' ? 3 : 1), merge: true },
          { ...text('feb', 'February'), type: 'number' },
          { ...text('mar', 'March'), type: 'number' },
          { ...text('state', 'State'), width: 100, pin: 'end', colSpan: (r) => (r.id === 'f' ? 2 : 1) },
          { ...text('owner', 'Owner'), width: 100, pin: 'end' },
        ],
        label: 'Plan',
        cellSelection: true,
        selectionSummary: true,
      },
    };
  },
  /**
   * Costs by owner and month with widths the user sets, a running total, and the app's own aggregate. `?panel` adds the
   * settings panel over it, whose pivot is `window.pivot` and whose app knows the texts of the shares alone; `?more` is
   * its `moreValues`.
   */
  pivot(params) {
    const store = make(['Ann', 'Bob', 'Cat'].flatMap((owner, i) => [1, 2, 3].map((m) => ({ id: `${owner}${m}`, owner, due: `2026-0${m}-10`, cost: (i + 1) * m }))));
    const columns = [
      { ...text('owner', 'Owner'), filterable: true },
      { ...text('due', 'Due'), type: 'date' },
      { ...text('cost', 'Cost'), type: 'number', aggregate: (rows) => (rows.length ? Math.max(...rows.map((r) => r.cost)) - Math.min(...rows.map((r) => r.cost)) : null) },
    ];
    const pivot = { rows: ['owner'], columns: [{ column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum', show: 'running-total-down' }, { column: 'cost', fn: 'own' }] };
    if (params.has('panel')) {
      const el = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'panel' }));
      const messages = { share: (s) => ({ value: 'Value', 'percent-of-total': '% of total', 'percent-of-row': '% of row', 'percent-of-column': '% of column' })[s] };
      createPivotPanel(el, { columns, pivot, messages, moreValues: params.has('more'), onPivotChange: (p) => (window.pivot = p) });
    }
    return { store, options: { source: store, columns, label: 'Costs', pivot, pivotEngine: gridPivot, pivotResize: !params.has('fixed') } };
  },
  /** Prices and counts beside a name, with a line that adds up the selected cells, two of them selected from the start with `?picked`. `window.sums` holds what the page is told. */
  sums(params) {
    const store = make(Array.from({ length: 50 }, (_, i) => ({ id: `r${i}`, name: `Part ${i}`, n: i % 5 === 4 ? null : i, price: i + 0.1 })));
    const sums = [];
    return {
      store,
      sums,
      options: {
        source: store,
        columns: [id, text('name', 'Name'), { ...text('n', 'Count'), type: 'number', filterable: true }, { ...text('price', 'Price'), type: 'number', format: (v) => (v === null ? '' : `$${v}`) }],
        label: 'Parts',
        cellSelection: true,
        ...(!params.has('plain') && { selectionSummary: true }),
        ...(params.has('picked') && { selection: { ids: [], anchor: null, ranges: [{ rows: ['r2', 'r3'], cols: ['n'] }] } }),
        onSelectionSummaryChange: (s) => sums.push(s),
      },
    };
  },
  /** `?rows` records (200) whose detail area the page draws in its framework: a note to type and a box that scrolls. */
  detail(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 200) }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` })));
    const opened = [];
    return { store, detail: true, opened, options: { source: store, columns: [id, text('name', 'Name')], label: 'Rows', onOpenDetailsChange: (ids) => opened.push(ids) } };
  },
  /**
   * `?rows` orders (12) in 3 regions of 2 teams, each with a quantity and a cost. `?totals` is `groupTotals`, `?pin` pins
   * the name at the start and the cost at the end, and `?wide` puts 20 more columns between them.
   * `?sticky` keeps the group headers in view, as `?totals` does too, and `?tall` is `autoHeight`.
   */
  report(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 12) }, (_, i) => ({ id: `r${i}`, name: `Order ${i}`, region: ['East', 'North', 'West'][i % 3], team: `Team ${i % 2}`, qty: i, cost: 10 * i })));
    return {
      store,
      gridScene,
      readFont,
      options: {
        source: store,
        columns: [
          { ...id, ...(params.has('pin') && { pin: 'start' }) },
          { ...text('name', 'Name'), ...(params.has('pin') && { pin: 'start' }) },
          { ...text('qty', 'Qty'), type: 'number', align: 'end', aggregate: 'sum' },
          ...Array.from({ length: params.has('wide') ? 20 : 0 }, (_, i) => ({ id: `c${i}`, header: `C${i}`, value: (r) => r.qty * i, type: 'number', width: 90, aggregate: 'max' })),
          { ...text('cost', 'Cost'), type: 'number', align: 'end', aggregate: 'sum', ...(params.has('pin') && { pin: 'end' }) },
        ],
        label: 'Orders',
        rowSelection: true,
        ...(params.has('totals') && { groupTotals: params.get('totals') }),
        ...((params.has('totals') || params.has('sticky')) && { stickyGroups: true }),
        ...(params.has('tall') && { autoHeight: true }),
        query: { groupBy: [{ value: (r) => r.region }, { value: (r) => r.team }] },
      },
    };
  },
  /**
   * 300 records with a note on some cells, kept in `notes` by column. Record n3 and the total of n0 are not editable.
   * `?readonly` has no `write`, `?refuse` throws from it, `?merge` merges equal regions, and `?group` groups by region.
   */
  notes(params) {
    const store = make(
      Array.from({ length: 300 }, (_, i) => ({
        id: `n${i}`,
        name: `Order ${i}`,
        region: `Region ${Math.floor(i / 5)}`,
        qty: i,
        notes: {
          ...(i === 1 && { name: { text: 'Ask about\nthe delivery', author: 'Ana', at: '2026-03-02T09:30:00Z' } }),
          ...(i === 3 && { name: { text: 'Closed order' } }),
          ...(i % 5 === 0 && { region: { text: `Visit ${i}` } }),
          ...(i === 0 && { total: { text: 'Checked' } }),
        },
      })),
    );
    const source = Object.assign(Object.create(store), { editable: (id) => id !== 'n3' });
    const notes = gridNotes({
      read: (r, column) => r.notes[column],
      ...(!params.has('readonly') && {
        write(r, column, note) {
          if (params.has('refuse') && !window.allowed) throw new Error('Not today');
          return { ...r, notes: { ...r.notes, [column]: note && { ...note, author: 'Me' } } };
        },
      }),
    });
    return {
      store,
      gridScene,
      readFont,
      options: {
        source,
        zone: 'UTC',
        label: 'Orders',
        cellSelection: true,
        columns: [
          { ...id, pin: 'start' },
          text('name', 'Name'),
          { ...text('region', 'Region'), merge: params.has('merge'), groupable: true },
          { ...text('qty', 'Qty'), type: 'number' },
          { id: 'total', header: 'Total', value: (r) => r.qty * 2, type: 'number', width: 120, editable: (r) => r.id !== 'n0' },
        ],
        ...(params.has('group') && { query: { groupBy: [{ value: (r) => r.region }] } }),
        notes,
      },
    };
  },
  /**
   * `?rows` records (40) with a price, a quantity that is 0 in every fourth, and two dates under one header. `?ratio`
   * starts with price by quantity as a column and `?broken` with a column that is gone, `?locked` lets no user change
   * them, and `?none` has the state without the option. `?server` is a server that sorts by `*` and `/` alone, and
   * `?pivot` a pivot with its panel. `window.states`, `window.asked` and `window.pivot` hold what the page is told.
   */
  calc(params) {
    const store = make(Array.from({ length: Number(params.get('rows') ?? 40) }, (_, i) => ({ id: `r${i}`, name: `Part ${i}`, region: ['East', 'West'][i % 2], price: i === 5 ? null : i * 2, qty: i % 4, start: '2026-03-01', end: `2026-03-${String((i % 20) + 2).padStart(2, '0')}` })));
    const calculatedColumnsOption = gridCalculated({ locked: params.has('locked') });
    const column = (id) => ({ kind: 'column', id });
    const ratio = { id: 'ratio', header: 'Each', expression: { kind: 'call', fn: 'divide', args: [column('price'), column('qty')] }, total: 'totals' };
    const gone = { id: 'gone', header: 'Gone', expression: column('cost') };
    const calculated = [...(params.has('ratio') ? [ratio] : []), ...(params.has('broken') ? [gone] : [])];
    const columns = [
      id,
      text('name', 'Name'),
      { ...text('region', 'Region', 110), groupable: true },
      { ...text('price', 'Price', 90), type: 'number', aggregate: 'sum' },
      { ...text('qty', 'Qty [pcs]', 100), type: 'number', aggregate: 'sum' },
      { ...text('start', 'Date', 110), type: 'date' },
      { ...text('end', 'Date', 110), type: 'date' },
    ];
    const states = [];
    const asked = [];
    const options = { source: store, columns, label: 'Parts', zone: 'UTC', cellSelection: true, onColumnStateChange: (s) => states.push(s), ...(!params.has('none') && { calculatedColumns: calculatedColumnsOption }), ...(calculated.length && { columnState: { columns: [], sort: [], filters: {}, calculated } }) };
    if (params.has('server')) {
      const records = store.ids().slice(0, 20).map((i) => store.get(i));
      const own = make([]);
      const connection = connect(own, { loadRows: async ({ query, start, count }) => (asked.push(query), { records: records.slice(start, start + count), end: true }), save: async () => ({}) }, { getId: (r) => r.id });
      Object.assign(options, { source: own, connection, support: { sort: ['price', 'qty'], maxSort: 1, filter: {}, calculated: { functions: ['divide', 'multiply'], filter: ['number'] } } });
    }
    if (params.has('pivot')) {
      const pivot = { rows: ['region'], columns: [], values: [{ column: 'price', fn: 'sum' }] };
      Object.assign(options, { pivot, pivotEngine: gridPivot });
      const el = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'panel' }));
      createPivotPanel(el, { columns: calculatedColumns(columns, { calculated }, { zone: 'UTC' }), pivot, calculatedColumns: calculatedColumnsOption, onPivotChange: (p) => ((window.pivot = p), window.set({ pivot: p })) });
    }
    /** The same option in the task table of a Gantt, in place of the grid. */
    const gantt = async (more) => {
      const [{ createGantt, ganttSheet }, { minuteFromCivil, WorkCalendar }] = await Promise.all([import('@flowact/gantt'), import('@flowact/scheduling')]);
      const at = (day) => minuteFromCivil({ year: 2027, month: 3, day });
      const day = [[9 * 60, 17 * 60]];
      window.grid.destroy();
      const tasks = make([{ id: 1, name: 'Draw', cost: 10, start: at(1), end: at(5) }, { id: 2, name: 'Build', cost: 4, start: at(8), end: at(19) }]);
      const el = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'height:300px' }));
      window.gantt = createGantt(el, { store: tasks, fields: { name: 'name', start: 'start', end: 'end' }, calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }), gridWidth: 420, columns: [text('name', 'Name'), { ...text('cost', 'Cost', 90), type: 'number' }], calculatedColumns: calculatedColumnsOption, onColumnStateChange: (s) => states.push(s), ...more });
      return () => ganttSheet(window.gantt, { formulas: sheetFormulas() }).rows.map((r) => r.cells ?? r);
    };
    const sheet = (rows) => gridSheet(window.grid, { formulas: sheetFormulas(), ...(rows && { rows }) }).rows.map((r) => r.cells ?? r);
    return { store, states, asked, options, gantt, sheet, loadAllRows };
  },
  /**
   * 30 tasks under Plan (two dates and a length, which is what stays), Actual inside Cost, and two columns in no band.
   * `?none` has the bands without the option, `?closed` starts with Plan collapsed, and `?gantt` is for the table of one.
   */
  bands(params) {
    const store = make(Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, name: `Task ${i}`, start: '2027-03-01', end: '2027-03-09', days: i + 1, labor: i, parts: i * 2, cost: i * 3, owner: 'Ann' })));
    const states = [];
    const number = (key, header, headerBands, bandShow) => ({ ...text(key, header, 110), type: 'number', headerBands, ...(bandShow && { bandShow }) });
    const columns = [
      { ...id, width: 90, pin: 'start' },
      text('name', 'Name', 120),
      { ...text('start', 'Start', 110), type: 'date', headerBands: ['Plan'] },
      { ...text('end', 'End', 110), type: 'date', headerBands: ['Plan'] },
      number('days', 'Days', ['Plan'], 'always'),
      number('labor', 'Labor', ['Cost', 'Actual']),
      number('parts', 'Parts', ['Cost', 'Actual']),
      number('cost', 'Total', ['Cost', 'Sum']),
      text('owner', 'Owner', 120),
    ];
    const bands = gridBands();
    const columnState = { columns: [], sort: [], filters: {}, collapsedBands: [['Plan']] };
    const options = { source: store, columns, label: 'Tasks', zone: 'UTC', cellSelection: true, onColumnStateChange: (s) => states.push(s), ...(!params.has('none') && { bands }), ...(params.has('closed') && { columnState }) };
    /** The same option in the task table of a Gantt, in place of the grid. */
    const gantt = async () => {
      const [{ createGantt, ganttSheet }, { minuteFromCivil, WorkCalendar }] = await Promise.all([import('@flowact/gantt'), import('@flowact/scheduling')]);
      const at = (day) => minuteFromCivil({ year: 2027, month: 3, day });
      const day = [[9 * 60, 17 * 60]];
      window.grid.destroy();
      const tasks = make([{ id: 1, name: 'Draw', days: 4, labor: 5, start: at(1), end: at(5) }, { id: 2, name: 'Build', days: 9, labor: 7, start: at(8), end: at(19) }]);
      const el = document.body.appendChild(Object.assign(document.createElement('div'), { style: 'height:300px' }));
      window.gantt = createGantt(el, { store: tasks, fields: { name: 'name', start: 'start', end: 'end' }, calendar: new WorkCalendar({ week: [[], day, day, day, day, day, []] }), columns: [text('name', 'Name', 120), number('labor', 'Labor', ['Plan']), number('days', 'Days', ['Plan'])], bands, columnState, onColumnStateChange: (s) => states.push(s) });
      return ganttSheet(window.gantt).rows[1].map((c) => c.value);
    };
    return { store, states, options, gantt, gridScene, gridSheet, readFont };
  },
  /**
   * 60 sales of six owners in two years. `?top` shows the three owners with the largest sum, its others by its value
   * ('group', 'hide', 'drop'), `?panel` adds the pivot panel, `?saved` starts from a view saved with 2026 folded, and
   * `?server` has a server compute the pivot, which leaves out what it is told is folded; `?old` is one that says it can do neither.
   */
  pivotParts(params) {
    const owners = ['Ann', 'Bob', 'Cy', 'Dee', 'Eve', 'Flo'];
    const store = make(Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, owner: owners[i % 6], due: `${2026 + (i % 2)}-0${1 + (i % 3)}-10`, cost: (i % 6) * 10 + 1 })));
    const keep = { count: 3, ...(params.get('top') && { others: params.get('top') }) };
    const pivot = { rows: [params.has('top') ? { column: 'owner', keep } : 'owner'], columns: [{ column: 'due', unit: 'year' }, { column: 'due', unit: 'month' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'cost', fn: 'count' }] };
    const columns = [text('owner', 'Owner'), { ...text('due', 'Due'), type: 'date' }, { ...text('cost', 'Cost'), type: 'number' }];
    const states = [];
    const asked = [];
    const options = { source: store, columns, label: 'Sales', zone: 'UTC', pivot, pivotEngine: gridPivotWith(gridPivotTop, gridPivotFolds), onColumnStateChange: (s) => states.push(s) };
    if (params.has('saved')) options.columnState = { columns: [], sort: [], filters: {}, collapsedColumns: [`[${Date.UTC(2026, 0, 1)}]`] };
    if (params.has('server')) {
      const own = make([]);
      const connection = connect(own, { loadRows: async () => ({ records: [], end: true }), save: async () => ({}) }, { getId: (r) => r.id });
      const level = (l) => (l.kind === 'value' ? { ...l, value: (r) => r[l.field] } : { ...l, time: (r) => Date.parse(r[l.field]) });
      const loadComputed = async ({ signal, ...request }) => {
        asked.push(request);
        const made = deriveTopPivot(store.ids().map((i) => store.get(i)), { rows: request.rows.map(level), columns: request.columns.map(level), values: request.aggregates.map((a) => ({ ...a, value: (r) => r[a.field] })) });
        const folded = new Set((request.collapsedColumns ?? []).map((p) => JSON.stringify(p)));
        const shown = made.columns.flatMap((p, j) => (p.some((_, n) => n + 1 < p.length && folded.has(JSON.stringify(p.slice(0, n + 1).map((m) => m.from)))) ? [] : [j]));
        return { ...made, columns: shown.map((j) => made.columns[j]), cells: made.cells.map((row) => shown.map((j) => row[j])) };
      };
      Object.assign(options, { source: own, connection, loadComputed, support: { sort: [], maxSort: 0, filter: {}, ...(!params.has('old') && { pivot: { keep: true, collapsedColumns: true } }) } });
    }
    return { store, options, states, asked, gridScene, readFont, ...(params.has('panel') && { panel: { columns, pivot, topMembers: pivotTopSettings } }) };
  },
  /**
   * 40 records with a rule of each kind, over a cost, a load below and above zero, a state and a day. `?none` has no rule,
   * `?locked` no dialog, `?pivot` rules on the values of a pivot, `?server` shows rows a server sends, and `?plain` has no option.
   */
  formatRules(params) {
    const states = ['Open', 'Late', 'Done', ''];
    const own = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, name: `Task ${i}`, cost: i === 7 ? null : i * 10, load: (i % 9) - 3, share: i * 2.5, state: states[i % 4], due: `2026-0${1 + (i % 3)}-10` }));
    const server = params.has('server');
    const store = make(server ? [] : own);
    const columns = [text('name', 'Name'), { ...text('cost', 'Cost'), type: 'number' }, { ...text('load', 'Load'), type: 'number' }, { ...text('share', 'Share'), type: 'number' }, { ...text('state', 'State'), options: states.slice(0, 3) }, { ...text('due', 'Due'), type: 'date' }];
    const pivot = params.has('pivot');
    const rules = pivot
      ? [{ col: 'value:0', kind: 'rank', count: 2, color: 'danger' }, { col: 'value:1', kind: 'bar', color: 'info' }]
      : [
          { col: 'cost', kind: 'rank', count: 3, color: 'danger', name: 'Over budget' },
          { col: 'cost', kind: 'match', filter: { kind: 'compare', op: 'lessThan', value: 50 }, color: 'success' },
          { col: 'cost', kind: 'bar', color: 'neutral' },
          { col: 'load', kind: 'bar', color: 'info' },
          { col: 'share', kind: 'scale', colors: ['success', 'warning', 'danger'] },
          { col: 'state', kind: 'match', filter: { kind: 'set', values: ['Late'] }, color: 'warning' },
          { col: 'name', kind: 'match', filter: { kind: 'text', op: 'endsWith', value: '5' }, color: '#7c3aed' },
          { col: 'due', kind: 'match', filter: { kind: 'date', from: '2026-03-01' }, color: 'info' },
        ];
    const states2 = [];
    const options = { source: store, columns, label: 'Tasks', zone: 'UTC', locale: 'en-US', cellSelection: !pivot, rowSelection: pivot ? undefined : 'multiple', onColumnStateChange: (s) => states2.push(s) };
    if (!params.has('plain')) options.formatRules = gridFormatRules(params.has('locked') ? {} : { dialog: formatRulesDialog });
    if (!params.has('none')) options.columnState = { columns: [], sort: [], filters: {}, formatRules: rules };
    if (pivot) Object.assign(options, { pivot: { rows: ['state', { column: 'due', unit: 'month' }], columns: [{ column: 'due', unit: 'year' }], values: [{ column: 'cost', fn: 'sum' }, { column: 'load', fn: 'sum' }] }, pivotEngine: gridPivot });
    if (server) options.connection = connect(store, { loadRows: async ({ start, count }) => ({ records: own.slice(start, start + count), end: start + count >= own.length }), save: async () => ({}) }, { getId: (r) => r.id });
    return { store, options, states: states2, rules, gridScene, readFont, toXlsx, unzip, sheetFormatRules };
  },
  /** 400 records in 4 regions of 5 teams each. */
  groups() {
    const store = make(Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, region: `Region ${Math.floor(i / 100)}`, team: `Team ${Math.floor((i % 100) / 20)}` })));
    return {
      store,
      options: { source: store, columns: [id, text('name', 'Name')], label: 'Rows', stickyGroups: true, query: { groupBy: [{ value: (r) => r.region }, { value: (r) => r.team }] } },
    };
  },
};
