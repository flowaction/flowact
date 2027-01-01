import { connectControl, Prose, Toggle, Toolbar, type ConnectedControl } from '@flowact/ui-react';
import { useEffect, useRef, useState } from 'react';
import { createRichText, TOOLS, type RichText as Editor, type ToolName } from './rich-text.ts';
import './rich-text.css';

interface Props {
  /** The HTML it starts with. */
  value?: string;
  /** Takes each new text, in a Grid cell. Without it the editor belongs to the Field around it. */
  onChange?: (html: string) => void;
  /** What a Grid gives its cell editor. */
  aria?: Readonly<Record<string, string>>;
}

export function RichText({ value = '', onChange, aria }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor>(undefined);
  const first = useRef({ value, onChange });
  const [pressed, setPressed] = useState<readonly ToolName[]>([]);
  const [disabled, setDisabled] = useState(false);
  useEffect(() => {
    const { value, onChange } = first.current;
    let field: ConnectedControl | undefined;
    const made = createRichText({
      el: box.current!,
      text: text.current!,
      value,
      onChange: (html) => (onChange ? onChange(html) : field?.changed()),
      onPressed: setPressed,
    });
    editor.current = made;
    if (!onChange) field = connectControl({ ...made, setDisabled: (off) => (made.setDisabled(off), setDisabled(off)) });
    return () => {
      field?.destroy();
      made.destroy();
    };
  }, []);
  useEffect(() => {
    if (aria) editor.current?.aria(aria);
  }, [aria]);
  return (
    <div className="fs-field rich-text" ref={box}>
      <Prose ref={text} />
      <Toolbar label="Text format" variant="plain" disabled={disabled}>
        {TOOLS.map((tool) => (
          <Toggle key={tool.name} size="sm" label={tool.label} pressed={pressed.includes(tool.name)} onChange={() => editor.current?.press(tool.name)}>
            <svg className="fs-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={tool.icon} /></svg>
          </Toggle>
        ))}
      </Toolbar>
    </div>
  );
}
