import { Opener } from '../../../parts/opener.tsx';

export const metadata = { title: 'Open a file', description: 'Open a Microsoft Project, iCalendar, or Excel file as a Gantt chart, a calendar, or a grid. The file stays in your browser.', alternates: { canonical: '/open' } };
export default function Page() {
  return (
    <div className="page is-wide">
      <h1>Drop your own file here</h1>
      <p className="lead">A plan becomes a Gantt chart, a calendar file becomes a calendar, a spreadsheet becomes a grid. Change something and save it again.</p>
      <Opener />
    </div>
  );
}
