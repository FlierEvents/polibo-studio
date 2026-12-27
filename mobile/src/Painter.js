// Painter.js - the paint box. The web app, as one file inside this app, in a WebView.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import html from '../engine/html';
import { INK } from './look';

// Nothing is loaded from here. It only gives the page a fixed name, which the system needs to
// remember its settings and to allow the microphone.
const BASE = 'https://app.polibostudio.com/';

export default forwardRef(function Painter({ onMessage, reopen }, ref) {
  const web = useRef(null), waiting = useRef(null), ready = useRef(false), [life, setLife] = useState(0);
  // JSON.stringify makes the text safe to stand inside a program.
  const run = (name, data) => { const code = `polibo.${name}(${data === undefined ? '' : JSON.stringify(data)}); true;`; if (ready.current) web.current?.injectJavaScript(code); else if (name === 'start') waiting.current = code; };
  useImperativeHandle(ref, () => ({ start: d => run('start', d), sleep: () => run('sleep'), leave: () => run('leave'), pro: on => run('pro', on), back: () => run('back') }));
  // Short of memory, the system may shut the page down. Start a new one and open the picture
  // again as it was last saved.
  const revive = async () => { ready.current = false; const p = await reopen(); if (p) run('start', p); setLife(n => n + 1); };
  return (
    <WebView key={life} ref={web} style={styles.web} source={{ html, baseUrl: BASE }} originWhitelist={['*']}
      onMessage={e => { let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; } if (m.type === 'ready') { ready.current = true; if (waiting.current) { web.current?.injectJavaScript(waiting.current); waiting.current = null; } } onMessage(m); }}
      onContentProcessDidTerminate={revive} onRenderProcessGone={revive}
      // Only our own page may run in here. Anything else opens in the browser.
      onShouldStartLoadWithRequest={r => { if (r.url.startsWith(BASE) || r.url.startsWith('about:') || r.url.startsWith('data:text/html') || r.isTopFrame === false) return true; Linking.openURL(r.url).catch(() => {}); return false; }}
      // A drawing surface must not scroll, bounce, zoom or offer to copy text.
      scrollEnabled={false} bounces={false} overScrollMode="never" setBuiltInZoomControls={false} textZoom={100} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} allowsBackForwardNavigationGestures={false} dataDetectorTypes="none" hideKeyboardAccessoryView
      allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} mediaCapturePermissionGrantType="grantIfSameHostElsePrompt" domStorageEnabled webviewDebuggingEnabled={__DEV__} {...Platform.select({ android: { androidLayerType: 'hardware', setSupportMultipleWindows: false } })} />
  );
});
const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: INK.desk } });
