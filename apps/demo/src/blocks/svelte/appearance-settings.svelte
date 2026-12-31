<!-- Light or dark, the colour, and how tight it stands, tried on a small page at once. -->
<script lang="ts">
  import {
    Column,
    Columns,
    RadioGroup,
    Stack,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const MODES = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  const COLORS = [
    { value: '#1d4ed8', label: 'Blue' },
    { value: '#15803d', label: 'Green' },
    { value: '#b4235a', label: 'Red' },
  ];
  const SIZES = [
    { value: 'sm', label: 'Tight' },
    { value: 'md', label: 'Usual' },
  ];

  let mode = $state('light');
  let color = $state('#1d4ed8');
  let size = $state<'sm' | 'md'>('md');
  const dark = $derived(mode === 'dark');
</script>

<Columns columns={{ base: 1, md: 2 }} gap={5}>
  <Column>
    <Stack gap={4}>
      <RadioGroup
        label="Colours"
        items={MODES}
        value={mode}
        onChange={(next: string) => {
          mode = next;
        }}
        orientation="horizontal"
      />
      <Stack gap={2}>
        <Text weight="medium">Main colour</Text>
        <Stack direction="row" gap={3} role="radiogroup" aria-label="Main colour">
          {#each COLORS as { value, label } (value)}
            <label
              style="display: flex; gap: 6px; align-items: center; cursor: pointer"
            >
              <input
                type="radio"
                name="main-colour"
                {value}
                checked={color === value}
                onchange={() => {
                  color = value;
                }}
                style="accent-color: {value}; inline-size: 18px; block-size: 18px"
              />
              {label}
            </label>
          {/each}
        </Stack>
      </Stack>
      <Stack gap={2} align="start">
        <Text weight="medium">How tight</Text>
        <ToggleGroup
          label="How tight"
          items={SIZES}
          value={[size]}
          onChange={([next]) => {
            if (next) size = next as 'sm';
          }}
          variant="segmented"
          emptiable={false}
        />
      </Stack>
    </Stack>
  </Column>
  <Column>
    <section
      aria-label="How it looks"
      data-theme={mode}
      style="color-scheme: {mode}; padding: {size === 'sm'
        ? 12
        : 20}px; border: 1px solid var(--fs-border); border-radius: 10px; background: {dark
        ? '#14181d'
        : '#ffffff'}; color: {dark ? '#e8edf2' : '#1c2329'}"
    >
      <div style="display: grid; gap: {size === 'sm' ? 8 : 14}px">
        <strong>Greenhouse retrofit</strong>
        {#each ['Install the glass', 'Connect the heating'] as name, i (name)}
          <div style="display: grid; gap: 5px">
            <span>{name}</span>
            <span
              style="block-size: 6px; border-radius: 3px; background: {dark
                ? '#2c343d'
                : '#e3e9ee'}"
            >
              <span
                style="display: block; block-size: 6px; border-radius: 3px; inline-size: {i
                  ? '35%'
                  : '70%'}; background: {color}"
              ></span>
            </span>
          </div>
        {/each}
        <span
          style="justify-self: start; padding: {size === 'sm'
            ? '4px 10px'
            : '8px 14px'}; border-radius: 6px; background: {color}; color: #fff; font-weight: 600"
        >
          New task
        </span>
      </div>
    </section>
  </Column>
</Columns>
