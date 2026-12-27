// App.js - two screens. The gallery is native. The painter is the same engine as the web
// version, carried inside the app, so it opens without a network.
//
// The painter starts once and then stays, hidden behind the gallery: starting it takes a
// second or two, and nobody wants to wait that long for every picture.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Home from './src/Home';
import Painter from './src/Painter';
import Offer from './src/Offer';
import { library } from './src/library';
import { allowance } from './src/allowance';
import { shop } from './src/shop';
import { pretendStore } from './src/pretend';
import { INK } from './src/look';
import appJson from './app.json';

const APP_ID = appJson.expo.android.package;
SplashScreen.preventAutoHideAsync().catch(() => {});
const store = library({ Directory, File, Paths });
// Pretending is for development builds only. It also lowers the limit to 3, because nobody
// wants to paint 30 pictures to see the offer. With a price it looks just like the real one,
// real limit too, for the picture of the offer that Apple asks for.
const pretend = __DEV__ && process.env.EXPO_PUBLIC_PRETEND_STORE === '1', price = process.env.EXPO_PUBLIC_PRETEND_PRICE;
const allowed = allowance({ ...store.notes, ...pretend && !price && { free: 3 } });
// Expo Go has no store in it. The app still has to open there, so a missing one is allowed.
const findStore = () => { if (pretend) return pretendStore({ price }); try { return require('expo-iap'); } catch { return null; } };
const sorry = what => () => Alert.alert(what, 'Please try again. If your device is full, free some space first.');

export default function App() {
  const [pictures, setPictures] = useState([]), [open, setOpen] = useState(null), painter = useRef(null);
  const [count, setCount] = useState(allowed.look), [sale, setSale] = useState({ phase: 'loading' }), [offer, setOffer] = useState(false), till = useRef(null);
  const refresh = useCallback(() => setPictures(store.list()), []);
  useEffect(refresh, [refresh]);
  const recount = useCallback(() => setCount(allowed.look()), []);
  useEffect(() => {
    const t = till.current = shop({ iap: findStore(), onChange: setSale, onPro: async on => { await allowed.setPro(on); recount(); } });
    allowed.load().then(recount).then(t.open); return t.close;
  }, [recount]);
  useEffect(() => painter.current?.pro(count.pro), [count.pro]);      // the painter records clips only with Pro
  // Is there room for one more new picture? If not, show the offer.
  const room = async () => { await allowed.load(); recount(); if (allowed.look().left > 0) return true; showOffer(); return false; };
  const showOffer = () => { setOffer(true); till.current?.open(); };

  const paint = async id => {
    if (!id && !await room()) return;
    try { const json = id ? await store.read(id) : null, name = id || store.newId(); setOpen(name); painter.current.start({ id: name, json }); } catch { sorry('This picture could not be opened.')(); }
  };
  const share = async (uri, mimeType) => { try { await shareAsync(uri, { mimeType }); } catch { sorry('Sharing did not work.')(); } };

  // The painter's messages. See src/native.js in the web app for the other end.
  const heard = async m => {
    if (m.type === 'ready') { SplashScreen.hideAsync().catch(() => {}); painter.current.pro(allowed.look().pro); }
    if (m.type === 'pro') showOffer();
    if (m.type === 'tap') m.kind === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}) : Haptics.impactAsync(m.kind).catch(() => {});
    if (m.type === 'picture') { try { if (await store.save(m)) await allowed.spend(); } catch { sorry('Your picture could not be saved.')(); } refresh(); recount(); }
    if (m.type === 'file') { try { await share(await store.lend(m.name, m.data), m.mime); } catch { sorry('The file could not be made.')(); } }
    if (m.type === 'home') { painter.current.sleep(); setOpen(null); refresh(); }
  };

  // Leaving the app may be the last thing that happens to it: save first.
  useEffect(() => { const s = AppState.addEventListener('change', now => { if (now !== 'active' && open) painter.current?.leave(); if (now === 'active') { recount(); till.current?.refresh(); } /* It may be a new month, or Pro may have ended. */ }); return () => s.remove(); }, [open, recount]);
  useEffect(() => { if (Platform.OS !== 'android') return; const s = BackHandler.addEventListener('hardwareBackPress', () => { if (!open) return false; painter.current?.back(); return true; }); return () => s.remove(); }, [open]);

  const remove = id => Alert.alert('Delete this picture?', 'It cannot be brought back.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => { try { store.remove(id); } catch { sorry('It could not be deleted.')(); } refresh(); } }]);
  const copy = async id => { if (!await room()) return; try { await store.copy(id); await allowed.spend(); } catch { sorry('It could not be copied.')(); } refresh(); recount(); };

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.page}>
        <View style={styles.page} pointerEvents={open ? 'auto' : 'none'} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
          <Painter ref={painter} onMessage={heard} reopen={async () => open && { id: open, json: await store.read(open).catch(() => null) }} />
        </View>
        {!open && <View style={StyleSheet.absoluteFill}><Home pictures={pictures} allowance={count} onOffer={showOffer} onNew={() => paint(null)} onOpen={paint} onShare={p => share(p.thumb, 'image/jpeg')} onCopy={copy} onDelete={remove} /></View>}
        {offer && <Offer allowance={count} shop={sale} onBuy={() => till.current.buy()} onRestore={() => till.current.restore()} onRetry={() => till.current.open()} onManage={() => till.current.manage(APP_ID).catch(sorry('The store could not be opened.'))} onClose={() => { setOffer(false); till.current.hush(); }} />}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: INK.desk } });
