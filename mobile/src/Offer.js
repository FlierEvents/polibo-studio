// Offer.js - the page that sells Pro. Both stores want the same things said before the button:
// what you get, the price, how often it is paid, that it renews and how to stop it. It can
// always be closed.
import { ActivityIndicator, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { INK } from './look';

const shopName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
// Apple's standard agreement is for apps from its own store only.
const LINKS = [...Platform.OS === 'ios' ? [['Terms of Use', 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/']] : [], ['Privacy Policy', 'https://polibostudio.com/privacy.html']];
const day = d => d.toLocaleDateString([], { day: 'numeric', month: 'long' });
const Button = ({ label, onPress, main, off, busy }) => (
  <Pressable onPress={onPress} disabled={off || busy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }} style={({ pressed }) => [styles.button, main && styles.main, (off || pressed) && styles.dim]}>
    {busy ? <ActivityIndicator color={main ? '#fff' : INK.ink} /> : <Text style={[styles.buttonText, main && styles.mainText]}>{label}</Text>}
  </Pressable>
);

export default function Offer({ allowance: a, shop, onBuy, onRestore, onRetry, onManage, onClose }) {
  const { phase, price, said } = shop, busy = phase === 'buying' || phase === 'restoring';
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.back} accessibilityViewIsModal>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.middle}>
          <View style={styles.card}>
            {a.pro ? <>
              <Text style={styles.title} accessibilityRole="header">Pro is on</Text>
              <Text style={styles.text}>Thank you. Save as many pictures as you like, and record as many clips.</Text>
              <Button main label="Done" onPress={onClose} />
              <Button label="Manage or cancel" onPress={onManage} />
            </> : <>
              <Text style={styles.title} accessibilityRole="header">Polibo Studio Pro</Text>
              <Text style={styles.text}>{'\u2022'} Save as many new pictures as you like{'\n'}{'\u2022'} Record video clips while you paint</Text>
              {price && <Text style={styles.price}>{price} a month</Text>}
              <Text style={styles.soft}>Paid every month and renewed by itself until you cancel. Cancel any time in your {shopName} account, at least a day before the next month begins.</Text>
              <Text style={styles.soft}>{a.left ? `Without Pro you can save ${a.free} new pictures a month. This month you have ${a.left} left.` : `You have saved ${a.used} new pictures this month. Without Pro you get ${a.free} more on ${day(a.more)}.`} Every other tool is free, and so are opening, changing and sharing the pictures you already have.</Text>
              {said && <Text style={styles.said} accessibilityLiveRegion="polite">{said}</Text>}
              {phase === 'away' ? <Button main label="Try again" onPress={onRetry} /> : <Button main label="Subscribe" busy={phase === 'buying' || phase === 'loading'} off={phase !== 'ready'} onPress={onBuy} />}
              <Button label="Restore purchase" busy={phase === 'restoring'} off={busy || phase === 'loading'} onPress={onRestore} />
              <Button label="Not now" onPress={onClose} />
            </>}
            <View style={styles.links}>{LINKS.map(([name, url]) => <Pressable key={name} accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})}><Text style={styles.link}>{name}</Text></Pressable>)}</View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: '#00000066' }, scroll: { flex: 1 }, middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 400, backgroundColor: INK.panel, borderRadius: 14, padding: 20, gap: 10 }, title: { fontSize: 21, fontWeight: '700', color: INK.ink }, text: { fontSize: 16, lineHeight: 23, color: INK.ink }, soft: { fontSize: 14, lineHeight: 20, color: INK.soft }, price: { fontSize: 24, fontWeight: '700', color: INK.ink }, links: { flexDirection: 'row', justifyContent: 'center', gap: 20 }, link: { fontSize: 14, color: INK.soft, textDecorationLine: 'underline', paddingVertical: 8 }, said: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: INK.ink },
  button: { minHeight: 46, borderRadius: 9, borderWidth: 1, borderColor: INK.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, main: { backgroundColor: INK.hot, borderColor: INK.hot, marginTop: 4 }, buttonText: { fontSize: 16, color: INK.ink, textAlign: 'center' }, mainText: { color: '#fff', fontWeight: '600' }, dim: { opacity: .55 }
});
