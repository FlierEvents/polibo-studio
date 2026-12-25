import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// After the build: write the list of files to keep offline into sw.js. The version is a hash
// of their contents, so it changes exactly when something in them has changed.
const website = () => ({ name: 'website', apply: 'build', closeBundle(error) { if (error) return;
  const dist = resolve(import.meta.dirname, 'dist'), read = f => readFileSync(`${dist}/${f}`);
  // A privacy page with gaps in it should not be online.
  if (/\[[A-Z ]+\]/.test(read('privacy.html'))) { rmSync(dist + '/privacy.html'); console.log('Left out: privacy.html still has [GAPS] to fill in.'); }
  const files = ['index.html', 'app.webmanifest', ...readdirSync(dist + '/assets').map(f => 'assets/' + f), 'icons/icon-192.png', 'icons/apple.png'], hash = createHash('sha256'); for (const f of files) hash.update(f).update(read(f));
  writeFileSync(dist + '/sw.js', readFileSync(resolve(import.meta.dirname, 'scripts/sw.js'), 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 10)).replace('__FILES__', JSON.stringify(files.map(f => './' + f))));
} });

// base './' makes every link relative, so the site works at any address,
// including https://name.github.io/any-repo-name/
export default defineConfig({ base: './', plugins: [website()], build: { target: 'es2023', chunkSizeWarningLimit: 900 }, test: { testTimeout: 120000 } });
