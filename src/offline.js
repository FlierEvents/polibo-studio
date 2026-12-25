// offline.js - the website as an app: it opens without a network and can be installed.
// Only on the real website. The phone app and single-file copies have no manifest link, and
// that is how this file knows to stay out of the way.
const site = () => !!document.querySelector('link[rel="manifest"]') && 'serviceWorker' in navigator;
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

let offer = null;
export const install = {
  // How can this be put on the device? 'ask': the browser lets us show its own question.
  // 'share': iPhone and iPad, where only the person can do it, from the Share menu.
  how: () => !site() || installed() ? null : offer ? 'ask' : /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ? 'share' : null,
  ask: () => { const o = offer; offer = null; return o?.prompt(); }     // The browser allows each offer to be used once.
};

export function startOffline() {
  if (!site() || import.meta.env.DEV) return;       // While developing, a kept copy would hide your changes.
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });
  // Browsers may throw stored pictures away when the disk is full. An installed app may ask them not to.
  const stay = () => navigator.storage?.persist?.().catch(() => {}); addEventListener('appinstalled', stay); if (installed()) stay();
  navigator.serviceWorker.register('./sw.js').catch(() => {});     // Without it everything still works, only not offline.
}
