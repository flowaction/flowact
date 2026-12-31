import { ScreenCards } from '../../../parts/screen-cards.tsx';
import { SCREEN_COUNT, SCREEN_GROUPS } from '../../../screens.ts';

export const metadata = { title: 'Templates', description: `${SCREEN_COUNT} whole screens to start an app from: plans, desks, shops, and forms. Use one, change its look, and take its code.`, alternates: { canonical: '/screens' } };
export default function Page() {
  return (
    <div className="page">
      <h1>{SCREEN_COUNT} templates to start from</h1>
      <p className="lead">Forms, plans, desks, and shops. Open one, use it, change its look, and take its code. The data is in your browser and nothing is saved.</p>
      <div className="ask"><nav aria-label="Kinds of templates">{SCREEN_GROUPS.map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}</nav></div>
      {SCREEN_GROUPS.map(({ id, title, text, names }) => (
        <section key={id} id={id} className="asked set">
          <h2>{title}</h2>
          <p className="band-say">{text}</p>
          <ScreenCards names={names} even />
        </section>
      ))}
    </div>
  );
}
