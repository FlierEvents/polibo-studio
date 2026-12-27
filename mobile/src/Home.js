// Home.js - the gallery of your pictures. All native.
import { FlatList, Image, Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INK } from './look';

const when = at => { const d = new Date(at), today = new Date(); return d.toDateString() === today.toDateString() ? 'Today, ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' }); };
const Small = ({ label, about, onPress }) => <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${about}`} hitSlop={4} style={({ pressed }) => [styles.small, pressed && styles.down]}><Text style={styles.smallText}>{label}</Text></Pressable>;

export default function Home({ pictures, allowance: a, onOffer, onNew, onOpen, onShare, onCopy, onDelete }) {
  // As many columns as fit when each is at least 170 wide: 2 on a phone, 4 or more on a tablet.
  const { width } = useWindowDimensions(), insets = useSafeAreaInsets(), columns = Math.max(2, Math.floor((width - 16) / 186)), size = (width - 32 - (columns - 1) * 12) / columns;
  return (
    // An absolute overlay covers the padding SafeAreaView adds, so the insets are applied here
    // instead. Bottom is left to the list below, which should scroll under the home indicator.
    <View style={[styles.page, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">Polibo Studio</Text>
        <Pressable onPress={onNew} accessibilityRole="button" style={({ pressed }) => [styles.big, pressed && styles.bigDown]}><Text style={styles.bigText}>New picture</Text></Pressable>
      </View>
      <View style={styles.month}>
        <Text style={styles.monthText}>{a.pro ? 'Pro is on' : a.left ? `${Math.min(a.used, a.free)} of ${a.free} free pictures used this month` : `All ${a.free} free pictures used this month`}</Text>
        <Pressable onPress={onOffer} accessibilityRole="button" accessibilityLabel={a.pro ? 'Your Pro subscription' : 'About Pro'} hitSlop={8} style={({ pressed }) => pressed && styles.down}><Text style={styles.more}>{a.pro ? 'Manage' : 'Get Pro'}</Text></Pressable>
      </View>
      <FlatList key={columns} data={pictures} numColumns={columns} keyExtractor={p => p.id} contentContainerStyle={[styles.list, { paddingBottom: 24 + insets.bottom }]} columnWrapperStyle={styles.row}
        ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>No pictures yet</Text><Text style={styles.emptyText}>Paint something, blow it up, and freeze the explosion halfway. Everything you make is kept here, on this device.</Text></View>}
        ListFooterComponent={<View style={styles.foot}>{[['Privacy', 'privacy.html'], ['Licenses', 'licenses.txt']].map(([name, page]) => <Pressable key={name} accessibilityRole="link" onPress={() => Linking.openURL('https://polibostudio.com/' + page).catch(() => {})} style={({ pressed }) => pressed && styles.down}><Text style={styles.link}>{name}</Text></Pressable>)}</View>}
        renderItem={({ item }) => (
          <View style={[styles.card, { width: size }]}>
            <Pressable onPress={() => onOpen(item.id)} accessibilityRole="button" accessibilityLabel={`Open the picture from ${when(item.at)}`} style={({ pressed }) => pressed && styles.down}><Image source={{ uri: item.thumb }} style={[styles.image, { height: size * .75 }]} resizeMode="contain" /></Pressable>
            <Text style={styles.date}>{when(item.at)}</Text>
            <View style={styles.acts}><Small label="Share" about={when(item.at)} onPress={() => onShare(item)} /><Small label="Copy" about={when(item.at)} onPress={() => onCopy(item.id)} /><Small label="Delete" about={when(item.at)} onPress={() => onDelete(item.id)} /></View>
          </View>
        )} />
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: INK.desk }, head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 24, fontWeight: '700', color: INK.ink, flexShrink: 1 }, big: { backgroundColor: INK.hot, borderRadius: 9, paddingHorizontal: 18, minHeight: 46, justifyContent: 'center' }, bigDown: { backgroundColor: '#333' }, bigText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  month: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, paddingHorizontal: 16, paddingBottom: 10 }, monthText: { fontSize: 14, color: INK.soft }, more: { fontSize: 14, fontWeight: '600', color: INK.ink, textDecorationLine: 'underline', paddingVertical: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12, flexGrow: 1 }, row: { gap: 12 },
  card: { backgroundColor: INK.panel, borderWidth: 1, borderColor: INK.line, borderRadius: 12, padding: 7 }, image: { width: '100%', backgroundColor: '#fff', borderRadius: 6 }, date: { fontSize: 13, color: INK.soft, marginTop: 6, marginHorizontal: 4 },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, marginTop: 2 }, small: { paddingHorizontal: 6, minHeight: 36, justifyContent: 'center', borderRadius: 7 }, smallText: { fontSize: 14, color: INK.ink }, down: { opacity: .55 },
  foot: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 12 }, link: { fontSize: 14, color: INK.soft, paddingVertical: 12, paddingHorizontal: 6 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 }, emptyTitle: { fontSize: 19, fontWeight: '600', color: INK.ink }, emptyText: { fontSize: 15, lineHeight: 22, color: INK.soft, textAlign: 'center', maxWidth: 340 }
});
