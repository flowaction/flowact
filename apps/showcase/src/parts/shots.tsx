import Link from 'next/link';

export interface Shot { readonly id: string; readonly name: string; readonly text: string; readonly href: string }

/** Small pictures of what runs behind them. `tools/thumbs.mjs` takes them, light and dark. */
export function Shots({ of, from }: { of: readonly Shot[]; from: 'blocks' | 'parts' }) {
  return (
    <ul className="shots">
      {of.map(({ id, name, text, href }) => (
        <li key={id}>
          <span className="shot">{['', '-dark'].map((mode) => <img key={mode} className={mode ? 'on-dark' : 'on-light'} src={`/thumbs/${from}/${id}${mode}.webp`} alt="" width={416} height={260} loading="lazy" decoding="async" />)}</span>
          <Link href={href} title={text}>{name}</Link>
        </li>
      ))}
    </ul>
  );
}
