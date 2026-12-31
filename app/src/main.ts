import './core/geo';
import { Scene } from './scene';
import { Store } from './store';
import { Atlas } from './atlas';
import { App } from './app';
import { regionIn } from './regions';
import { L, keptLang, setLang } from './core/lang';
import { dropBareCopies, progress } from './core/pack';
import { UI } from './ui/ui';
import { Intro } from './ui/intro';
import { keptDark } from './ui/panels';
import { $ } from './ui/dom';

const intro = new Intro();

async function boot() {
  const said = /[#&]lang=(ar|en)\b/.exec(location.hash)?.[1] as 'ar' | 'en' | undefined, want = said ?? keptLang();
  const heavy = { irq: 0.09e6, gulf: 0.13e6, eur: 0.1e6, all: 0.73e6 };   // the lines of each region, see tools/build_data.py
  progress.total = (want === 'en' ? 1.58e6 : 1.55e6) + heavy[regionIn(location.hash)]; progress.on = () => intro.progress(0.96 * Math.min(1, progress.done / progress.total));
  if (want === 'en') await setLang('en').catch(() => setLang('ar'));   // without its dictionary the atlas still opens, in Arabic
  let scene: Scene;
  try { scene = new Scene($<HTMLCanvasElement>('#map canvas')); }
  catch (e) { console.error(e); return intro.fail(L('لم يستطع هذا المتصفح تشغيل الرسم ثلاثي الأبعاد (WebGL2). حدّثه أو فعّل تسريع الرسوميات ثم أعد المحاولة.', 'This browser could not start 3D graphics (WebGL2). Update it or turn on graphics acceleration, then try again.')); }
  const store = new Store(), atlas = new Atlas(scene, store), app = new App(scene, store, atlas), cam = scene.cam;
  const text = 'شبكة Abc 123', fonts = Promise.all(["500 20px 'Reem Kufi Variable'", "600 20px 'Reem Kufi Variable'", "400 14px 'Readex Pro Variable'", "300 14px 'Readex Pro Variable'"].map((f) => document.fonts.load(f, text))).catch(() => {});
  fonts.then(() => $('#intro').classList.add('typed'));
  await dropBareCopies();
  await Promise.all([store.boot(regionIn(location.hash)), scene.terrain.load(), fonts, scene.terrain.image('day-world')]);
  await atlas.base();
  app.setShow({});
  const ui = new UI(app);
  app.apply();
  if (keptDark() || /[#&]m=dark(&|$)/.test(location.hash)) app.setDark(true, true);
  (window as any).ORIVO = { scene, store, atlas, app, ui };

  // a link opens what its sender saw; coming back to one's own page (reload, Back) does not walk into a lens by itself
  const nav = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
  const linked = /[#&]v=/.test(location.hash) && (await app.restore(location.hash, nav === 'reload' || nav === 'back_forward')), quiet = cam.reduced || linked;
  const enter = () => { const b = document.body.classList; b.remove('booting'); b.add('enter'); setTimeout(() => b.remove('enter'), 1700); ui.layout(); };
  ui.steps();
  if (!quiet) await Promise.race([new Promise((r) => setTimeout(r, 1500)), scene.terrain.image('night-world')]);
  intro.progress(1); await intro.ready;
  if (quiet) { if (!linked) cam.set(app.homeView); scene.start(); intro.short(enter, cam.reduced); }
  else await intro.play(app, enter);
  cam.onUser = () => { if (app.tour) app.stopTour(); };
  // the menus finish coming in before the rest is fetched and unpacked
  if (!quiet) await new Promise((r) => setTimeout(r, 900));
  scene.terrain.image('day-gulf');
  const step = () => new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 600 }) : setTimeout(r, 60)));
  // the worker takes charge after the first files are in: it is told their names, so that one visit is enough to come back without a connection
  const sw = isSecureContext ? navigator.serviceWorker : undefined, hand = () => sw?.controller?.postMessage(performance.getEntriesByType('resource').map((e) => e.name));
  const t1 = performance.now(); atlas.rest(step).then(() => atlas.loadRings()).then(() => Promise.all([store.work(), store.ground()])).then(() => ((window as any).ORIVO.ready = performance.now() - t1)).then(hand).catch((e) => { console.error(e); ui.toast(L('لم تكتمل بعض الطبقات. أعد تحميل الصفحة عند عودة الاتصال.', 'Some layers are missing. Reload the page when you are connected again.')); });
  if (sw && import.meta.env.PROD) { sw.addEventListener('controllerchange', hand); sw.register('sw.js').catch(() => {}); }
}
boot().catch((e) => { console.error(e); intro.fail(navigator.onLine ? L('تعذّر تحميل الخريطة.', 'The map could not be loaded.') : L('لا يوجد اتصال. افتح الخريطة مرة واحدة وأنت متصل، وستعمل بعدها دون إنترنت.', 'No connection. Open the map once while you are online; after that it works without the internet.')); });
