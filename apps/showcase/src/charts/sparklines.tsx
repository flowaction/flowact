import { sparkline, type SparklineOptions } from '@flowact/chart';

const rows: { name: string; now: string; change: string; days: number[]; options: SparklineOptions }[] = [
  { name: 'Orders', now: '1,284', change: 'up 12%', days: [12, 15, 9, 22, 18, 25, 30, 27, 33], options: { area: true } },
  { name: 'Visits', now: '48,120', change: 'up 4%', days: [30, 28, 34, 31, 36, 33, 38, 37, 40], options: {} },
  { name: 'Returns', now: '61', change: 'down 9%', days: [9, 8, 9, 7, 8, 6, 6, 5, 5], options: { shape: 'bar' } },
  { name: 'Balance', now: '+320', change: 'up again', days: [3, -2, 5, -4, 1, 2, 6, -1, 4], options: { shape: 'bar' } },
  { name: 'Wait, minutes', now: '3.2', change: 'down 18%', days: [9, 8, 8, 6, 7, 5, 4, 4, 3], options: { area: true } },
];

export default function Sparklines() {
  return (
    <table className="spark">
      <caption>Five numbers of a shop, with their last nine days</caption>
      <tbody>
        {rows.map((row) => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            <td><strong>{row.now}</strong></td>
            <td ref={(cell) => void (cell && !cell.firstChild && sparkline(cell, row.days, { width: 190, height: 34, ...row.options }))} />
            <td>{row.change}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
