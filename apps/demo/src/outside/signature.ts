/** A signature drawn by hand or typed as a name, as one object for a Field. Nothing here knows a framework. */
import SignaturePad from 'signature_pad';

const INK = '#111827';
/** The width the lines are measured at. */
const WIDTH = 600;

export interface SignatureState {
  /** The typed name. Empty once somebody draws. */
  readonly name: string;
  readonly strokes: number;
  /** The `src` of what covers the pad: a typed name, or the signature the form started with. */
  readonly image: string;
  /** What is there, in words. */
  readonly text: string;
}
export const EMPTY: SignatureState = { name: '', strokes: 0, image: '', text: 'Nothing signed yet.' };

/** As the `src` of an image, where the script a stored SVG may carry does not run. Never put the SVG itself in the page. */
export const signatureImage = (svg: string): string => (svg === '' ? '' : `data:image/svg+xml,${encodeURIComponent(svg)}`);

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
/** A typed name as a signature, in the handwriting of the device. */
const written = (name: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200"><text x="300" y="120" text-anchor="middle" font-family="cursive" font-size="${Math.min(72, Math.round(900 / name.length))}" fill="${INK}">${name.replace(/[&<>]/g, (one) => ENTITIES[one]!)}</text></svg>`;

export interface SignatureOptions {
  /** The box of the whole control, with the field for the name in it. */
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The SVG it starts with. */
  value?: string;
  /** How wide the line is, in px on a pad of 600 px. */
  line?: number;
  onState(state: SignatureState): void;
  /** Runs after each stroke, undo, clear and typed letter. */
  onChange(): void;
}

export function createSignature({ el, canvas, value = '', line = 3, onState, onChange }: SignatureOptions) {
  const pad = new SignaturePad(canvas, { penColor: INK });
  let stored = value;
  let name = '';
  let width = 0;

  const show = () => {
    const strokes = pad.toData().length;
    const text = strokes ? `Drawn, ${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}.` : name ? `Typed: ${name}.` : stored ? 'Signed.' : EMPTY.text;
    onState({ name, strokes, image: strokes ? '' : signatureImage(stored), text });
  };
  const changed = () => (show(), onChange());

  // A canvas that changes its size loses what is on it. The strokes are drawn again, as large as the pad now is.
  const size = new ResizeObserver(() => {
    const now = canvas.clientWidth;
    if (now === 0 || now === width) return;
    const by = width ? now / width : 1;
    width = now;
    const ratio = Math.max(devicePixelRatio, 1);
    canvas.width = now * ratio;
    canvas.height = canvas.clientHeight * ratio;
    canvas.getContext('2d')!.scale(ratio, ratio);
    const unit = (line * now) / WIDTH;
    Object.assign(pad, { minWidth: unit / 2, maxWidth: unit * 1.5, dotSize: unit * 1.5 });
    pad.fromData(pad.toData().map((stroke) => ({ ...stroke, minWidth: stroke.minWidth * by, maxWidth: stroke.maxWidth * by, dotSize: stroke.dotSize * by, points: stroke.points.map((at) => ({ ...at, x: at.x * by, y: at.y * by })) })));
  });
  size.observe(canvas);
  pad.addEventListener('beginStroke', () => {
    if (!stored) return;
    stored = name = '';
    show();
  });
  pad.addEventListener('endStroke', changed);
  show();

  const write = (svg: string) => {
    pad.clear();
    stored = svg;
    name = '';
    show();
  };
  return {
    el,
    /** SVG text. Empty while nothing is signed. */
    read: () => (pad.isEmpty() ? stored : pad.toSVG()),
    write,
    setDisabled: (disabled: boolean) => (disabled ? pad.off() : pad.on()),
    focus: () => el.querySelector('input')?.focus(),
    /** The name is a signature like the drawn one, for whoever cannot or does not want to draw. */
    type(text: string) {
      pad.clear();
      name = text;
      stored = text.trim() ? written(text.trim()) : '';
      changed();
    },
    undo() {
      pad.fromData(pad.toData().slice(0, -1));
      changed();
    },
    clear() {
      write('');
      onChange();
    },
    destroy() {
      size.disconnect();
      pad.off();
    },
  };
}
export type Signature = ReturnType<typeof createSignature>;
