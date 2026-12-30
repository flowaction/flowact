<!-- Select and Combobox, Svelte: the rows of ui-select-setup.ts, then a form, a server search and a list that grows. -->
<script lang="ts">
  import { Button, Combobox, type ComboboxProps, Dialog, type SelectItem, type ListStatus, Select, type SelectProps } from '@flowact/ui-svelte';
  import { type Case, citySearch, COMBOBOXES, COUNTRIES, LONG, note, PEOPLE, PLAIN, saveTag, SELECTS, submitted } from './ui-select-setup.ts';

  const start = (cases: readonly Case<object>[]) => Object.fromEntries(cases.map((one) => [one.name, one.held]));
  let held = $state.raw<Record<string, unknown>>({ ...start(SELECTS), ...start(COMBOBOXES) });
  const props = (one: Case<object>) => ({
    ...one.props,
    'aria-label': one.name,
    ...(one.held !== undefined && { value: held[one.name] }),
    ...(!one.frozen && {
      onChange: (value: unknown) => {
        note(one.name, value);
        held = { ...held, [one.name]: value };
      },
    }),
  });

  let found = $state.raw<{ items: readonly SelectItem[]; status: ListStatus }>({ items: [], status: 'idle' });
  const search = citySearch((items, status) => (found = { items, status }));
  let city = $state<string | null>(null);

  let tags = $state.raw(PLAIN);
  let chosen = $state.raw<string[]>([]);
  const create = async (text: string) => {
    const item = await saveTag(text);
    tags = [...tags, item];
    chosen = [...chosen, item.value];
  };
</script>

<main class="ui-basics">
  <section id="selects">
    {#each SELECTS as one (one.name)}<div class="ui-cell"><small>{one.name}</small>{#if one.frozen}<Select {...props(one) as unknown as SelectProps} bind:value={() => held[one.name] as never, (value: never) => note(one.name, value)} />{:else}<Select {...props(one) as unknown as SelectProps} />{/if}</div>{/each}
  </section>
  <section id="comboboxes">
    {#each COMBOBOXES as one (one.name)}<div class="ui-cell"><small>{one.name}</small>{#if one.frozen}<Combobox {...props(one) as unknown as ComboboxProps} bind:value={() => held[one.name] as never, (value: never) => note(one.name, value)} />{:else}<Combobox {...props(one) as unknown as ComboboxProps} />{/if}</div>{/each}
  </section>
  <section id="server">
    <Combobox aria-label="City" items={found.items} status={found.status} filter={false} value={city} clearable onSearch={(text) => (note('search', text), search(text))} onChange={(next) => (note('City', next), (city = next))} />
    <Combobox aria-label="Tags" multiple items={tags} value={chosen} onChange={(next) => (note('Tags', next), (chosen = next))} onCreate={create} />
    <Dialog title="Assign">
      {#snippet trigger(props)}<Button {...props}>Open dialog</Button>{/snippet}
      <Combobox aria-label="Dialog search" items={LONG} onChange={(next) => note('Dialog search', next)} />
    </Dialog>
  </section>
  <form id="form" class="ui-basics" onsubmit={submitted}>
    <label for="form-status">Form status</label>
    <Select id="form-status" class="form-status" data-kind="status" name="status" items={PLAIN} required clearable autoComplete="off" />
    <label for="form-country">Form country</label>
    <Combobox id="form-country" name="country" items={COUNTRIES} defaultValue="kr" required clearable />
    <Select aria-label="Form labels" name="labels" multiple items={PLAIN} defaultValue={['todo', 'done']} />
    <Combobox aria-label="Form people" name="people" multiple items={PEOPLE} defaultValue={['ines']} />
    <Button type="submit">Send</Button>
    <Button type="reset">Reset</Button>
  </form>
  <Select aria-label="Outside" name="outside" form="form" items={PLAIN} defaultValue="done" />
</main>
