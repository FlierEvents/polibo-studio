// Puts the built site into one HTML file: `node scripts/single.mjs app.html [app.js]`.
// The phone app carries this file inside itself, so it works without a network. With a
// second name it also writes the page as a JavaScript string, which Metro can bundle.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const dist = resolve(import.meta.dirname, '../dist'), read = f => readFileSync(resolve(dist, f), 'utf8'), [html, js] = process.argv.slice(2);
let page = read('index.html');
page = page.replace(/<!-- website only[\s\S]*?<!-- end -->\n?/, '');
const script = page.match(/<script type="module"[^>]*src="\.\/([^"]+)"><\/script>/), style = page.match(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)">/);
if (!script || !style) throw new Error('Run npm run build first.');
// Replacements are functions, because "$&" inside the code would be read as a pattern.
page = page.replace(script[0], '').replace(style[0], () => `<style>${read(style[1])}</style>`).replace('</body>', () => `<script type="module">${read(script[1]).replaceAll('</script', '<\\/script')}</script></body>`);
if (/(src|href)="\.\//.test(page)) throw new Error('Something still points to another file.');
const put = (f, text) => { const at = resolve(f); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); };
put(html, page); if (js) put(js, `// Made by scripts/single.mjs from the web app. Do not edit.\nexport default ${JSON.stringify(page)};\n`);
console.log(`One file, ${Math.round(page.length / 1024)} KB`);
