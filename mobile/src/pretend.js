// pretend.js - a store that is not one, for trying the offer without any store account:
//
//      EXPO_PUBLIC_PRETEND_STORE=1 npm run ios        (or android)
//
// Buying succeeds after a second and costs nothing. "Manage subscription" cancels at once: leave
// the app and come back, and Pro is over. App.js uses it only in development
// builds, so it cannot be switched on in the version people download.
import { PRODUCT } from './shop';
export function pretendStore({ price = '$0.00 (pretend)', wait = 1000 } = {}) {
  let hear = () => {}, owned = [];
  const later = () => new Promise(ok => setTimeout(ok, wait));
  return {
    initConnection: async () => true, fetchProducts: async () => [{ id: PRODUCT, displayPrice: price, subscriptionOffers: [{ offerTokenAndroid: 'pretend' }] }],
    purchaseUpdatedListener: f => { hear = f; return { remove: () => { hear = () => {}; } }; }, purchaseErrorListener: () => ({ remove() {} }),
    getAvailablePurchases: async () => owned, restorePurchases: later, finishTransaction: async () => {}, deepLinkToSubscriptions: async () => { owned = []; },
    requestPurchase: async () => { await later(); owned = [{ productId: PRODUCT, purchaseState: 'purchased' }]; hear(owned[0]); }
  };
}
