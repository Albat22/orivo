import './core/geo';
import { Scene } from './scene';
import { Store } from './store';
import { Atlas } from './atlas';
import { App, HOME } from './app';
import { UI } from './ui/ui';
import { keptDark } from './ui/panels';
import { dropBareCopies, progress } from './core/pack';
import { $ } from './ui/dom';

const intro = $('#intro'), bar = $('#bar'), note = $('#note');
const fail = (t: string) => { note.textContent = t; bar.style.display = 'none'; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function boot() {
  let scene: Scene;
  try { scene = new Scene($<HTMLCanvasElement>('#map canvas')); }
  catch (e) { console.error(e); return fail('لم يستطع هذا المتصفح تشغيل الرسم ثلاثي الأبعاد (WebGL2). حدّثه أو فعّل تسريع الرسوميات ثم أعد المحاولة.'); }
  const store = new Store(), atlas = new Atlas(scene, store), app = new App(scene, store, atlas), cam = scene.cam;
  progress.total = 2.35e6; progress.on = () => bar.style.setProperty('--v', `${Math.min(96, (progress.done / progress.total) * 100)}%`);
  const text = 'شبكة Abc 123', fonts = Promise.all(["500 20px 'Reem Kufi Variable'", "600 20px 'Reem Kufi Variable'", "400 14px 'Readex Pro Variable'", "300 14px 'Readex Pro Variable'"].map((f) => document.fonts.load(f, text))).catch(() => {});
  await dropBareCopies();
  await Promise.all([store.boot(), scene.terrain.load(), fonts, scene.terrain.image('day-world')]);
  await atlas.base();
  const ui = new UI(app);
  app.apply();
  if (keptDark() || /[#&]m=dark(&|$)/.test(location.hash)) app.setDark(true, true);
  (window as any).ORIVO = { scene, store, atlas, app, ui };
  bar.style.setProperty('--v', '100%');

  // a link opens what its sender saw; coming back to one's own page (reload, Back) does not walk into a lens by itself
  const nav = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
  const linked = /[#&]v=/.test(location.hash) && (await app.restore(location.hash, nav === 'reload' || nav === 'back_forward')), small = app.phone() ? 1.35 : 1, quiet = cam.reduced || linked;
  const done = () => { atlas.revealFrom(0, 90, 1e9); document.body.classList.remove('booting'); ui.layout(); intro.classList.add('gone'); setTimeout(() => intro.remove(), 1200); };
  ui.steps();
  if (quiet) { if (!linked) cam.set({ ...HOME, range: HOME.range * small }); scene.start(); done(); }
  else {
    // night over the globe, then the sun comes up as the view drops to Basra and the network draws itself from there
    cam.set({ lon: 74, lat: 12, range: 17500 * small, tilt: 0, heading: 0 }); scene.setHour(20.4, true); atlas.revealFrom(47.8, 30.4, 0); scene.labels.opacity = 0;
    scene.start(); intro.classList.add('lift');
    let skip = false; const stop = () => { skip = true; }; cam.onUser = stop; addEventListener('keydown', stop, { once: true });
    await Promise.race([sleep(700), scene.terrain.image('night-world')]);
    await sleep(900);
    if (!skip) {
      scene.setHour(16.6);
      const fly = cam.flyTo({ ...HOME, range: HOME.range * small }, { dur: 4.6 }), t0 = scene.time;
      const grow = () => { const k = Math.min(1, Math.max(0, scene.time - t0 - 0.5) / 4.6); if (skip || k >= 1) { scene.onFrame.splice(scene.onFrame.indexOf(grow), 1); return; } atlas.revealFrom(47.8, 30.4, 9500 * k * k * k + 260 * k); scene.labels.opacity = Math.min(1, Math.max(0, k * 3 - 1.7)); };
      scene.onFrame.push(grow);
      sleep(2300).then(() => intro.classList.add('gone'));
      await fly;
    }
    scene.labels.opacity = 1; scene.hourGoal = 16.6; done();
    cam.onUser = () => { if (app.tour) app.stopTour(); };
  }
  scene.terrain.image('day-gulf');
  const step = () => new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 60)));
  const t1 = performance.now(); atlas.rest(step).then(() => atlas.loadRings()).then(() => store.work()).then(() => ((window as any).ORIVO.ready = performance.now() - t1)).catch((e) => { console.error(e); ui.toast('لم تكتمل بعض الطبقات. أعد تحميل الصفحة عند عودة الاتصال.'); });
  if ('serviceWorker' in navigator && import.meta.env.PROD && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot().catch((e) => { console.error(e); fail(navigator.onLine ? 'تعذّر تحميل الخريطة. أعد تحميل الصفحة.' : 'لا يوجد اتصال. افتح الخريطة مرة واحدة وأنت متصل، وستعمل بعدها دون إنترنت.'); });
