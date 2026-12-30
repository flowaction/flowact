import { codeOf, SCREENS, type ScreenName } from '../../../../screens.ts';
import { sourceOf } from '../../../../source-text.ts';

/** The files of a screen as text, written when the site is built and asked for only when a reader opens one. */
export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => (Object.keys(SCREENS) as ScreenName[]).flatMap((screen) => codeOf(screen).map(({ value }) => ({ screen, code: value })));
export const GET = async (_request: Request, { params }: { params: Promise<{ screen: string; code: string }> }) => {
  const { screen, code } = await params;
  return sourceOf(`../${codeOf(screen as ScreenName).find((one) => one.value === code)!.file}`);
};
