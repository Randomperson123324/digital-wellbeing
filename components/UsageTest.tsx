// Test builds only (PLAN-usage.md step 2): raw numbers from the usage-stats module,
// to compare with the phone's own Digital Wellbeing screen. Nothing here is saved or uploaded.
import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import * as usageStats from '../modules/usage-stats';
import { askNotificationPermission } from '../lib/alerts';

type Day = { label: string; usage: usageStats.Usage };

const DAY_MS = 24 * 60 * 60 * 1000;
const minutes = (ms: number) => Math.round(ms / 60000);
const hhmm = (ms: number) => {
  const date = new Date(ms);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export function UsageTestScreen({ onBack }: { onBack: () => void }) {
  const [access, setAccess] = useState(usageStats.hasAccess());
  const [days, setDays] = useState<Day[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recentFeeds, setRecentFeeds] = useState<usageStats.AppUsage[]>([]);
  const [counts, setCounts] = useState(usageStats.getNudgeCounts());
  const [simNote, setSimNote] = useState('');

  // Demo (PLAN-scroll-nudge.md step 8): a nudge in 10 seconds, so nobody scrolls for 20 minutes in front of the judges.
  const simulate = async () => {
    if (!(await askNotificationPermission())) { setSimNote('ต้องอนุญาตการแจ้งเตือนก่อน'); return; }
    usageStats.simulateNudge(10);
    setSimNote('อีก 10 วินาทีจะสะกิด ออกไปเปิด TikTok รอได้เลย');
  };

  const load = useCallback(async () => {
    const on = usageStats.hasAccess();
    setAccess(on);
    if (!on) return;
    setLoading(true);
    setError(null);
    try {
      const today = usageStats.startOfDay();
      const yesterday = usageStats.startOfDay(new Date(today - DAY_MS / 2));
      const [now, before] = await Promise.all([
        usageStats.getUsage(today, Date.now()),
        usageStats.getUsage(yesterday, today),
      ]);
      setDays([{ label: 'วันนี้', usage: now }, { label: 'เมื่อวาน (ทั้งวัน)', usage: before }]);
      // Step 3 check: scroll a feed for a few minutes, come back, and it shows here.
      const recent = await usageStats.getUsage(Date.now() - 30 * 60000, Date.now());
      setRecentFeeds(recent.apps.filter((app) => usageStats.DEFAULT_FEEDS.includes(app.packageName)));
      setCounts(usageStats.getNudgeCounts());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Check again when the player comes back from Settings.
  useEffect(() => {
    load();
    const watcher = AppState.addEventListener('change', (state) => { if (state === 'active') load(); });
    return () => watcher.remove();
  }, [load]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <Feather name="arrow-left" size={17} color={theme.color.ink} />
        <Text style={styles.backText}>กลับหน้าเดิม</Text>
      </Pressable>
      <Text style={styles.title}>ทดสอบเวลาเล่น</Text>
      <Text style={styles.body}>หน้านี้มีเฉพาะแอปทดสอบ เทียบตัวเลขกับ Digital Wellbeing ในตั้งค่า ไม่มีการบันทึกหรือส่งออนไลน์</Text>

      <View style={styles.card}>
        <Row label="อ่านได้ในเครื่องนี้" value={usageStats.isSupported ? 'ได้' : 'ไม่ได้'} />
        <Row label="สิทธิ์ Usage access" value={access ? 'เปิดแล้ว' : 'ยังไม่เปิด'} />
      </View>

      {usageStats.isSupported && !access && (
        <Pressable accessibilityRole="button" onPress={() => { try { usageStats.openAccessSettings(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } }} style={styles.button}>
          <Text style={styles.buttonText}>เปิดหน้าตั้งค่า</Text>
          <Feather name="settings" size={18} color={theme.color.white} />
        </Pressable>
      )}

      {access && (
        <Pressable accessibilityRole="button" onPress={load} disabled={loading} style={[styles.button, styles.secondary, loading && styles.disabled]}>
          <Text style={[styles.buttonText, styles.secondaryText]}>{loading ? 'กำลังอ่าน…' : 'อ่านใหม่'}</Text>
          <Feather name="refresh-cw" size={18} color={theme.color.ink} />
        </Pressable>
      )}

      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>ผิดพลาด: {error}</Text>}

      {usageStats.isSupported && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>ตัวช่วยหยุดไถ</Text>
          <Row label="ตัวคอยดูเปิดอยู่" value={usageStats.isWatching() ? 'เปิด' : 'ปิด'} />
          <Row label="การแจ้งเตือนของแอป" value={usageStats.notificationsEnabled() ? 'อนุญาต' : 'ไม่อนุญาต'} />
          <Row label="สะกิดวันนี้ / ทั้งหมด" value={`${counts.today} / ${counts.total}`} />
          <Text style={styles.cardTitle}>แอปฟีด 30 นาทีล่าสุด</Text>
          {recentFeeds.length ? recentFeeds.map((app) => <Row key={app.packageName} label={app.label} value={`${minutes(app.ms)} นาที`} />) : <Text style={styles.note}>ยังไม่ได้เปิดแอปฟีดในช่วงนี้</Text>}
          <Pressable accessibilityRole="button" onPress={simulate} style={styles.button}>
            <Text style={styles.buttonText}>จำลองการสะกิด (10 วินาที)</Text>
            <Feather name="bell" size={18} color={theme.color.white} />
          </Pressable>
          {simNote !== '' && <Text accessibilityLiveRegion="polite" style={styles.note}>{simNote}</Text>}
        </View>
      )}

      {access && days.map(({ label, usage }) => (
        <View key={label} style={styles.card}>
          <Text style={styles.cardTitle}>{label}: {minutes(usage.totalMs)} นาที</Text>
          <Text style={styles.note}>{hhmm(usage.startMs)} ถึง {hhmm(usage.endMs)} ไม่รวมหน้าโฮม</Text>
          {usage.apps.slice(0, 15).map((app) => (
            <Row key={app.packageName} label={app.isHome ? `${app.label} (หน้าโฮม)` : app.label} value={`${minutes(app.ms)} นาที`} />
          ))}
          {usage.apps.length === 0 && <Text style={styles.note}>ยังไม่มีข้อมูล</Text>}
        </View>
      ))}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: theme.space.lg, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.md },
  back: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8 },
  backText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.strong },
  title: { color: theme.color.ink, fontSize: 30, lineHeight: 40, fontFamily: theme.font.display },
  body: { color: theme.color.inkSoft, fontSize: 16, lineHeight: 24, fontFamily: theme.font.body },
  card: { padding: theme.space.md, gap: theme.space.xs, borderRadius: theme.radius.card, borderWidth: 1, borderColor: theme.color.cardEdge, backgroundColor: theme.color.paperLift },
  cardTitle: { color: theme.color.ink, fontSize: 18, lineHeight: 28, fontFamily: theme.font.strong },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.sm },
  rowLabel: { flex: 1, color: theme.color.ink, fontSize: 15, lineHeight: 22, fontFamily: theme.font.body },
  rowValue: { color: theme.color.ink, fontSize: 15, lineHeight: 22, fontFamily: theme.font.strong, fontVariant: ['tabular-nums'] },
  button: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.control, marginRight: 4, marginBottom: 5, backgroundColor: theme.color.accent, boxShadow: theme.shadow.button },
  buttonText: { color: theme.color.white, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  secondary: { backgroundColor: 'transparent', boxShadow: 'none', borderWidth: 1.5, borderColor: theme.color.ink, marginRight: 0, marginBottom: 0 },
  secondaryText: { color: theme.color.ink },
  disabled: { opacity: 0.55 },
  note: { color: theme.color.muted, fontSize: 13, lineHeight: 19, fontFamily: theme.font.body },
  error: { color: theme.color.warning, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
});
