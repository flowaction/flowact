<!-- Every value of the Svelte kit held with `bind:`, and nothing else: no callback puts it back. -->
<script lang="ts">
  import {
    Accordion, AccordionItem, Checkbox, CheckboxGroup, Collapsible, ColorPicker, Combobox, Command, DatePicker, Dialog, FileUpload, Input, MaskedInput, Mention, NativeSelect, NumberInput, OtpInput, PasswordInput, Popover, PromptInput, Questionnaire,
    RadioGroup, Rating, SearchInput, Select, Sidebar, Slider, SortableList, SplitButton, Switch, Tabs, TagsInput, Textarea, Toggle, ToggleGroup, TreeSelect, TreeView, Button,
  } from '@flowact/ui-svelte';

  const items = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
  const nav = [{ value: 'home', label: 'Home' }];
  let text = $state('one'), area = $state(''), secret = $state(''), shown = $state(false), find = $state('x'), native = $state('a'), count = $state<number | null>(1), code = $state(''), stars = $state<number | null>(null), level = $state(10);
  let tags = $state<string[]>(['t']), files = $state<File[]>([]), ask = $state(''), color = $state<string | null>('#e5484d'), day = $state<string | null>(null);
  let on = $state(false), box = $state(false), boxes = $state<string[]>([]), radio = $state('a'), pressed = $state(false), tab = $state('a'), group = $state<string[]>(['a']), folds = $state<string[]>([]), fold = $state(false);
  let one = $state<string | null>('a'), many = $state<string[]>([]), near = $state<string | null>(null), query = $state(''), look = $state(''), tree = $state<string[]>([]), dialog = $state(false), pop = $state(false), split = $state(false), selectOpen = $state(false), comboOpen = $state(false), side = $state(true), answers = $state({}), step = $state('q1');
  // Nothing at first: the component takes it from here, and the page still hears of it.
  let late = $state(undefined as unknown as string), lateTags = $state(undefined as unknown as string[]), lateNative = $state(undefined as unknown as string);
  // Refuses everything past three letters.
  let short = $state('ab');
  let extra = $state('');
  let shape = $state(''), say = $state(''), place = $state<string[]>([]), rows = $state([{ value: 'a', label: 'Row one' }, { value: 'b', label: 'Row two' }]);

  const held = $derived({ shape, say, place, rows: rows.map((row) => row.value).join(''), text, area, secret, shown, find, native, count, code, stars, level, tags, files: files.length, ask, color, day, on, box, boxes, radio, pressed, tab, group, folds, fold, one, many, near, query, look, tree, dialog, pop, split, selectOpen, comboOpen, side, answers, step, late, lateTags, lateNative, short });
  const set = () => {
    shape = '123'; say = 'said'; place = ['b']; rows = [...rows].reverse(); text = 'two'; area = 'area'; native = 'b'; count = 7; stars = 3; level = 40; tags = ['x', 'y']; on = true; box = true; boxes = ['b']; radio = 'b'; pressed = true; tab = 'b'; group = ['b']; folds = ['a']; fold = true; one = 'b'; near = 'b'; day = '2027-01-11'; side = false;
  };
</script>

<svelte:window onhashchange={set} />
<main id="bind" style="display: grid; gap: 16px; max-width: 520px; padding: 16px">
  <Button onPress={set}>Set all</Button>
  <Input aria-label="Text" bind:value={text} placeholder={extra} />
  <Input aria-label="Late" bind:value={late} />
  <Input aria-label="Short" bind:value={() => short, (next) => { if (next.length <= 3) short = next; }} />
  <Input aria-label="Hint" bind:value={extra} />
  <Input aria-label="Alone" placeholder={extra} />
  <Textarea aria-label="Area" bind:value={area} />
  <PasswordInput aria-label="Secret" bind:value={secret} bind:visible={shown} />
  <SearchInput aria-label="Find" bind:value={find} />
  <NativeSelect aria-label="Native" {items} bind:value={native} />
  <form id="late-form"><NativeSelect aria-label="Late native" {items} defaultValue="a" bind:value={lateNative} /><TagsInput aria-label="Late tags" bind:value={lateTags} /><Button type="reset">Reset</Button></form>
  <NumberInput aria-label="Count" bind:value={count} />
  <OtpInput aria-label="Code" length={4} bind:value={code} />
  <Rating aria-label="Stars" bind:value={stars} />
  <Slider aria-label="Level" bind:value={level} />
  <TagsInput aria-label="Tags" bind:value={tags} />
  <FileUpload aria-label="Files" multiple variant="button" bind:value={files} />
  <PromptInput label="Ask" bind:value={ask} />
  <ColorPicker aria-label="Color" clearable bind:value={color} />
  <DatePicker aria-label="Day" bind:value={day} />
  <Switch label="On" bind:checked={on} />
  <Checkbox label="Box" bind:checked={box} />
  <CheckboxGroup label="Boxes" {items} bind:value={boxes} />
  <RadioGroup label="Radio" {items} bind:value={radio} />
  <Toggle bind:pressed>Pressed</Toggle>
  <Tabs label="Tab" {items} bind:value={tab} />
  <ToggleGroup label="Group" {items} bind:value={group} />
  <Accordion bind:value={folds}><AccordionItem value="a" label="Fold one">In it</AccordionItem></Accordion>
  <Collapsible label="Fold" bind:open={fold}>Inside</Collapsible>
  <Select aria-label="One" {items} bind:value={one} bind:open={selectOpen} />
  <Select aria-label="Many" multiple {items} bind:value={many} />
  <Combobox aria-label="Near" {items} bind:value={near} bind:query={look} bind:open={comboOpen} />
  <Command label="Do" {items} bind:query />
  <TreeView label="Tree" {items} bind:value={tree} />
  <Questionnaire questions={[{ name: 'q1', title: 'First', choices: items }, { name: 'q2', title: 'Second', choices: items }]} bind:value={answers} bind:step />
  <Dialog title="Window" bind:open={dialog}>{#snippet trigger(props)}<Button {...props}>Open window</Button>{/snippet}Text</Dialog>
  <Popover title="Bubble" bind:open={pop}>{#snippet trigger(props)}<Button {...props}>Open bubble</Button>{/snippet}Text</Popover>
  <SplitButton {items} bind:open={split}>Save</SplitButton>
  <div style="height: 200px"><Sidebar label="Side" items={nav} collapse="icon" bind:open={side}>Page</Sidebar></div>
  <MaskedInput aria-label="Shape" mask="00-0" bind:value={shape} />
  <Mention aria-label="Say" {items} bind:value={say} />
  <TreeSelect aria-label="Place" {items} bind:value={place} />
  <SortableList label="Rows" bind:items={rows} />
</main>
<output id="held" hidden>{JSON.stringify(held)}</output>
