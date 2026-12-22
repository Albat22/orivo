import type { App } from '../app';

/** The browser's Back button undoes one step at a time — small window, ruler, card, lens, country — and only then leaves the site.
 *  Every step in adds a history entry numbered from the page's first one; steps taken back by hand remove theirs. */
export function backSteps(app: App) {
  const at = (): number => history.state?.orivo ?? 0, mark = (n: number) => history.replaceState({ orivo: n, run }, '', location.href);
  let run: number = history.state?.run ?? Date.now(), floor = Math.max(0, app.depth - at()), popping = false, queued = false;
  if (history.state?.orivo === undefined) mark(0);
  const sync = () => {
    queued = false; if (popping) return;
    floor = Math.min(floor, app.depth);
    const n = at(), want = app.depth - floor;
    if (want < n) { popping = true; history.go(want - n); setTimeout(() => (popping = false), 1500); }
    for (let k = n + 1; k <= want; k++) history.pushState({ orivo: k, run }, '', location.href);
  };
  // a click may pass through several states; only where it ends counts
  const later = () => { if (!queued) { queued = true; setTimeout(sync); } };
  app.on((w) => { if (['sel', 'lens', 'tour', 'pop', 'ruler'].includes(w)) later(); });
  later();
  addEventListener('popstate', async (e) => {
    const s = e.state; if (s?.orivo === undefined) return;   // an address typed over this one: see hashchange
    if (popping) { popping = false; return later(); }
    if (s.run !== run) { run = s.run; await app.restore(location.hash); floor = Math.max(0, app.depth - s.orivo); return; }
    while (app.depth - floor > s.orivo && app.back());
    if (app.depth - floor < s.orivo) app.restore(location.hash);   // Forward
  });
  addEventListener('hashchange', async () => {
    if (history.state?.orivo !== undefined) return;
    await app.restore(location.hash); run = Date.now(); floor = app.depth; mark(0);
  });
}
