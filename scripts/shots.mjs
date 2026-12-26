// App Store screenshots: paints a picture, captures at Apple's required pixel sizes.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = process.argv[2] || '.shots';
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
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url); await page.click('text=New picture');
  const box = await page.locator('#stage').boundingBox();
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  // Park the pointer off the picture so no hover ring or bomb cursor is left on it.
  // pointerleave only hides the cursor flag; g.hover keeps its last point and still draws.
  const park = async () => { await page.mouse.move(box.x + box.width / 2, box.y - 12); await page.evaluate(() => { paintbox.g.hover = null; }); await page.waitForTimeout(350); };
  const arc = async (x1, y1, x2, y2, c) => {
    await page.evaluate(c => { paintbox.g.color = c; }, c);
    await page.mouse.move(...at(x1, y1)); await page.mouse.down();
    for (let i = 1; i <= 14; i++) { const t = i / 14; await page.mouse.move(...at(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * .10)); }
    await page.mouse.up();
  };

  // 1. Broad colourful strokes, spread over the whole picture.
  await page.click('#t-brush');
  await page.evaluate(() => { paintbox.g.size.brush = 6; });
  await arc(.10, .14, .90, .20, [222, 86, 72]);
  await arc(.10, .34, .90, .30, [240, 176, 48]);
  await arc(.10, .54, .90, .58, [46, 142, 196]);
  await arc(.10, .74, .90, .78, [86, 164, 96]);
  await park();
  await page.screenshot({ path: `${OUT}/${name}-1-paint.png` });

  // 2. An explosion, frozen and committed so no transient bar sits over it.
  await page.click('#t-blast');
  await page.mouse.click(...at(.5, .5));
  await page.waitForFunction(() => paintbox.g.blast?.t > .55, null, { timeout: 30000 }).catch(() => {});
  await page.mouse.click(...at(.5, .42));
  await page.waitForTimeout(250);
  await page.locator('#bar >> text=Done').click({ timeout: 4000 }).catch(() => {});
  await park();
  await page.screenshot({ path: `${OUT}/${name}-2-blast.png` });

  if (errs.length) console.log(`${name}: PAGE ERRORS: ${errs.join(' | ')}`);
  console.log(`${name}: done`);
  await ctx.close();
}
await browser.close(); await server.close(); process.exit(0);
