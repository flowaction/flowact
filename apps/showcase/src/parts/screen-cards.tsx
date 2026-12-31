import Image from 'next/image';
import Link from 'next/link';
import { SCREENS, type ScreenName } from '../screens.ts';

/** The example screens as pictures, each in the look it opens in. `tools/pictures.mjs` takes them. */
export function ScreenCards({ names, even }: { names: readonly ScreenName[]; even?: boolean }) {
  return (
    <ul className={even ? 'cards is-even' : 'cards'}>
      {names.map((name) => {
        const { title, text, views } = SCREENS[name];
        return (
          <li key={name}>
            <Image src={`/screens/${name}.jpg`} alt="" width={1280} height={800} />
            <h3><Link href={`/screens/${name}`}>{title}</Link></h3>
            <p>{text}</p>
            <p className="cards-of">{views.length ? views.join(', ') : 'Basic components alone'}</p>
          </li>
        );
      })}
    </ul>
  );
}
