// "ตัวช่วยหยุดไถ" settings (PLAN-scroll-nudge.md step 5). Android only.
// Says plainly what is read (which app is in front, for how long, on this phone only) and what never is.
import Feather from '@expo/vector-icons/Feather';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '../theme';
import * as usageStats from '../modules/usage-stats';
import { askNotificationPermission } from '../lib/alerts';

export type NudgeSettings = {
  enabled: boolean;
  thresholdMin: 10 | 20 | 30;
  /** Feed apps that count. Empty means the default list. */
  packages: string[];
  /** No nudges from 22:00 to 07:00. */
  quietNight: boolean;
};

export const DEFAULT_NUDGE: NudgeSettings = { enabled: false, thresholdMin: 20, packages: [], quietNight: true };
export const THRESHOLDS = [10, 20, 30] as const;

export const nudgeFrom = (value: unknown): NudgeSettings => {
  const saved = (value ?? {}) as Partial<NudgeSettings>;
  return {
    enabled: saved.enabled === true,
    thresholdMin: (THRESHOLDS as readonly unknown[]).includes(saved.thresholdMin) ? saved.thresholdMin! : DEFAULT_NUDGE.thresholdMin,
    packages: Array.isArray(saved.packages) ? saved.packages.filter((item): item is string => typeof item === 'string') : [],
    quietNight: saved.quietNight !== false,
  };
};

export const feedsOf = (settings: NudgeSettings) => (settings.packages.length ? settings.packages : usageStats.DEFAULT_FEEDS);

/** Hands the settings to the phone and starts or stops the watcher to match. False when it could not start. */
export function applyNudge(settings: NudgeSettings): boolean {
  if (!usageStats.isSupported) return false;
  usageStats.configureWatch({
    thresholdMin: settings.thresholdMin,
    packages: feedsOf(settings),
    quietStartMin: settings.quietNight ? 22 * 60 : -1,
    quietEndMin: settings.quietNight ? 7 * 60 : -1,
  });
  if (!settings.enabled) {
    usageStats.stopWatch();
    return true;
  }
  try {
    usageStats.startWatch();
    return true;
  } catch {
    return false;
  }
}

type Props = {
  settings: NudgeSettings;
  onChange: (next: NudgeSettings) => void;
  onBack: () => void;
};

export function NudgeSettingsScreen({ settings, onChange, onBack }: Props) {
  const [access, setAccess] = useState(usageStats.hasAccess());
  const [notify, setNotify] = useState(usageStats.notificationsEnabled());
  const [note, setNote] = useState('');
  const apps = usageStats.installedApps(usageStats.DEFAULT_FEEDS);
  const chosen = new Set(feedsOf(settings));

  // Coming back from Settings: look again.
  const recheck = useCallback(() => {
    setAccess(usageStats.hasAccess());
    setNotify(usageStats.notificationsEnabled());
  }, []);
  useEffect(() => {
    const watcher = AppState.addEventListener('change', (state) => { if (state === 'active') recheck(); });
    return () => watcher.remove();
  }, [recheck]);

  const update = (patch: Partial<NudgeSettings>) => {
    const next = { ...settings, ...patch };
    onChange(next);
    if (!applyNudge(next) && next.enabled) {
      onChange({ ...next, enabled: false });
      setNote('เปิดไม่ได้ ลองเปิดสิทธิ์ดูเวลาใช้งานก่อน');
    }
  };

  const turnOn = async () => {
    setNote('');
    if (!usageStats.hasAccess()) {
      setNote('ต้องเปิดสิทธิ์ดูเวลาใช้งานก่อน');
      return;
    }
    const allowed = await askNotificationPermission();
    setNotify(allowed);
    if (!allowed) {
      setNote('ต้องอนุญาตการแจ้งเตือน ถึงจะสะกิดได้');
      return;
    }
    update({ enabled: true });
  };

  const toggleApp = (pkg: string) => {
    const next = new Set(chosen);
    if (next.has(pkg)) next.delete(pkg); else next.add(pkg);
    if (next.size === 0) {
      setNote('เลือกไว้อย่างน้อย 1 แอปนะ');
      return;
    }
    update({ packages: [...next] });
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Tap onPress={onBack} style={styles.back}>
        <Feather name="arrow-left" size={17} color={theme.color.ink} />
        <Text style={styles.backText}>กลับ</Text>
      </Tap>
      <Text accessibilityRole="header" style={styles.title}>ตัวช่วยหยุดไถ</Text>
      <Text style={styles.body}>ถ้าไถแอปฟีดติดกันนานเกินที่ตั้งไว้ มือถือจะสั่นเตือนเบา ๆ กดแล้วไปพักหายใจ 20 วินาที ไม่ล็อก ไม่บล็อก ปิดแจ้งเตือนแล้วไถต่อได้เสมอ</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>แอปอ่านอะไรบ้าง</Text>
        <Line icon="check" text="แอปไหนเปิดอยู่ และเปิดมานานเท่าไร" />
        <Line icon="check" text="เก็บไว้ในมือถือเครื่องนี้เท่านั้น เพื่อนในทีมไม่เห็น" />
        <Line icon="x" text="ไม่อ่านข้อความ รูป หรือสิ่งที่อยู่บนจอ" />
        <Line icon="x" text="ไม่ส่งรายชื่อแอปขึ้นเซิร์ฟเวอร์" />
      </View>

      {!access && (
        <View style={styles.warn}>
          <Text style={styles.warnTitle}>ยังไม่ได้เปิดสิทธิ์ดูเวลาใช้งาน</Text>
          <Text style={styles.warnBody}>หา AETHER LINK ในหน้าที่เปิดขึ้นมา แล้วเปิดสวิตช์ เสร็จแล้วกดกลับมาที่แอป</Text>
          <Tap onPress={() => { try { usageStats.openAccessSettings(); } catch { setNote('เปิดหน้าตั้งค่าไม่ได้'); } }} style={styles.secondary}>
            <Text style={styles.secondaryText}>เปิดสิทธิ์</Text>
            <Feather name="external-link" size={16} color={theme.color.ink} />
          </Tap>
        </View>
      )}

      <Tap onPress={settings.enabled ? () => update({ enabled: false }) : turnOn} style={[styles.switchRow, settings.enabled && styles.switchRowOn]} role="switch" checked={settings.enabled}>
        <View style={styles.flexOne}>
          <Text style={styles.switchTitle}>{settings.enabled ? 'เปิดอยู่' : 'ปิดอยู่'}</Text>
          <Text style={styles.switchBody}>{settings.enabled ? 'มีแจ้งเตือนเงียบ ๆ ค้างไว้ในแถบด้านบน กดช่วยฉันหยุดไถได้จากทุกแอป' : 'แตะเพื่อเปิดตัวช่วย'}</Text>
        </View>
        <View style={[styles.knob, settings.enabled && styles.knobOn]}><View style={[styles.knobDot, settings.enabled && styles.knobDotOn]} /></View>
      </Tap>
      {note !== '' && <Text accessibilityLiveRegion="polite" style={styles.note}>{note}</Text>}
      {settings.enabled && !notify && <Text style={styles.note}>การแจ้งเตือนของแอปถูกปิดอยู่ เปิดได้ในการตั้งค่าของมือถือ</Text>}

      <Text style={styles.label}>สะกิดเมื่อไถติดกัน</Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {THRESHOLDS.map((value) => (
          <Tap key={value} role="radio" checked={settings.thresholdMin === value} onPress={() => update({ thresholdMin: value })} style={[styles.chip, settings.thresholdMin === value && styles.chipOn]}>
            <Text style={[styles.chipText, settings.thresholdMin === value && styles.chipTextOn]}>{value} นาที</Text>
          </Tap>
        ))}
      </View>
      <Text style={styles.helper}>เตือนไม่เกินวันละ 3 ครั้ง ห่างกันอย่างน้อย 30 นาที และไม่เตือนตอนทำภารกิจหรือพักจออยู่</Text>

      <Text style={styles.label}>แอปที่นับว่าเป็นฟีด</Text>
      {apps.length === 0 ? (
        <Text style={styles.helper}>ไม่เจอ TikTok, Instagram, Facebook, YouTube หรือ X ในเครื่องนี้</Text>
      ) : apps.map((app) => (
        <Tap key={app.packageName} role="checkbox" checked={chosen.has(app.packageName)} onPress={() => toggleApp(app.packageName)} style={styles.appRow}>
          <Text style={styles.appName}>{app.label}</Text>
          <View style={[styles.box, chosen.has(app.packageName) && styles.boxOn]}>{chosen.has(app.packageName) && <Feather name="check" size={14} color={theme.color.white} />}</View>
        </Tap>
      ))}

      <Tap onPress={() => update({ quietNight: !settings.quietNight })} role="checkbox" checked={settings.quietNight} style={styles.appRow}>
        <View style={styles.flexOne}><Text style={styles.appName}>ไม่ต้องเตือนตอนกลางคืน</Text><Text style={styles.helper}>22:00 ถึง 07:00</Text></View>
        <View style={[styles.box, settings.quietNight && styles.boxOn]}>{settings.quietNight && <Feather name="check" size={14} color={theme.color.white} />}</View>
      </Tap>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>เพิ่มปุ่มใน Quick Settings</Text>
        <Text style={styles.helper}>ปัดลงจากด้านบนสองครั้ง แตะรูปดินสอ แล้วลากปุ่ม "ช่วยฉันหยุดไถ" ขึ้นมา จากนั้นกดได้จากทุกแอป แม้ปิดตัวช่วยไว้</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>ถ้าแจ้งเตือนหายไปเอง</Text>
        <Text style={styles.helper}>มือถือบางยี่ห้อปิดแอปเพื่อประหยัดแบต ลองตั้งให้ AETHER LINK ทำงานได้ไม่จำกัด</Text>
        <Tap onPress={() => { if (!usageStats.openBatterySettings()) setNote('เปิดหน้าตั้งค่าแบตไม่ได้'); }} style={styles.secondary}>
          <Text style={styles.secondaryText}>ตั้งค่าแบตเตอรี่</Text>
          <Feather name="battery" size={16} color={theme.color.ink} />
        </Tap>
      </View>
    </ScrollView>
  );
}

function Line({ icon, text }: { icon: 'check' | 'x'; text: string }) {
  return <View style={styles.line}><Feather name={icon} size={16} color={theme.color.ink} /><Text style={styles.lineText}>{text}</Text></View>;
}

function Tap({ onPress, style, children, role = 'button', checked }: { onPress: () => void; style: StyleProp<ViewStyle>; children: ReactNode; role?: 'button' | 'radio' | 'checkbox' | 'switch'; checked?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessibilityRole={role} accessibilityState={checked === undefined ? undefined : { checked }} aria-checked={checked} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={({ pressed }) => [style, pressed && styles.pressed, focused && styles.focused]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.sm },
  back: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, marginLeft: -8, borderRadius: theme.radius.round },
  backText: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.strong },
  title: { color: theme.color.ink, fontSize: 30, lineHeight: 42, fontFamily: theme.font.display },
  body: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 24, fontFamily: theme.font.body },
  card: { gap: 6, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt },
  cardTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  lineText: { flex: 1, color: theme.color.inkSoft, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  warn: { gap: 6, padding: theme.space.md, borderRadius: theme.radius.field, borderWidth: 2, borderColor: theme.color.ink },
  warnTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  warnBody: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  switchRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: 2, borderColor: theme.color.rule },
  switchRowOn: { borderColor: theme.color.ink, backgroundColor: theme.sticker.lime },
  switchTitle: { color: theme.color.ink, fontSize: 18, lineHeight: 26, fontFamily: theme.font.display },
  switchBody: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, fontFamily: theme.font.body },
  knob: { width: 52, height: 30, borderRadius: theme.radius.round, padding: 3, backgroundColor: theme.color.rule, justifyContent: 'center' },
  knobOn: { backgroundColor: theme.color.ink },
  knobDot: { width: 24, height: 24, borderRadius: theme.radius.round, backgroundColor: theme.color.paperLift },
  knobDotOn: { alignSelf: 'flex-end' },
  flexOne: { flex: 1, minWidth: 0, gap: 2 },
  note: { color: theme.color.warning, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
  label: { marginTop: theme.space.sm, color: theme.color.ink, fontSize: 15, fontFamily: theme.font.strong },
  row: { flexDirection: 'row', gap: theme.space.xs },
  chip: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.field, borderWidth: 2, borderColor: theme.color.rule },
  chipOn: { borderColor: theme.color.ink, backgroundColor: theme.color.paperAlt },
  chipText: { color: theme.color.inkSoft, fontSize: 15, fontFamily: theme.font.body },
  chipTextOn: { color: theme.color.ink, fontFamily: theme.font.strong },
  helper: { color: theme.color.muted, fontSize: 13, lineHeight: 20, fontFamily: theme.font.body },
  appRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.xs, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: theme.color.rule },
  appName: { flex: 1, color: theme.color.ink, fontSize: 16, fontFamily: theme.font.body },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: theme.color.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: theme.color.ink },
  secondary: { minHeight: 46, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, marginTop: 4, paddingHorizontal: theme.space.md, borderRadius: theme.radius.round, borderWidth: 1.5, borderColor: theme.color.ink },
  secondaryText: { color: theme.color.ink, fontSize: 15, fontFamily: theme.font.strong },
  pressed: { opacity: 0.75 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 3 },
});
