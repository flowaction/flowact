/** Cut a picture to the shape it is for: move it, bring it closer, and see it in its place. */
import { Button, Column, Columns, Slider, Stack, Text, ToggleGroup } from '@flowact/ui-react';
import { useRef, useState } from 'react';

const SHAPES = [{ value: 'round', label: 'Person' }, { value: 'wide', label: 'Header' }];
const PICTURE = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#a9d3e8"/><circle cx="310" cy="70" r="34" fill="#ffe08a"/><path d="M0 220 120 120 230 220 300 160 400 230V300H0Z" fill="#5f9a74"/><path d="M130 250V170l60-44 60 44v80Z" fill="#fff"/><path d="M175 250v-50h30v50" fill="#7b5a3c"/></svg>')}")`;

const START = { x: 48, y: 65, zoom: 1.6 };

export default function ImageCrop() {
  const [shape, setShape] = useState('round');
  const [at, setAt] = useState(START);
  const [kept, setKept] = useState(START);
  const from = useRef<{ x: number; y: number }>(undefined);
  const ratio = shape === 'round' ? '1' : '3 / 1';
  const picture = ({ x, y, zoom }: typeof START) => ({ backgroundImage: PICTURE, backgroundSize: `${zoom * (shape === 'round' ? 134 : 100)}%`, backgroundPosition: `${x}% ${y}%`, backgroundRepeat: 'no-repeat' });
  const hold = (is: number) => Math.min(100, Math.max(0, is));
  return (
    <Columns columns={{ base: 1, sm: 2 }} gap={5}>
      <Column><Stack gap={4}>
        <div onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); from.current = { x: event.clientX, y: event.clientY }; }} onPointerMove={(event) => { if (!from.current) return; const { x, y } = from.current; from.current = { x: event.clientX, y: event.clientY }; setAt({ ...at, x: hold(at.x - (event.clientX - x) / 2), y: hold(at.y - (event.clientY - y) / 2) }); }} onPointerUp={() => { from.current = undefined; }} role="img" aria-label="The part that stays" style={{ ...picture(at), aspectRatio: ratio, maxInlineSize: shape === 'round' ? 260 : 'none', marginInline: 'auto', inlineSize: '100%', borderRadius: shape === 'round' ? '50%' : 8, border: '1px solid var(--fs-border)', touchAction: 'none', cursor: 'grab' }} />
        <Text size="sm" tone="muted" style={{ textAlign: 'center' }}>Drag the picture, or use the sliders.</Text>
      </Stack></Column>
      <Column><Stack gap={4}>
        <Stack align="start"><ToggleGroup label="What for" items={SHAPES} value={[shape]} onChange={([next]) => next && setShape(next)} variant="segmented" emptiable={false} /></Stack>
        <Stack gap={1}><Text size="sm">Closer</Text><Slider aria-label="Closer" min={1.2} max={3} step={0.1} value={at.zoom} onChange={(zoom) => setAt({ ...at, zoom })} /></Stack>
        <Stack gap={1}><Text size="sm">Left and right</Text><Slider aria-label="Left and right" value={Math.round(at.x)} onChange={(x) => setAt({ ...at, x })} /></Stack>
        <Stack gap={1}><Text size="sm">Up and down</Text><Slider aria-label="Up and down" value={Math.round(at.y)} onChange={(y) => setAt({ ...at, y })} /></Stack>
        <Stack direction="row" gap={2} align="center" justify="end"><Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{at === kept ? 'Kept' : 'Not kept yet'}</Text><Button variant="ghost" disabled={at === kept} onPress={() => setAt(kept)}>Undo</Button><Button variant="primary" disabled={at === kept} onPress={() => setKept(at)}>Keep it</Button></Stack>
      </Stack></Column>
    </Columns>
  );
}
