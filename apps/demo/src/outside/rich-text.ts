/** A rich text editor as one object that a Field and a Grid cell can both use. Nothing here knows a framework. */
import { Editor, getSchema, type Extensions } from '@tiptap/core';
import { DOMParser } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import { safeNodes } from './safe-html.ts';

/** The buttons, in order. The icons are Lucide's (ISC). */
// Source: lucide-static@1.94.0 icons/{bold,italic,heading,list,list-ordered,text-quote}.svg (ISC)
export const TOOLS = [
  { name: 'bold', label: 'Bold', icon: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8' },
  { name: 'italic', label: 'Italic', icon: 'M19 4h-9M14 20H5M15 4 9 20' },
  { name: 'heading', label: 'Heading', icon: 'M6 12h12M6 20V4M18 20V4' },
  { name: 'bulletList', label: 'Bulleted list', icon: 'M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13' },
  { name: 'orderedList', label: 'Numbered list', icon: 'M11 5h10M11 12h10M11 19h10M4 4h1v5M4 9h2M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02' },
  { name: 'blockquote', label: 'Quote', icon: 'M17 5H3M21 12H8M21 19H8M3 12v7' },
] as const;
export type ToolName = (typeof TOOLS)[number]['name'];

const extensions: Extensions = [StarterKit.configure({ heading: { levels: [3] }, link: { openOnClick: false }, trailingNode: false })];
const schema = getSchema(extensions);
/** What is stored is not trusted, and is read as nodes: the editor's own way takes a text, which Trusted Types block. */
const parse = (html: string) => DOMParser.fromSchema(schema).parse(safeNodes(html)).toJSON() as object;

export interface RichTextOptions {
  /** The box of the whole control. */
  el: HTMLElement;
  /** Where the text goes, inside `el`. */
  text: HTMLElement;
  /** The HTML it starts with. */
  value: string;
  /** Takes the new text after every change. */
  onChange(html: string): void;
  /** Which buttons are pressed, after every change of the text or the selection. */
  onPressed(pressed: readonly ToolName[]): void;
}

export function createRichText({ el, text, value, onChange, onPressed }: RichTextOptions) {
  /** An editor without text is an empty field, not `<p></p>`. */
  const read = () => (editor.isEmpty ? '' : editor.getHTML());
  const editor = new Editor({
    element: text,
    extensions,
    content: parse(value),
    // Its <style> element would need a nonce. The rules are in rich-text.css.
    injectCSS: false,
    editorProps: {
      attributes: { 'aria-multiline': 'true' },
      // Tab leaves the text, so nobody is caught in it, and Ctrl or Cmd with Enter belongs to the page around it.
      handleDOMEvents: { keydown: (_view, event) => event.key === 'Tab' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) },
    },
    onUpdate: () => onChange(read()),
    onTransaction: ({ editor }) => onPressed(TOOLS.map((tool) => tool.name).filter((name) => editor.isActive(name))),
  });
  // The caret starts behind the text, also behind the letter that opened a Grid cell.
  editor.commands.setTextSelection(editor.state.doc.content.size);
  let given: readonly string[] = [];
  return {
    el,
    read,
    write: (html: string) => void editor.commands.setContent(parse(html), { emitUpdate: false }),
    setDisabled: (disabled: boolean) => editor.setEditable(!disabled, false),
    focus: () => editor.view.focus(),
    /** The name and the states a Grid gives its cell editor. */
    aria(attributes: Readonly<Record<string, string>>) {
      for (const name of given) editor.view.dom.removeAttribute(name);
      for (const [name, text] of Object.entries(attributes)) editor.view.dom.setAttribute(name, text);
      given = Object.keys(attributes);
    },
    destroy: () => editor.destroy(),
    /** What a button does. Focus goes back to the text, where the selection is. */
    press(name: ToolName) {
      editor.view.focus();
      const change = editor.chain();
      if (name === 'bold') change.toggleBold().run();
      else if (name === 'italic') change.toggleItalic().run();
      else if (name === 'heading') change.toggleHeading({ level: 3 }).run();
      else if (name === 'bulletList') change.toggleBulletList().run();
      else if (name === 'orderedList') change.toggleOrderedList().run();
      else change.toggleBlockquote().run();
    },
  };
}
export type RichText = ReturnType<typeof createRichText>;

/** In a Grid cell, Enter starts a paragraph and Tab goes from the text to the buttons. Ctrl or Cmd with Enter saves, and Escape gives the old text back. */
export function ownsKey(event: KeyboardEvent): boolean {
  const inText = (event.target as Element).closest('[role="textbox"]') !== null;
  if (event.key === 'Enter') return !(event.ctrlKey || event.metaKey);
  return event.key === 'Tab' && inText !== event.shiftKey;
}

/** The words of a stored text in one line, for a cell that shows it. */
export function plainText(html: unknown): string {
  const nodes = safeNodes(String(html ?? ''));
  for (const block of nodes.querySelectorAll('p,li,h3,br')) block.after(' ');
  return (nodes.textContent ?? '').replace(/\s+/g, ' ').trim();
}
