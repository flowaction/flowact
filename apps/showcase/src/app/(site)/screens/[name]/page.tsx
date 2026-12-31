import Link from 'next/link';
import { ScreenView } from '../../../../parts/screen-view.tsx';
import { SCREEN_GROUPS, SCREENS, type ScreenName } from '../../../../screens.ts';

type Props = { params: Promise<{ name: string }> };
const NAMES = SCREEN_GROUPS.flatMap(({ names }) => names);
export const dynamicParams = false;
export const generateStaticParams = () => NAMES.map((name) => ({ name }));
export const generateMetadata = async ({ params }: Props) => {
  const { name } = await params;
  const { title, text } = SCREENS[name as ScreenName];
  return { title, description: `${text} A template to try and to copy.`, alternates: { canonical: `/screens/${name}` } };
};

export default async function Page({ params }: Props) {
  const name = (await params).name as ScreenName;
  const next = NAMES[(NAMES.indexOf(name) + 1) % NAMES.length]!;
  return (
    <div className="page is-wide">
      <p className="back"><Link href="/screens">All templates</Link> <Link href={`/screens/${next}`}>Next: {SCREENS[next].title}</Link></p>
      <h1>{SCREENS[name].title}</h1>
      <p className="lead">{SCREENS[name].text}</p>
      <ScreenView key={name} name={name} />
    </div>
  );
}
