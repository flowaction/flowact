import { notFound } from 'next/navigation';
import '../../../../../demo/src/ui-screens.css';
import './live.css';
import '../../../templates/templates.css';
import { SCREENS, type ScreenName } from '../../../screens.ts';
import { Live } from './live.tsx';

type Props = { params: Promise<{ screen: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(SCREENS).map((screen) => ({ screen }));
export const generateMetadata = async ({ params }: Props) => {
  const { screen } = await params;
  const { title, text } = SCREENS[screen as ScreenName];
  return { title, description: `${text} The template alone, without the site around it.`, alternates: { canonical: `/live/${screen}` }, robots: { index: false } };
};

export default async function Page({ params }: Props) {
  const { screen } = await params;
  if (!(screen in SCREENS)) notFound();
  return <Live name={screen as ScreenName} />;
}
