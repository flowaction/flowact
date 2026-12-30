import { ScreenCards } from '../../../parts/screen-cards.tsx';
import { SCREENS } from '../../../screens.ts';

export const metadata = { title: 'Screens' };
export default function Page() {
  return (
    <div className="page">
      <h1>{Object.keys(SCREENS).length} screens to start from</h1>
      <p className="lead">Each one runs. Open it, use it, change its look, and take its code. The data is in your browser and nothing is saved.</p>
      <ScreenCards />
    </div>
  );
}
