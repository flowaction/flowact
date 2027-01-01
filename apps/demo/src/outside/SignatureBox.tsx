import { Button, connectControl } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { createSignature, EMPTY, type Signature } from './signature.ts';
import './signature.css';

/** Goes in a Field. `value` is the SVG it starts with. */
export function SignatureBox({ value = '' }: { value?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const signature = useRef<Signature>(undefined);
  const first = useRef(value);
  const [state, setState] = useState(EMPTY);
  const [off, setOff] = useState(false);
  useEffect(() => {
    const made = createSignature({ el: el.current!, canvas: canvas.current!, value: first.current, onState: setState, onChange: () => field.changed() });
    const field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), setOff(off)) });
    signature.current = made;
    return () => {
      field.destroy();
      made.destroy();
    };
  }, []);
  return (
    <div className="signature" ref={el} data-off={off || undefined}>
      <div className="signature-pad">
        <canvas ref={canvas} role="img" aria-label="Box to draw in" />
        {state.image && <img src={state.image} alt="" />}
      </div>
      {/* `form` is empty, so it belongs to no form: what is sent is the signature. */}
      <input className="fs-field fs-input" role="textbox" form="" data-draft="" placeholder="Or type your name" autoComplete="name" maxLength={80} disabled={off} value={state.name} onChange={(event) => signature.current?.type(event.target.value)} />
      <div className="signature-row">
        <span role="status">{state.text}</span>
        <Button size="sm" disabled={off} aria-disabled={state.strokes === 0} onPress={() => signature.current?.undo()}>Undo stroke</Button>
        <Button size="sm" disabled={off} aria-disabled={state.text === EMPTY.text} onPress={() => signature.current?.clear()}>Clear</Button>
      </div>
      <p className="signature-law">This is a picture of a name. It is not an electronic signature in law and does not prove who signed.</p>
    </div>
  );
}
