/** What the display parts pages draw, as data: a part's name, its props and its children. React, Vue and Svelte read it; the Angular page writes the same as a template. */
export type Node = string | PartNode;
type PartNode = readonly [name: string, props?: Readonly<Record<string, unknown>>, ...children: Node[]];

const TONES = ['success', 'warning', 'danger', 'info'] as const;

/** Wider than the page, so its box scrolls. */
export const MONTHS = Array.from({ length: 16 }, (_, i) => `Period number ${i + 1}`);

export const TREE: readonly Node[] = [
  ['Container', {},
    ['Stack', { gap: 6 },
      ['Breadcrumb', {}, ['BreadcrumbList', {}, ['BreadcrumbItem', {}, ['Link', { href: '#' }, 'Projects']], ['BreadcrumbItem', {}, ['Text', { 'aria-current': 'page' }, 'Site build']]]],
      ['Heading', { size: 2 }, 'Site build'],
      ['Text', { tone: 'muted', clamp: 2 }, 'Everything on this page is one element from the parts table, drawn the same way in four frameworks.'],
      ['Stack', { direction: 'row', gap: 2, wrap: true, align: 'center' },
        ...(['primary', 'secondary', 'outline', 'ghost', 'link'] as const).map((variant): Node => ['Button', { variant }, variant]),
        ['Button', { variant: 'primary', tone: 'danger' }, 'Delete'],
        ['Button', { tone: 'danger' }, 'Remove'],
        ['Button', { loading: true }, 'Saving'],
        ...(['xs', 'sm', 'md', 'lg'] as const).map((size): Node => ['Button', { size }, size]),
        ['ButtonLink', { href: '#', variant: 'outline' }, 'A link'],
        ['ButtonGroup', { 'aria-label': 'Range' }, ['Button', {}, 'Day'], ['Button', {}, 'Week'], ['Button', {}, 'Month']],
        ['Spinner', {}],
        ['KbdGroup', {}, ['Kbd', {}, 'Ctrl'], ['Kbd', {}, 'K']],
      ],
      ['Stack', { direction: 'row', gap: 2, wrap: true },
        ['Badge', {}, 'Draft'], ['Badge', { tone: 'primary' }, 'New'],
        ...TONES.map((tone): Node => ['Badge', { tone }, tone]),
        ...TONES.map((tone): Node => ['Badge', { tone, variant: 'outline' }, tone]),
        ...TONES.map((tone): Node => ['Badge', { tone, variant: 'solid', size: 'sm' }, tone]),
      ],
      ['Separator', {}, 'or'],
      ['Columns', { columns: { base: 1, md: 2 }, gap: 4 },
        ['Card', {}, ['CardHeader', {}, ['CardTitle', {}, 'Foundation'], ['CardDescription', {}, 'Starts on Monday'], ['CardAction', {}, ['Button', { size: 'sm' }, 'Edit']]], ['CardContent', {}, ['Text', {}, 'Three people, two weeks.']], ['CardFooter', {}, ['Button', { variant: 'primary' }, 'Start']]],
        ['Stack', { gap: 2 }, ...TONES.map((tone): Node => ['Alert', { tone, ...(tone === 'info' && { live: 'polite' }) }, ['AlertTitle', {}, `A ${tone} message`], ['AlertDescription', {}, 'What happened and what to do next.']])],
      ],
      ['TableScroll', { label: 'Tasks' }, ['Table', {}, ['TableHeader', {}, ['TableRow', {}, ['TableHead', { sort: 'ascending' }, 'Task'], ['TableHead', { align: 'end' }, 'Hours']]], ['TableBody', {}, ['TableRow', { selected: true }, ['TableCell', {}, 'Dig'], ['TableCell', { align: 'end' }, '12']], ['TableRow', {}, ['TableCell', {}, 'Pour'], ['TableCell', { align: 'end' }, '8']]]]],
      ['Columns', { columns: 2, gap: 4 }, ['Empty', {}, ['EmptyTitle', {}, 'No tasks yet'], ['EmptyDescription', {}, 'Add the first one to see the plan.'], ['EmptyActions', {}, ['Button', { variant: 'primary' }, 'Add task']]], ['Stack', { gap: 2 }, ['Skeleton', {}], ['Skeleton', {}], ['Skeleton', { shape: 'circle' }], ['Skeleton', {}, ['Text', {}, 'Not here yet']]]],
      ['Stack', { direction: { base: 'column', md: 'row' }, gap: 4 }, ['Text', {}, 'Side one'], ['Text', {}, 'Side two']],
      ['Stack', { direction: 'row', gap: 2, align: 'center' }, ['Icon', { label: 'Starred' }, '\u2605'], ['Icon', {}, '\u2606'], ['Spinner', { label: 'Saving the plan' }], ['Spinner', { label: '' }], ['VisuallyHidden', {}, 'Only read out'], ['Link', { href: '#docs' }, 'Docs']],
      ['Card', {}, ['CardContent', {}, ['Stack', { gap: 2, align: 'start' }, ['CardLink', { href: '#plan' }, 'Open the plan'], ['Text', {}, 'The whole card opens it.'], ['Button', {}, 'Pin']]]],
      ['TableScroll', { label: 'Periods' }, ['Table', {}, ['TableHeader', {}, ['TableRow', {}, ...MONTHS.map((month): Node => ['TableHead', {}, month])]], ['TableBody', {}, ['TableRow', {}, ...MONTHS.map((): Node => ['TableCell', {}, '8'])]]]],
    ],
  ],
];
