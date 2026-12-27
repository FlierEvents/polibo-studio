// `npm run ready` - what is still missing before a release? It only looks; it changes nothing.
//   ok    fine        TODO  yours to do, see RELEASE.md        BAD  a mistake in the project
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { resolve } from 'node:path';
import { PRODUCT } from '../src/shop.js'; import { FREE } from '../src/allowance.js';
const app = resolve(import.meta.dirname, '..'), web = resolve(app, '..'), text = f => existsSync(f) ? readFileSync(f, 'utf8') : ''; let bad = 0, todo = 0;
const say = (state, what, how) => { if (state === 'BAD') bad++; if (state === 'TODO') todo++; console.log(`${state.padEnd(5)} ${what}${state !== 'ok' && how ? `\n      ${how}` : ''}`); };
const works = (cmd, ...args) => { try { execFileSync(cmd, args, { stdio: 'pipe', shell: process.platform === 'win32' }); return true; } catch { return false; } }, tool = (yes, what, how) => say(yes ? 'ok' : 'TODO', what, how), must = (yes, what, how) => say(yes ? 'ok' : 'BAD', what, how);
const newest = dir => Math.max(...readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => statSync(`${f.parentPath}/${f.name}`).mtimeMs));

console.log('\nYour computer');
tool(+process.versions.node.split('.')[0] >= 22, `Node ${process.versions.node}`, 'Install the LTS version from nodejs.org.');
if (process.platform === 'darwin') tool(works('xcodebuild', '-version'), 'Xcode', 'Install it from the Mac App Store and open it once.'); else say('ok', 'Not a Mac: iPhone builds are made in the cloud with EAS');
tool(process.env.ANDROID_HOME || works('adb', 'version'), 'Android tools', 'Install Android Studio, then set ANDROID_HOME to its SDK folder.');
tool(works('eas', '--version'), 'EAS', 'npm install -g eas-cli'); tool(works('git', '-C', web, 'rev-parse', '--git-dir'), 'The project is in git', 'git init, then commit.');
for (const [d, n] of [[web, 'main folder'], [app, 'mobile']]) tool(existsSync(d + '/node_modules'), `Packages installed: ${n}`, 'npm ci');

console.log('\nThe project');
const { expo } = JSON.parse(text(app + '/app.json')), eas = JSON.parse(text(app + '/eas.json')), kit = JSON.parse(text(app + '/store/Polibo.storekit'));
must(expo.ios.bundleIdentifier === expo.android.package, `App ID ${expo.ios.bundleIdentifier}, the same on both systems`); must(PRODUCT.startsWith(expo.ios.bundleIdentifier + '.') && kit.subscriptionGroups[0].subscriptions[0].productID === PRODUCT, `Product ID ${PRODUCT}`, 'src/shop.js and store/Polibo.storekit must agree.');
must(expo.plugins.flat().includes('expo-iap'), 'The purchase library is built in'); must(FREE === 30, `${FREE} free pictures a month`, 'The checklist and the store text say 30.');
must(!eas.build.production.env?.EXPO_PUBLIC_PRETEND_STORE, 'No pretend store in the release');
const engine = app + '/engine/html.js'; tool(existsSync(engine) && statSync(engine).mtimeMs > newest(web + '/src'), 'The painter inside the app is up to date', 'npm run engine');
tool(expo.extra?.eas?.projectId, 'Connected to your Expo account', 'eas login, then eas init');

console.log('\nThe legal pages');
const holes = text(web + '/public/privacy.html').match(/\[[A-Z ]+\]/g); tool(!holes, 'Privacy page', `Fill in ${[...new Set(holes)].join(', ')} in public/privacy.html.`); tool(existsSync(web + '/public/licenses.txt'), 'Licenses of others', 'npm run licenses, in the main folder');
console.log(`\n${bad ? `${bad} mistake${bad > 1 ? 's' : ''} to fix. ` : ''}${todo ? `${todo} thing${todo > 1 ? 's' : ''} left for you here. ` : 'Everything here is ready. '}The company, the stores and the devices are in RELEASE.md.\n`); process.exit(bad ? 1 : 0);
