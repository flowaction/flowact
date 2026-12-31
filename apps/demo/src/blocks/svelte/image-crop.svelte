<!-- Cut a picture to the shape it is for: move it, bring it closer, and see it in its place. -->
<script lang="ts">
  import {
    Button,
    Column,
    Columns,
    Slider,
    Stack,
    Text,
    ToggleGroup,
  } from '@flowact/ui-svelte';

  const SHAPES = [
    { value: 'round', label: 'Person' },
    { value: 'wide', label: 'Header' },
  ];
  const PICTURE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#a9d3e8"/><circle cx="310" cy="70" r="34" fill="#ffe08a"/><path d="M0 220 120 120 230 220 300 160 400 230V300H0Z" fill="#5f9a74"/><path d="M130 250V170l60-44 60 44v80Z" fill="#fff"/><path d="M175 250v-50h30v50" fill="#7b5a3c"/></svg>')}")`;
  const START = { x: 48, y: 65, zoom: 1.6 };

  let shape = $state('round');
  let at = $state.raw(START);
  let kept = $state.raw(START);
  let from: { x: number; y: number } | undefined = undefined;
  const ratio = $derived(shape === 'round' ? '1' : '3 / 1');
  const picture = ({ x, y, zoom }: typeof START) => ({
    backgroundImage: PICTURE,
    backgroundSize: `${zoom * (shape === 'round' ? 134 : 100)}%`,
    backgroundPosition: `${x}% ${y}%`,
    backgroundRepeat: 'no-repeat',
  });
  const hold = (is: number) => Math.min(100, Math.max(0, is));
</script>

<Columns columns={{ base: 1, sm: 2 }} gap={5}>
  <Column>
    <Stack gap={4}>
      <div
        onpointerdown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          from = { x: event.clientX, y: event.clientY };
        }}
        onpointermove={(event) => {
          if (!from) return;
          const { x, y } = from;
          from = { x: event.clientX, y: event.clientY };
          at = {
            ...at,
            x: hold(at.x - (event.clientX - x) / 2),
            y: hold(at.y - (event.clientY - y) / 2),
          };
        }}
        onpointerup={() => {
          from = undefined;
        }}
        role="img"
        aria-label="The part that stays"
        style="background-image: {PICTURE}; background-size: {at.zoom *
          (shape === 'round'
            ? 134
            : 100)}%; background-position: {at.x}% {at.y}%; background-repeat: no-repeat; aspect-ratio: {ratio}; max-inline-size: {shape ===
        'round'
          ? 260
          : 'none'}; margin-inline: auto; inline-size: 100%; border-radius: {shape ===
        'round'
          ? '50%'
          : 8}; border: 1px solid var(--fs-border); touch-action: none; cursor: grab"
      ></div>
      <Text size="sm" tone="muted" style="text-align: center">
        Drag the picture, or use the sliders.
      </Text>
    </Stack>
  </Column>
  <Column>
    <Stack gap={4}>
      <Stack align="start">
        <ToggleGroup
          label="What for"
          items={SHAPES}
          value={[shape]}
          onChange={([next]) => {
            if (next) shape = next;
          }}
          variant="segmented"
          emptiable={false}
        />
      </Stack>
      <Stack gap={1}>
        <Text size="sm">Closer</Text>
        <Slider
          aria-label="Closer"
          min={1.2}
          max={3}
          step={0.1}
          value={at.zoom}
          onChange={(zoom) => {
            at = { ...at, zoom };
          }}
        />
      </Stack>
      <Stack gap={1}>
        <Text size="sm">Left and right</Text>
        <Slider
          aria-label="Left and right"
          value={Math.round(at.x)}
          onChange={(x) => {
            at = { ...at, x };
          }}
        />
      </Stack>
      <Stack gap={1}>
        <Text size="sm">Up and down</Text>
        <Slider
          aria-label="Up and down"
          value={Math.round(at.y)}
          onChange={(y) => {
            at = { ...at, y };
          }}
        />
      </Stack>
      <Stack direction="row" gap={2} align="center" justify="end">
        <Text role="status" size="sm" tone="muted" style="margin-inline-end: auto">
          {at === kept ? 'Kept' : 'Not kept yet'}
        </Text>
        <Button
          variant="ghost"
          disabled={at === kept}
          onPress={() => {
            at = kept;
          }}
        >
          Undo
        </Button>
        <Button
          variant="primary"
          disabled={at === kept}
          onPress={() => {
            kept = at;
          }}
        >
          Keep it
        </Button>
      </Stack>
    </Stack>
  </Column>
</Columns>
