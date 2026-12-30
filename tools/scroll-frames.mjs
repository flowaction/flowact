// Frame recording for the 4x CPU scroll gate. A rAF gap also waits on the GPU process. Under parallel Chrome
// load, a GPU process task once blocked off-CPU for 99 ms while the page's main thread worked 11 ms
// of a 100 ms gap. So each gap over 50 ms is attributed with the page's own long-task and
// long-animation-frame entries. A gap is the page's when a long task overlaps it or its frames did
// over 50 ms of script and rendering work. Anything else is a host stall.
//
// The page's first wheel scroll also runs a one-time Chrome step before its first hover update: 9 to
// 11 ms off-CPU at 1x while every renderer, GPU, and browser thread is idle. Chrome's 4x throttle
// spins the main thread (its CPU time is 4x too), so at 4x that wait turns into 12 to 36 ms inside
// one task, and under load it alone took that task past 50 ms. None of our script runs in it, so
// recording starts after one wheel step down and back.

/** Scrolls one wheel step down and back at (`x`, `y`), then records rAF timestamps, long tasks, and long animation frames in `page`. */
export async function watchFrames(page, x, y) {
	await page.mouse.move(x, y);
	await page.mouse.wheel(0, 400);
	await page.waitForTimeout(100);
	await page.mouse.wheel(0, -400);
	await page.waitForTimeout(300);
	return page.evaluate(() => {
		const w = (window.__frames = { frames: [], long: [], loaf: [], on: true });
		new PerformanceObserver((l) => {
			for (const e of l.getEntries()) w.long.push({ start: e.startTime, end: e.startTime + e.duration });
		}).observe({ type: 'longtask' });
		new PerformanceObserver((l) => {
			for (const e of l.getEntries()) {
				const end = e.startTime + e.duration;
				const scripts = e.scripts.reduce((n, s) => n + s.duration, 0);
				w.loaf.push({ start: e.startTime, end, work: scripts + (e.renderStart ? end - e.renderStart : 0) });
			}
		}).observe({ type: 'long-animation-frame' });
		const tick = (ts) => {
			w.frames.push(ts);
			if (w.on) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
}

/** Stops recording and returns what `frameVerdict` needs. */
export function stopFrames(page) {
	return page.evaluate(() => {
		window.__frames.on = false;
		return window.__frames;
	});
}

/**
 * Splits rAF gaps over `budgetMs` into the page's (`ours`) and host stalls (`stalls`).
 * @param {{ frames: number[], long: {start: number, end: number}[], loaf: {start: number, end: number, work: number}[] }} rec
 */
export function frameVerdict({ frames, long, loaf }, budgetMs = 50) {
	const gaps = frames.slice(1).map((f, i) => ({ start: frames[i], end: f, ms: f - frames[i] }));
	const sorted = gaps.map((g) => g.ms).sort((a, b) => a - b);
	const overlaps = (g) => (e) => e.start < g.end && e.end > g.start;
	const ours = [], stalls = [];
	for (const g of gaps.filter((g) => g.ms > budgetMs)) {
		const work = loaf.filter(overlaps(g)).reduce((n, e) => n + e.work, 0);
		(long.some(overlaps(g)) || work > budgetMs ? ours : stalls).push({ ms: +g.ms.toFixed(1), work: +work.toFixed(1) });
	}
	return { frames: frames.length, p95: sorted[Math.floor(sorted.length * 0.95)], max: sorted[sorted.length - 1], longTasks: long.length, ours, stalls };
}
