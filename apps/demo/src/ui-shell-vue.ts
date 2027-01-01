/** Shell components of the basic UI kit, Vue: the entries of ui-shell-setup.ts drawn with @flowact/ui-vue. */
import {
  Button,
  Command,
  CommandDialog,
  Drawer,
  DropdownMenu,
  HoverCard,
  Menubar,
  NavigationMenu,
  NavigationMenuLink,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  ScrollArea,
  Sidebar,
  SidebarTrigger,
  ToggleGroup,
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarInput,
  ToolbarLink,
  ToolbarSeparator,
  Tooltip,
} from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { ALIGN, AREAS, ask, asked, change, COMMANDS, DETAILS, DRAWERS, endless, grown, HELD, type Held, icon, LONG, menus, mountPage, NAVIGATION, navigated, OWNED, SIDEBAR, SIDEBARS, STATES, TOOLBARS } from './ui-shell-setup.ts';

type Given = Record<string, unknown>;
type State = { open: boolean };
const glyph = () => h('svg', { class: 'fs-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [h('path', { d: icon('pencil') })]);
const button = (label: string) => (props: Given) => h(Button, props, () => label);
const link = (label: string, href: string) => (props: Given) => h('a', { ...props, href }, label);
/** Stands in for the link of a router. */
const RouterLink = defineComponent((_, { slots }) => () => h('a', { 'data-router': '' }, slots.default?.()));
const lines = () => LONG.map((text) => h('div', { key: text }, text));
const run = (value: string) => change('command', value);
const rounded = (sizes: readonly number[]) => sizes.map(Math.round).join('/');

const Shell = defineComponent(() => {
  const page = ref('recent');
  return () =>
    h(
      Sidebar,
      {
        id: 'shell',
        items: SIDEBAR,
        label: 'Main',
        value: page.value,
        onNavigate: navigated('page', (value) => (page.value = value)),
        resizable: true,
        'onUpdate:open': (open: boolean) => change('open', String(open)),
        'onUpdate:width': (width: number) => change('width', String(width)),
        'onUpdate:expanded': (expanded: object) => change('expanded', JSON.stringify(expanded)),
      },
      {
        header: ({ open }: State) => h('div', { class: 'brand' }, open ? 'Acme' : 'A'),
        footer: ({ open }: State) => (open ? 'Signed in as Kim' : 'K'),
        extra: ({ open }: State) => (open ? h('small', 'Version 1.0') : null),
        default: () =>
          h(Sidebar, { id: 'details', ...DETAILS } as never, {
            extra: () => h('div', { class: 'pad' }, 'The app draws this.'),
            default: () => h('main', [h('div', { class: 'ui-row' }, [h(SidebarTrigger, { side: 'start' }), h('b', page.value), h(SidebarTrigger)]), ...lines()]),
          }),
      },
    );
});

const Owned = defineComponent(() => {
  const held = ref<Held>(HELD);
  return () =>
    h('div', { class: 'cell' }, [
      h(
        Sidebar,
        {
          id: 'owned',
          ...OWNED,
          ...held.value,
          linkAs: RouterLink,
          onNavigate: navigated('page'),
          'onUpdate:open': (open: boolean) => ask({ open }),
          'onUpdate:width': (width: number) => ask({ width }),
          'onUpdate:expanded': (expanded: Record<string, boolean>) => ask({ expanded }),
        } as never,
        () => h('div', { class: 'page' }, [h(SidebarTrigger), h(Button, { onPress: () => (held.value = { ...held.value, ...asked() }) }, () => 'Apply')]),
      ),
    ]);
});

const Commands = defineComponent(() => {
  const count = ref(20);
  const open = ref(false);
  return () =>
    h('section', { id: 'commands' }, [
      h('div', { class: 'cell auto' }, h(Command, { id: 'palette', items: COMMANDS, label: 'Commands', onSelect: run, 'onUpdate:pages': (pages: string[]) => change('pages', pages.join('/')) }, { footer: () => 'Enter runs it' })),
      STATES.map((props) => h('div', { key: props.label, class: 'cell auto' }, h(Command, { ...props, linkAs: RouterLink, onSelect: run }))),
      h('div', { class: 'cell auto' }, h(Command, { items: endless(count.value), label: 'Endless commands', onLoadMore: () => (count.value = grown(count.value)), onSelect: run })),
      h(CommandDialog, { items: COMMANDS, label: 'Command palette', onSelect: run }, { trigger: button('Open the palette') }),
      h(Button, { onPress: () => (open.value = true) }, () => 'Controlled palette'),
      h(CommandDialog, { items: COMMANDS, label: 'Controlled palette', shortcut: false, closeOnSelect: false, open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), onSelect: run }),
    ]);
});

const Navigation = defineComponent(() => {
  const page = ref('#overview');
  const panel = () => h('div', { class: 'promo' }, [h('b', 'What is new'), h('p', 'A panel holds whatever the app draws.'), h(NavigationMenuLink, { href: '#news', label: 'Read it', description: 'Closes the panel' })]);
  return () => {
    const props = { items: NAVIGATION, value: page.value, onNavigate: navigated('nav', (value) => (page.value = value)) };
    return h('section', { id: 'navigation' }, [
      h(NavigationMenu, { ...props, label: 'Site', indicator: true, linkAs: RouterLink }, { panel }),
      h(NavigationMenu, { ...props, label: 'Section', orientation: 'vertical', openOnHover: false, collapseBelow: 0 }, { panel }),
      h(NavigationMenu, { ...props, label: 'Folded', collapseBelow: 10000 }, { panel }),
    ]);
  };
});

const Panels = defineComponent(() => {
  const sizes = ref<readonly number[]>([30, 70]);
  const pad = { class: 'pad' };
  return () =>
    h('section', { id: 'panels' }, [
      h('div', { class: 'cell' }, [
        h(
          Resizable,
          {
            sizes: sizes.value,
            'onUpdate:sizes': (next: number[]) => {
              sizes.value = next;
              change('sizes', rounded(next));
            },
            onSizesChangeEnd: (next: number[]) => change('commit', rounded(next)),
          },
          () => [
            h(ResizablePanel, { ...pad, minSize: 20, maxSize: '70%', collapsible: true }, () => 'List'),
            h(ResizableHandle, { label: 'Resize the list', grip: true }),
            h(ResizablePanel, pad, () => sizes.value.map(Math.round).join(' / ')),
          ],
        ),
      ]),
      h('div', { class: 'cell' }, [
        h(Resizable, { orientation: 'vertical', step: 5, largeStep: 20 }, () => [
          h(ResizablePanel, { ...pad, defaultSize: '80px' }, () => 'Editor'),
          h(ResizableHandle, { label: 'Resize the editor', grip: true }),
          h(ResizablePanel, null, () => h(Resizable, null, () => [h(ResizablePanel, pad, () => 'Terminal'), h(ResizableHandle, { label: 'Fixed', disabled: true }), h(ResizablePanel, pad, () => 'Output')])),
        ]),
      ]),
      h('div', { class: 'cell' }, [
        h(Resizable, { autoSaveId: 'ui-shell' }, () => [
          h(ResizablePanel, { ...pad, id: 'kept-start' }, () => 'Kept'),
          h(ResizableHandle, { label: 'Resize the kept panel' }),
          h(ResizablePanel, { ...pad, id: 'kept-end' }, () => 'Rest'),
        ]),
      ]),
    ]);
});

const Page = defineComponent(() => {
  const ruler = ref(true);
  const zoom = ref('fit');
  const open = ref(false);
  return () => {
    const bar = {
      menus: menus({ ruler: ruler.value, setRuler: (on) => (ruler.value = on), zoom: zoom.value, setZoom: (value) => (zoom.value = value) }),
      onSelect: (value: string) => change('menubar', value),
    };
    return h('div', { class: 'ui-basics ui-shell' }, [
      h('section', { id: 'bars' }, [h(Menubar, { ...bar, label: 'Application', linkAs: RouterLink }), h(Menubar, { ...bar, label: 'Upright menus', orientation: 'vertical', loop: false })]),
      h(Navigation),
      h('section', { id: 'sidebars' }, [
        h('div', { class: 'frame' }, h(Shell)),
        h(Owned),
        SIDEBARS.map((props) => h('div', { key: props.label, class: 'cell' }, h(Sidebar, { ...props, onNavigate: navigated('page') } as never, () => h('div', { class: 'page' }, [h(SidebarTrigger), props.label])))),
      ]),
      h(Commands),
      h('section', { id: 'drawers' }, [
        DRAWERS.map(({ name, long, ...props }) =>
          h(
            Drawer,
            { key: name, ...props, 'onUpdate:snapPoint': (point: number | string) => change('snap', String(point)), 'onUpdate:open': (next: boolean) => change('drawer', String(next)) },
            {
              trigger: button(name),
              default: () => [
                long ? lines() : h('input', { class: 'fs-field', 'aria-label': `Text in ${name}` }),
                name === 'Drawer' ? h(Drawer, { title: 'Nested' }, { trigger: button('Open another'), default: () => 'It stands over the first one.' }) : null,
              ],
              footer: ({ close }: { close: () => void }) => h(Button, { onPress: close }, () => 'Done'),
            },
          ),
        ),
        h(Button, { onPress: () => (open.value = true) }, () => 'Controlled drawer'),
        h(Drawer, { open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), title: 'Controlled' }),
      ]),
      h('section', { id: 'cards' }, [
        h(HoverCard, { arrow: true, side: 'bottom', align: 'start', class: 'card', 'onUpdate:open': (next: boolean) => change('card', String(next)) }, { trigger: link('@kim', '#kim'), default: () => [h('b', 'Kim'), h('div', 'Draws calendars. Joined in March.')] }),
        h(HoverCard, { delay: 0, closeDelay: 0 }, { trigger: link('@lee', '#lee'), default: () => 'At once' }),
        h(HoverCard, { disabled: true }, { trigger: link('@off', '#off'), default: () => 'Never' }),
      ]),
      h(Panels),
      h('section', { id: 'areas' }, [
        AREAS.map((props) =>
          h(ScrollArea, { key: props.label, class: 'cell', ...props, onScroll: (event: Event) => change(props.label, String(Math.round((event.currentTarget as Element).scrollTop))) }, () =>
            h('div', { class: props.axis === undefined || props.axis === 'vertical' ? 'pad' : 'pad wide' }, props.axis === 'horizontal' ? LONG[0] : lines()),
          ),
        ),
      ]),
      h('section', { id: 'toolbars' }, [
        TOOLBARS.map((props) =>
          h(Toolbar, { key: props.label, ...props }, () => [
            h(ToolbarButton, { label: 'Undo', onPress: () => change('tool', 'undo') }, glyph),
            h(Tooltip, { text: 'Nothing to delete' }, { trigger: (given: Given) => h(ToolbarButton, { ...given, disabled: true }, () => 'Delete') }),
            h(ToolbarSeparator),
            h(ToggleGroup, { label: 'Align', items: ALIGN, defaultValue: ['left'] }),
            h(ToolbarGroup, { label: 'Insert' }, () => [
              h(DropdownMenu, { items: [{ label: 'Image' }, { label: 'Table' }], onSelect: (value: string) => change('tool', value) }, { trigger: (given: Given) => h(ToolbarButton, given, () => 'Insert') }),
              h(ToolbarLink, { href: '#docs' }, () => 'Docs'),
            ]),
            h(ToolbarInput, { label: `Find in ${props.label}`, placeholder: 'Find' }),
          ]),
        ),
      ]),
    ]);
  };
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
