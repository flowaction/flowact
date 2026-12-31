/** A small model of a kind of block, drawn from the marks in `kinds.ts` in the colors of the page. */
export function Mini({ of }: { of: string }) {
  return (
    <svg className="mini" viewBox="0 0 160 100" aria-hidden="true">
      {of.split(';').map((mark, i) => {
        const paint = mark[0]!, rest = mark.slice(2);
        if (paint < 'a') return <path key={i} className={`mini-line is-${paint.toLowerCase()}`} d={rest} />;
        const [x, y, width, height, round = 1] = rest.split(' ').map(Number);
        return <rect key={i} className={`is-${paint}`} x={x} y={y} width={width} height={height} rx={round} />;
      })}
    </svg>
  );
}
