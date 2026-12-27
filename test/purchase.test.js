import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { FREE, allowance, monthOf, nextStart } from '../mobile/src/allowance.js';
import { PRODUCT, shop } from '../mobile/src/shop.js';
import { pretendStore } from '../mobile/src/pretend.js';

const counter = (notes = null, date = '2026-12-25T12:00') => { const box = { notes, date: new Date(date), broken: false }; return { box, make: () => allowance({ read: async () => { if (box.broken) throw new Error('unreadable'); return box.notes && JSON.parse(JSON.stringify(box.notes)); }, write: async n => { box.notes = JSON.parse(JSON.stringify(n)); }, now: () => box.date }) }; };
describe('free pictures each month', () => {
  test('30 are free, the 31st is not, and a new month brings 30 more', async () => {
    const { box, make } = counter(), a = make(); expect(FREE).toBe(30); await a.load(); expect(a.look().left).toBe(30);
    for (let i = 0; i < 30; i++) { expect(a.look().left).toBeGreaterThan(0); await a.spend(); } expect(a.look()).toMatchObject({ used: 30, left: 0 });
    box.date = new Date('2027-01-01T00:00'); expect(a.look()).toMatchObject({ used: 0, left: 30 }); box.date = new Date('2026-12-31T23:59'); expect(a.look().left).toBe(0);
  });
  test('the count survives closing the app', async () => { const { make } = counter(), a = make(); await a.spend(); await a.spend(); const b = make(); await b.load(); expect(b.look().used).toBe(2); });
  test('a wrong clock does not lock anyone out for years', async () => { const { box, make } = counter(null, '2031-05-01T12:00'), a = make(); for (let i = 0; i < 30; i++) await a.spend(); box.date = new Date('2026-12-25T12:00'); expect(a.look().left).toBe(30); });
  test('unreadable or strange notes start again, never crash', async () => { const { box, make } = counter(); box.broken = true; const a = make(); await a.load(); expect(a.look().left).toBe(30); for (const n of [{}, { months: null }, 'x', { pro: 'yes' }]) { const b = counter(n).make(); await b.load(); expect(b.look()).toMatchObject({ used: 0, pro: false }); } });
  test('Pro is unlimited, is remembered, and ends', async () => { const { make } = counter({ months: { '2026-12': 30 } }), a = make(); await a.load(); expect(a.look().left).toBe(0); await a.setPro(true); expect(a.look().left).toBe(Infinity); const b = make(); await b.load(); expect(b.look().pro).toBe(true); await b.setPro(false); expect(b.look().left).toBe(0); });
  test('months are written with two digits and December is followed by January', () => { expect(monthOf(new Date(2026, 0, 31))).toBe('2026-01'); expect(nextStart(new Date(2026, 11, 25)).getTime()).toBe(new Date(2027, 0, 1).getTime()); });
});

const paid = { productId: PRODUCT, purchaseState: 'purchased' }, code = c => Object.assign(new Error(c), { code: c });
function market(over = {}) {
  const m = { log: [], owned: [], hear: null, fail: null, unlocked: 0, ended: 0, states: [] };
  m.iap = { initConnection: async () => true, purchaseUpdatedListener: f => { m.hear = f; return { remove: () => m.log.push('deaf') }; }, purchaseErrorListener: f => { m.fail = f; return { remove() {} }; }, fetchProducts: async () => [{ displayPrice: '4,99 €' }], getAvailablePurchases: async () => m.owned, requestPurchase: async () => { m.log.push('asked'); }, restorePurchases: async () => { m.log.push('restored'); }, finishTransaction: async () => { m.log.push('finished'); }, ...over };
  m.shop = shop({ iap: m.iap, onPro: async on => { if (!on) return void m.ended++; m.unlocked++; m.log.push('unlocked'); }, onChange: s => m.states.push(s) }); return m;
}
describe('the purchase', () => {
  test('buying unlocks first and tells the store second', async () => { const m = market(); await m.shop.open(); expect(m.shop.look()).toMatchObject({ phase: 'ready', price: '4,99 €' }); await m.shop.buy(); expect(m.shop.look().phase).toBe('buying'); expect(m.unlocked).toBe(0); await m.hear(paid); expect(m.log).toEqual(['asked', 'unlocked', 'finished']); expect(m.shop.look().phase).toBe('ready'); });
  test('if remembering it fails, the store is not told that it was delivered', async () => { const m = market(); const s = shop({ iap: m.iap, onPro: async () => { throw new Error('disk full'); } }); await s.open(); m.hear(paid); await new Promise(r => setTimeout(r)); expect(m.log).not.toContain('finished'); });
  test('a purchase finished while the app was closed unlocks at the next start', async () => { const m = market(); m.owned = [paid]; await m.shop.open(); expect(m.unlocked).toBe(1); expect(m.log).toContain('finished'); });
  test('one already acknowledged to Google is not acknowledged again', async () => { const m = market(); m.owned = [{ ...paid, isAcknowledgedAndroid: true }]; await m.shop.open(); expect(m.unlocked).toBe(1); expect(m.log).not.toContain('finished'); });
  test('waiting for a parent or a bank does not unlock; the yes later does', async () => { const m = market(); await m.shop.open(); await m.shop.buy(); await m.hear({ ...paid, purchaseState: 'pending' }); expect(m.unlocked).toBe(0); expect(m.log).not.toContain('finished'); expect(m.shop.look().phase).toBe('waiting'); m.shop.hush(); expect(m.shop.look().phase).toBe('waiting'); await m.hear(paid); expect(m.unlocked).toBe(1); });
  test('still waiting at the next start', async () => { const m = market(); m.owned = [{ ...paid, purchaseState: 'pending' }]; await m.shop.open(); expect(m.shop.look().phase).toBe('waiting'); expect(m.unlocked).toBe(0); });
  test('other products and unknown states unlock nothing', async () => { const m = market(); m.owned = [{ ...paid, productId: 'something.else' }, { ...paid, purchaseState: 'unknown' }]; await m.shop.open(); expect(m.unlocked).toBe(0); });
  test('changing your mind is not an error, even when it is told twice', async () => { const m = market({ requestPurchase: async () => { throw code('user-cancelled'); } }); await m.shop.open(); await m.shop.buy(); await m.fail(code('user-cancelled')); expect(m.shop.look()).toMatchObject({ phase: 'ready', said: null }); });
  test('a failure says so and can be tried again', async () => { const m = market(); await m.shop.open(); await m.shop.buy(); await m.fail(code('network-error')); expect(m.shop.look().phase).toBe('ready'); expect(m.shop.look().said).toMatch(/did not go through/); });
  test('buying what you own unlocks it', async () => { const m = market({ requestPurchase: async () => { m.owned = [paid]; throw code('already-owned'); } }); await m.shop.open(); await m.shop.buy(); expect(m.unlocked).toBe(1); });
  test('two quick taps ask once', async () => { const m = market(); await m.shop.open(); await Promise.all([m.shop.buy(), m.shop.buy()]); expect(m.log).toEqual(['asked']); });
  test('restore finds it, or says that there is nothing', async () => { const m = market(); await m.shop.open(); await m.shop.restore(); expect(m.shop.look().said).toMatch(/No active subscription/); m.owned = [paid]; await m.shop.restore(); expect(m.unlocked).toBe(1); expect(m.shop.look()).toMatchObject({ phase: 'ready', said: null }); });
  test('no store, no network or no product: the app goes on, and trying again works', async () => {
    const none = shop({ iap: null, onPro: async () => {} }); await none.open(); expect(none.look().phase).toBe('away'); await none.restore(); await none.buy();
    let up = false; const m = market({ initConnection: async () => { if (!up) throw new Error('offline'); return true; } }); await m.shop.open(); expect(m.shop.look().phase).toBe('away'); up = true; await m.shop.open(); expect(m.shop.look().phase).toBe('ready');
    const empty = market({ fetchProducts: async () => [] }); await empty.shop.open(); expect(empty.shop.look().phase).toBe('away');
  });
  test('the pretend store plays the whole purchase', async () => { let got = 0; const s = shop({ iap: pretendStore({ wait: 1 }), onPro: async on => { got += on; } }); await s.open(); await s.buy(); await new Promise(r => setTimeout(r, 5)); expect(got).toBe(1); });
  test('Pro ends when the store no longer lists it, and not when the store is silent', async () => {
    const m = market(); m.owned = [paid]; await m.shop.open(); expect(m.ended).toBe(0); m.iap.getAvailablePurchases = async () => { throw new Error('offline'); }; await m.shop.refresh(); expect(m.ended).toBe(0);
    m.iap.getAvailablePurchases = async () => []; await m.shop.refresh(); expect(m.ended).toBe(1); await m.shop.buy(); await m.shop.refresh(); expect(m.ended).toBe(1);      // not while buying
  });
  test('it asks for a subscription, with the offer that Google needs', async () => { let asked; const m = market({ fetchProducts: async o => { expect(o.type).toBe('subs'); return [{ displayPrice: '$12.00', subscriptionOffers: [{ offerTokenAndroid: 'abc' }] }]; }, requestPurchase: async o => { asked = o; } }); await m.shop.open(); await m.shop.buy(); expect(asked).toEqual({ request: { apple: { sku: PRODUCT }, google: { skus: [PRODUCT], subscriptionOffers: [{ sku: PRODUCT, offerToken: 'abc' }] } }, type: 'subs' }); });
  test('the test file for Xcode sells the same thing: a month for $12', () => { const f = JSON.parse(readFileSync(new URL('../mobile/store/Polibo.storekit', import.meta.url))); expect(f.products).toEqual([]); expect(f.subscriptionGroups.flatMap(g => g.subscriptions).map(p => [p.productID, p.type, p.recurringSubscriptionPeriod, p.displayPrice])).toEqual([[PRODUCT, 'RecurringSubscription', 'P1M', '12.00']]); });
});
