import Feather from '@expo/vector-icons/Feather';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '../theme';

export const ZEN_MINUTES = [15, 30, 60] as const;
export type ZenMinutes = (typeof ZEN_MINUTES)[number];

type ZenScreenProps = {
  /** When the running break ends, on this phone's clock. Null when no break is running. */
  endsAt: number | null;
  /** Set when a break cannot start now, for example while a quest is running. */
  blocked?: string;
  /** Says who can see the break, when anyone can. */
  sharedNote?: string;
  onStart: (minutes: ZenMinutes) => void;
  /** Ends the break, early or after the time is up. There is no penalty either way. */
  onStop: () => void;
  onBack: () => void;
};

const secondsUntil = (endsAt: number | null) => (endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function ZenScreen({ endsAt, blocked, sharedNote, onStart, onStop, onBack }: ZenScreenProps) {
  const [minutes, setMinutes] = useState<ZenMinutes>(ZEN_MINUTES[0]);
  const [, setTick] = useState(0);
  const running = endsAt !== null;
  // Worked out from the clock, so it stays right after a lock or a reload.
  const secondsLeft = secondsUntil(endsAt);

  useEffect(() => {
    if (endsAt === null) return;
    const redraw = () => setTick((value) => value + 1);
    const timer = setInterval(redraw, 1000);
    const watcher = AppState.addEventListener('change', (state) => { if (state === 'active') redraw(); });
    return () => { clearInterval(timer); watcher.remove(); };
  }, [endsAt]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Tap onPress={onBack} style={styles.back}>
        <Feather name="arrow-left" size={17} color={theme.color.ink} />
        <Text style={styles.backText}>กลับหน้าเดิม</Text>
      </Tap>
      <Text style={styles.title}>พักจอ</Text>
      <Text style={styles.body}>วางมือถือ แล้วพักสายตาสักพัก</Text>

      <View style={styles.hero}>
        <Text style={styles.number}>{running ? clock(secondsLeft) : minutes}</Text>
        <Text style={styles.numberLabel}>{!running ? 'นาที' : secondsLeft > 0 ? 'เวลาที่เหลือ' : 'ครบเวลาแล้ว'}</Text>
      </View>

      {running ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {secondsLeft > 0 ? 'ปิดจอได้เลย เวลายังนับต่อ' : 'เก่งมาก พักครบแล้ว'}
          </Text>
          {secondsLeft > 0 ? (
            <Tap key="leave" onPress={onStop} style={[styles.button, styles.secondary]}>
              <Text style={[styles.buttonText, styles.secondaryText]}>ออกก่อน</Text>
              <Feather name="x" size={18} color={theme.color.ink} />
            </Tap>
          ) : (
            <Tap key="done" onPress={onStop} style={styles.button}>
              <Text style={styles.buttonText}>เสร็จแล้ว</Text>
              <Feather name="check" size={18} color={theme.color.white} />
            </Tap>
          )}
        </>
      ) : (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel="เลือกเวลาพัก" style={styles.choices}>
            {ZEN_MINUTES.map((value) => {
              const selected = value === minutes;
              return (
                <Tap key={value} role="radio" selected={selected} onPress={() => setMinutes(value)} style={[styles.choice, selected && styles.choiceOn]}>
                  <Text style={[styles.choiceText, selected && styles.choiceTextOn]}>{value} นาที</Text>
                </Tap>
              );
            })}
          </View>
          {blocked ? <Text accessibilityLiveRegion="polite" style={styles.blocked}>{blocked}</Text> : null}
          <Tap onPress={() => onStart(minutes)} disabled={Boolean(blocked)} style={[styles.button, Boolean(blocked) && styles.disabled]}>
            <Text style={styles.buttonText}>เริ่มพักจอ</Text>
            <Feather name="play" size={18} color={theme.color.white} />
          </Tap>
          <Text style={styles.note}>แอปไม่ได้ล็อกเครื่อง ออกเมื่อไหร่ก็ได้</Text>
        </>
      )}
      {sharedNote ? <Text style={styles.note}>{sharedNote}</Text> : null}
    </ScrollView>
  );
}

type TapProps = {
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
  role?: 'button' | 'radio';
  selected?: boolean;
  disabled?: boolean;
};

function Tap({ onPress, style, children, role = 'button', selected, disabled = false }: TapProps) {
  const [focused, setFocused] = useState(false);
  const checked = role === 'radio' ? selected : undefined;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ disabled, checked }}
      aria-checked={checked}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [style, pressed && styles.pressed, focused && styles.focused]}
    >
      {children}
    </Pressable>
  );
}

// Sizes and colours match the quest screen in App.tsx.
const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: theme.space.md, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.md },
  back: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, marginLeft: -8, borderRadius: theme.radius.control },
  backText: { color: theme.color.ink, fontSize: 15, fontFamily: theme.font.body, textDecorationLine: 'underline', textDecorationColor: theme.color.accent },
  title: { color: theme.color.ink, fontSize: 32, lineHeight: 46, fontFamily: theme.font.display },
  body: { color: theme.color.inkSoft, fontSize: 16, lineHeight: 26, fontFamily: theme.font.body },
  hero: { minHeight: 220, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.space.lg, borderRadius: theme.radius.card, borderWidth: 5, borderColor: theme.color.paperLift, backgroundColor: theme.sticker.lime, boxShadow: theme.shadow.card, marginRight: 4, marginBottom: 5 },
  number: { color: theme.color.ink, fontSize: 88, lineHeight: 104, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  numberLabel: { color: theme.color.muted, fontSize: 14, fontFamily: theme.font.body },
  choices: { flexDirection: 'row', gap: theme.space.xs },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 2, borderColor: theme.color.rule, backgroundColor: theme.color.paperLift },
  choiceOn: { borderColor: theme.color.ink, backgroundColor: theme.color.paperAlt },
  choiceText: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 22, fontFamily: theme.font.body },
  choiceTextOn: { color: theme.color.ink, fontFamily: theme.font.strong },
  button: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.control, marginRight: 4, marginBottom: 5, backgroundColor: theme.color.accent, boxShadow: theme.shadow.button },
  buttonText: { color: theme.color.white, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  secondary: { minHeight: 48, marginRight: 0, marginBottom: 0, borderWidth: 1.5, borderColor: theme.color.ink, backgroundColor: 'transparent', boxShadow: 'none' },
  secondaryText: { color: theme.color.ink },
  note: { color: theme.color.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', fontFamily: theme.font.body },
  blocked: { color: theme.color.warning, fontSize: 14, lineHeight: 21, textAlign: 'center', fontFamily: theme.font.medium },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 2 },
});
