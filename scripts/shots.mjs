// App Store screenshots: paints pictures, captures at Apple's required pixel sizes.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = process.argv[2] || '.shots';
const ONLY = process.env.SHOT_ONLY;   // part of one device name, to iterate on a scene quickly
const args = ['--enable-unsafe-swiftshader'];
let browser;
for (const o of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) { try { browser = await chromium.launch({ ...o, args }); break; } catch {} }
const server = await preview({ preview: { port: 0 } }), url = server.resolvedUrls.local[0];
mkdirSync(OUT, { recursive: true });

const DEVICES = [
  ['iphone-6.9-1290x2796', { width: 430, height: 932 }, 3],
  ['iphone-6.3-1179x2556', { width: 393, height: 852 }, 3],
  ['ipad-13-2048x2732',    { width: 1024, height: 1366 }, 2],
];

for (const [name, viewport, dpr] of DEVICES) {
  if (ONLY && !name.includes(ONLY)) continue;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));

  // The stage moves between pictures, so every fresh one re-measures before using at().
  let box;
  const stage = async () => { box = await page.locator('#stage').boundingBox(); };
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  const shot = n => page.screenshot({ path: `${OUT}/${name}-${n}.png` });
  // Park the pointer off the picture so no hover ring or bomb cursor is left on it.
  // pointerleave only hides the cursor flag; g.hover keeps its last point and still draws.
  const park = async () => { await page.mouse.move(box.x + box.width / 2, box.y - 12); await page.evaluate(() => { paintbox.g.hover = null; }); await page.waitForTimeout(350); };
  // A phone cuts the options row off, so there the explosion wears a named preset and the row
  // is scrolled until the chosen explosion, its preset and the dice are all in view.
  const phone = viewport.width < 600;
  const showPreset = async () => { if (phone) await page.evaluate(() => { const row = document.querySelector('#options'); row.scrollLeft += row.querySelector('.opt.on').getBoundingClientRect().left - row.getBoundingClientRect().left - 6; }); };
  const arc = async (x1, y1, x2, y2, c) => {
    await page.evaluate(c => { paintbox.g.color = c; }, c);
    await page.mouse.move(...at(x1, y1)); await page.mouse.down();
    for (let i = 1; i <= 14; i++) { const t = i / 14; await page.mouse.move(...at(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * .10)); }
    await page.mouse.up();
  };

  await page.goto(url); await page.click('text=New picture'); await stage();

  // 1. Broad colourful strokes, spread over the whole picture.
  await page.click('#t-brush');
  await page.evaluate(() => { paintbox.g.size.brush = 6; });
  await arc(.10, .14, .90, .20, [222, 86, 72]);
  await arc(.10, .34, .90, .30, [240, 176, 48]);
  await arc(.10, .54, .90, .58, [46, 142, 196]);
  await arc(.10, .74, .90, .78, [86, 164, 96]);
  await park();
  await shot('1-paint');

  // 2. An explosion, frozen and committed so no transient bar sits over it.
  await page.click('#t-blast');
  if (phone) await page.selectOption('#ready', 'Splinter storm');
  await page.mouse.click(...at(.5, .5));
  await page.waitForFunction(() => paintbox.g.blast?.t > .55, null, { timeout: 30000 }).catch(() => {});
  await page.mouse.click(...at(.5, .42));
  await page.waitForTimeout(250);
  await page.locator('#bar >> text=Done').click({ timeout: 4000 }).catch(() => {});
  await park(); await showPreset();
  await shot('2-blast');

  // 4. The layers panel over that picture: what the app looks like for serious work.
  await page.evaluate(() => { paintbox.g.addLayer(); });   // a stack of one says little
  await page.click('#m-layers');
  await page.waitForTimeout(400); await showPreset();
  await shot('4-layers');

  // 3. A coloring page, part filled in. The title screen opens the library on Starters,
  // and picking a card starts the page and selects Fill.
  await page.goto(url); await page.click('text=Coloring pages');
  await page.locator('#library >> text=Round fish').click({ timeout: 5000 });
  await page.waitForTimeout(500); await stage();
  for (const [x, y, c] of [[.50, .19, [120, 190, 225]], [.38, .56, [240, 150, 60]], [.50, .49, [250, 205, 90]], [.85, .51, [222, 86, 72]], [.50, .82, [86, 164, 96]]]) {
    await page.evaluate(c => { paintbox.g.color = c; }, c);
    await page.mouse.click(...at(x, y));
    await page.waitForTimeout(200);
  }
  await park();
  await shot('3-coloring');

  if (errs.length) console.log(`${name}: PAGE ERRORS: ${errs.join(' | ')}`);
  console.log(`${name}: done`);
  await ctx.close();
}
await browser.close(); await server.close(); process.exit(0);
