// Collects the license texts of what is shipped: `npm run licenses`. Selling software built
// on other people's free work is allowed, but nearly all of their licenses ask for one thing:
// keep the notice. This takes the packages we use directly.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), read = f => JSON.parse(readFileSync(f, 'utf8')), parts = [], bare = [];
for (const home of [root, root + '/mobile']) for (const name of Object.keys(read(home + '/package.json').dependencies)) {
  const dir = `${home}/node_modules/${name}`; if (!existsSync(dir)) { console.error(`Run npm ci in ${home} first: ${name} is missing.`); process.exit(1); }
  const p = read(dir + '/package.json'), file = readdirSync(dir).find(f => /^licen[cs]e/i.test(f)); if (!file) bare.push(name);
  parts.push(`${name} ${p.version} (${p.license || 'see text'})\n\n${file ? readFileSync(`${dir}/${file}`, 'utf8').trim() : `License: ${p.license}. ${p.homepage || ''}`}`);
}
for (const f of readdirSync(root + '/src/fonts').filter(f => f.endsWith('-OFL.txt'))) parts.push({ archivo: 'Archivo', bagel: 'Bagel Fat One', pixelify: 'Pixelify Sans', abril: 'Abril Fatface', knewave: 'Knewave' }[f.split('-')[0]] + ', the typeface\n\n' + readFileSync(`${root}/src/fonts/${f}`, 'utf8').trim());
writeFileSync(root + '/public/licenses.txt', 'Polibo Studio uses the work of these people. Thank you.\n\n' + parts.join('\n\n' + '-'.repeat(72) + '\n\n') + '\n');
console.log(`${parts.length} licenses in public/licenses.txt` + (bare.length ? `; named without their full text: ${bare.join(', ')}` : ''));
