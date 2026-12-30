/**
 * Gauge plot, vanilla: one sprint's completion, 72 of 0 to 100 percent, on a 220-degree arc with round ends. `?dir=rtl`
 * mirrors the plot. `window.plot` is the plot, `window.gauge` the factory and `window.options` the page's gauge options,
 * for the tests to call setters with.
 */
import { createPlot, gauge, type GaugeOptions } from '@flowact/chart';

const options: GaugeOptions = {
  value: 72,
  min: 0,
  max: 100,
  startAngle: -110,
  endAngle: 110,
  innerRadius: '75%',
  cornerRadius: '50%',
  label: 'Sprint completion',
  format: (v) => `${v}%`,
};

const root = document.getElementById('root') as HTMLElement;
if (new URLSearchParams(location.search).get('dir') === 'rtl') root.dir = 'rtl';
performance.mark('fs:render-start');
const plot = createPlot(root, { label: 'Sprint 14', series: [gauge(options)] });
performance.mark('fs:first-render');
Object.assign(window, { plot, gauge, options });
