// shop.js - the one thing for sale: Pro, paid every month. No screen and no React; the store
// library is handed in, so the tests can hand in a pretend one.
//
// A PURCHASE IS NOT AN ANSWER, IT IS NEWS. The obvious way is to ask and wait:
//
//      const bought = await buy();  if (bought) unlock();
//
// That loses money. The app may be closed while the bank is asking for a code; a child's
// purchase may wait days for a parent. The answer then comes to a program that is no longer
// waiting. So the store sends news whenever it has some, even at the next start, and one
// function (`accept`) deals with it no matter where it came from:
//
//      buy --------\
//      restore -----+--> accept --> 1. remember it on the device
//      app start --/                2. tell the store it was delivered
//
// THE ORDER OF 1 AND 2 MATTERS. If the app stops between them, the store sends the news
// again and nothing is lost. The other way round, it is paid for, marked as delivered, and
// forgotten. Google also gives the money back if step 2 has not happened within 3 days.
//
// PRO CAN END. The store lists what is paid for right now, so ask it at every start and every
// return to the app. Our product is not in the list: Pro is over. The store does not answer (no
// network): nothing changes, because "I could not ask" is not the same as "no".
//
// NOT CHECKED BY A SERVER. The system checks the store's signature; a hacked phone could get
// around that. For one small subscription, a server with accounts would cost everyone more than it
// saves.
export const PRODUCT = 'com.polibostudio.app.pro.monthly';

const SAID = {
  away: 'The store cannot be reached right now.', failed: 'The purchase did not go through. Please try again.',
  none: 'No active subscription was found for this store account.', waiting: 'Waiting for approval. Pro starts by itself as soon as the store says yes.'
};

// phase: loading | ready | away | buying | restoring | waiting
// onPro(yes or no) is told what the store says, whenever it says something.
export function shop({ iap, onPro, onChange = () => {} }) {
  let state = { phase: 'loading', price: null, said: null }, opening = null, ears = [], offer = null;
  const set = s => onChange(state = { ...state, ...s }), rest = said => set({ phase: state.price ? 'ready' : 'away', said });

  // Gives back whether this really was our purchase, paid for.
  const accept = async p => {
    if (p?.productId !== PRODUCT) return false;
    if (p.purchaseState === 'pending') { set({ phase: 'waiting', said: SAID.waiting }); return false; }
    if (p.purchaseState !== 'purchased') return false;
    await onPro(true);
    if (p.isAcknowledgedAndroid !== true) await iap.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {}); // The store sends it again at the next start.
    rest(null); return true;
  };
  const look = async () => { let found = false; for (const p of await iap.getAvailablePurchases()) found = await accept(p) || found; if (!found) await onPro(false); return found; };

  // The same failure can come twice: from the call and as news. Both end here, harmlessly.
  const fail = async e => {
    if (e?.code === 'purchase-in-progress') return;
    if (e?.code === 'user-cancelled') return rest(null);
    if (e?.code === 'pending' || e?.code === 'deferred-payment') return set({ phase: 'waiting', said: SAID.waiting });
    if (e?.code === 'already-owned') { try { if (await look()) return; } catch { /* said below */ } }
    rest(SAID.failed);
  };
  const connect = async () => {
    set({ phase: 'loading', said: null });
    try {
      if (!iap) throw new Error('No store in this build');
      // Listen first: news from last time may come the moment we connect.
      if (!ears.length) ears = [iap.purchaseUpdatedListener(p => accept(p).catch(() => rest(SAID.failed))), iap.purchaseErrorListener(fail)];
      if (await iap.initConnection() === false) throw new Error('No store');
      // The price is always the store's own words: it knows the country, the currency and the tax.
      const [item] = await iap.fetchProducts({ skus: [PRODUCT], type: 'subs' }) || []; offer = item?.subscriptionOffers?.[0]?.offerTokenAndroid; set({ price: item?.displayPrice || null });
      await look(); if (state.phase === 'loading') rest(item ? null : SAID.away);
    } catch { if (state.phase === 'loading') rest(SAID.away); }
  };
  // Called at the start and whenever the offer opens. Tries again only if there is no price yet.
  const open = () => opening ||= connect().finally(() => { if (!state.price) opening = null; });
  return {
    look: () => state, open,
    buy: async () => { if (state.phase !== 'ready') return; set({ phase: 'buying', said: null }); try { await iap.requestPurchase({ request: { apple: { sku: PRODUCT }, google: { skus: [PRODUCT], subscriptionOffers: offer ? [{ sku: PRODUCT, offerToken: offer }] : [] } }, type: 'subs' }); } catch (e) { await fail(e); } },
    // Apple requires a Restore button. It is for a new phone, or after deleting the app.
    restore: async () => { if (!iap || state.phase === 'buying' || state.phase === 'restoring') return; set({ phase: 'restoring', said: null }); try { await iap.restorePurchases(); if (!await look() && state.phase === 'restoring') rest(SAID.none); } catch (e) { rest(e?.code === 'user-cancelled' ? null : SAID.away); } },
    // Back in the app after a while: is it still paid for? Not in the middle of buying, when the list may be a moment behind.
    refresh: async () => { if (state.phase === 'away') await open(); else if (state.phase === 'ready') await look().catch(() => {}); },
    // The store's own page, where people cancel. Google wants to know which app and product.
    manage: app => iap.deepLinkToSubscriptions({ skuAndroid: PRODUCT, packageNameAndroid: app }),
    // The offer was closed: an old message must not greet the next visit.
    hush: () => { if (state.phase !== 'loading' && state.phase !== 'waiting') rest(null); },
    close: () => { ears.forEach(e => e.remove()); ears = []; }
  };
}
