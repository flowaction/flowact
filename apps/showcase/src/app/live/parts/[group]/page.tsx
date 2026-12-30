import '../../../../../../demo/src/ui-gallery.css';
import '../../[screen]/live.css';
import { PART_GROUPS } from '../../../../screens.ts';
import { Group } from './group.tsx';

type Props = { params: Promise<{ group: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => PART_GROUPS.map(([group]) => ({ group }));
export const metadata = { title: 'Components', robots: { index: false } };

export default async function Page({ params }: Props) {
  return <Group name={(await params).group} />;
}
