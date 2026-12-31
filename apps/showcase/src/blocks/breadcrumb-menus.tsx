/** A path where every step opens its neighbors, so you change the project without going back. */
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, Button, DropdownMenu, Heading, Item, ItemContent, ItemDescription, ItemList, ItemTitle, Stack } from '@flowact/ui-react';
import { line } from '@flowact/theme/icons/line';
import { useState } from 'react';

const SITES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = { Lisbon: { 'Greenhouse retrofit': ['Plan', 'Files', 'Costs'], 'West side': ['Plan', 'Files'] }, Porto: { 'Pier 3': ['Plan', 'Costs'], 'Old market': ['Plan'] } };
const asItems = (list: readonly string[], now: string, onChange: (to: string) => void) => [{ type: 'radio' as const, value: now, onChange, options: list.map((value) => ({ value, label: value })) }];

export default function BreadcrumbMenus() {
  const [path, setPath] = useState(['Lisbon', 'Greenhouse retrofit', 'Plan']);
  const [site, project, page] = path;
  const goSite = (to: string) => { const first = Object.keys(SITES[to]!)[0]!; setPath([to, first, SITES[to]![first]![0]!]); };
  const goProject = (to: string) => setPath([site!, to, SITES[site!]![to]!.includes(page!) ? page! : 'Plan']);
  const steps = [{ now: site!, all: Object.keys(SITES), go: goSite, what: 'site' }, { now: project!, all: Object.keys(SITES[site!]!), go: goProject, what: 'project' }, { now: page!, all: SITES[site!]![project!]!, go: (to: string) => setPath([site!, project!, to]), what: 'page' }];
  return (
    <Stack gap={5}>
      <Breadcrumb><BreadcrumbList>
        {steps.map(({ now, all, go, what }, i) => <BreadcrumbItem key={what}>{all.length > 1 ? <DropdownMenu items={asItems(all, now, go)} trigger={<Button size="sm" variant="ghost" aria-label={`${now}, change the ${what}`} {...(i === 2 && { 'aria-current': 'page' as const })}>{now}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={line.icons['chevron-down']!} /></svg></Button>} /> : <span {...(i === 2 && { 'aria-current': 'page' as const })}>{now}</span>}</BreadcrumbItem>)}
      </BreadcrumbList></Breadcrumb>
      <Stack gap={3}><Heading as="h3" size={2}>{project}, {page}</Heading><ItemList divided>{Object.entries(SITES[site!]!).map(([name, pages]) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{pages.join(', ')}</ItemDescription></ItemContent></Item></li>)}</ItemList></Stack>
    </Stack>
  );
}
