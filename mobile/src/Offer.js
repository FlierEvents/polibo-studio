// Offer.js - the page that sells unlimited pictures. It says what is free, what it costs and
// that it is paid once, and it can always be closed.
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { INK } from './look';

const day = d => d.toLocaleDateString([], { day: 'numeric', month: 'long' });
const Button = ({ label, onPress, main, off, busy }) => (
  <Pressable onPress={onPress} disabled={off || busy} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off, busy: !!busy }} style={({ pressed }) => [styles.button, main && styles.main, (off || pressed) && styles.dim]}>
    {busy ? <ActivityIndicator color={main ? '#fff' : INK.ink} /> : <Text style={[styles.buttonText, main && styles.mainText]}>{label}</Text>}
  </Pressable>
);

export default function Offer({ allowance: a, shop, onBuy, onRestore, onRetry, onClose }) {
  const { phase, price, said } = shop, busy = phase === 'buying' || phase === 'restoring';
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.back} accessibilityViewIsModal>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.middle}>
          <View style={styles.card}>
            {a.unlimited ? <>
              <Text style={styles.title} accessibilityRole="header">Unlimited is on</Text>
              <Text style={styles.text}>Thank you. Save as many pictures as you like.</Text>
              <Button main label="Done" onPress={onClose} />
            </> : <>
              <Text style={styles.title} accessibilityRole="header">Unlimited pictures</Text>
              <Text style={styles.text}>{a.left ? `You can save ${a.free} new pictures a month for free. This month you have ${a.left} left.` : `You have saved ${a.used} new pictures this month. You get ${a.free} more on ${day(a.more)}.`}</Text>
              <Text style={styles.text}>Pay once to save as many as you like, for good. It is not a subscription.</Text>
              <Text style={styles.soft}>Free either way: every tool, and opening, changing and sharing the pictures you already have.</Text>
              {said && <Text style={styles.said} accessibilityLiveRegion="polite">{said}</Text>}
              {phase === 'away' ? <Button main label="Try again" onPress={onRetry} /> : <Button main label={price ? `Unlock for ${price}` : 'Unlock'} busy={phase === 'buying' || phase === 'loading'} off={phase !== 'ready'} onPress={onBuy} />}
              <Button label="Restore purchase" busy={phase === 'restoring'} off={busy || phase === 'loading'} onPress={onRestore} />
              <Button label="Not now" onPress={onClose} />
            </>}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: '#00000066' }, scroll: { flex: 1 }, middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 400, backgroundColor: INK.panel, borderRadius: 14, padding: 20, gap: 10 }, title: { fontSize: 21, fontWeight: '700', color: INK.ink }, text: { fontSize: 16, lineHeight: 23, color: INK.ink }, soft: { fontSize: 14, lineHeight: 20, color: INK.soft }, said: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: INK.ink },
  button: { minHeight: 46, borderRadius: 9, borderWidth: 1, borderColor: INK.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, main: { backgroundColor: INK.hot, borderColor: INK.hot, marginTop: 4 }, buttonText: { fontSize: 16, color: INK.ink, textAlign: 'center' }, mainText: { color: '#fff', fontWeight: '600' }, dim: { opacity: .55 }
});
