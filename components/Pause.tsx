import Feather from '@expo/vector-icons/Feather';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, Vibration, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '../theme';

// "ช่วยฉันหยุดไถ": a 20-second pause that starts by itself the moment the player arrives.
// Calm on purpose (humane design): cream and ink only, no lime or pink, one slow breathing circle.
export const PAUSE_SECONDS = 20;
const BREATH_SECONDS = 4;
// An original 8-second wave loop (made for this app): it swells for 4 seconds and falls for 4, with the breath.
const WAVES = require('../assets/sounds/waves.wav');

type PauseScreenProps = {
  /** Called once per finished pause, never for one that was left early. */
  onFinished: () => void;
  onQuest: () => void;
  onLeave: () => void;
  /** What a finished pause earns, shown after it ends. Empty when it earns nothing extra. */
  reward?: string;
  /** Soft wave sound during the pause. Off unless the player turned it on. */
  soundOn: boolean;
  onToggleSound: () => void;
};

export function PauseScreen({ onFinished, onQuest, onLeave, reward, soundOn, onToggleSound }: PauseScreenProps) {
  const [round, setRound] = useState(0);
  const [left, setLeft] = useState(PAUSE_SECONDS);
  const [reduceMotion, setReduceMotion] = useState(false);
  const breath = useRef(new Animated.Value(0)).current;
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const done = left === 0;
  const player = useAudioPlayer(WAVES);

  // The phone's silent switch wins (iPhone), and nothing plays once the app is in the background.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false }).catch(() => undefined);
  }, []);

  // Waves only while the pause runs, from the start of a breath, and never after it ends.
  useEffect(() => {
    try {
      player.loop = true;
      player.volume = 0.6;
      if (soundOn && !done) {
        player.seekTo(((PAUSE_SECONDS - left) % (BREATH_SECONDS * 2))).catch(() => undefined);
        player.play();
      } else {
        player.pause();
      }
    } catch {
      // No sound is fine: the pause works without it.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn, done, round, player]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setReduceMotion(value); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  // Counted from the clock, so a slow phone or a locked screen never stretches the 20 seconds.
  useEffect(() => {
    const endsAt = Date.now() + PAUSE_SECONDS * 1000;
    setLeft(PAUSE_SECONDS);
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) {
        clearInterval(timer);
        // A gentle double buzz, so a phone put down still says the pause is over.
        if (Platform.OS !== 'web') Vibration.vibrate([0, 120, 80, 120]);
        finishedRef.current();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [round]);

  // In for 4 seconds, out for 4: the circle grows and shrinks with the words.
  useEffect(() => {
    if (done || reduceMotion) { breath.stopAnimation(); breath.setValue(0); return; }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: BREATH_SECONDS * 1000, easing: ease, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(breath, { toValue: 0, duration: BREATH_SECONDS * 1000, easing: ease, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [done, reduceMotion, round, breath]);

  const elapsed = PAUSE_SECONDS - left;
  const breathingIn = Math.floor(elapsed / BREATH_SECONDS) % 2 === 0;
  const scale = breath.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Tap onPress={onLeave} style={styles.back} label="กลับหน้าวันนี้">
        <Feather name="arrow-left" size={17} color={theme.color.ink} />
        <Text style={styles.backText}>กลับ</Text>
      </Tap>

      <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.circle, { transform: [{ scale: done ? 1 : scale }] }]}>
          {done ? <Feather name="check" size={40} color={theme.color.ink} /> : <Text style={styles.breathWord}>{breathingIn ? 'หายใจเข้า' : 'หายใจออก'}</Text>}
        </Animated.View>
      </View>

      <Tap onPress={onToggleSound} style={styles.soundToggle} label={soundOn ? 'ปิดเสียงคลื่น' : 'เปิดเสียงคลื่น'}>
        <Feather name={soundOn ? 'volume-2' : 'volume-x'} size={16} color={theme.color.ink} />
        <Text style={styles.soundText}>เสียงคลื่น {soundOn ? 'เปิด' : 'ปิด'}</Text>
      </Tap>

      <Text style={styles.kicker}>รู้ตัวแล้ว นั่นคือก้าวแรก</Text>
      <Text accessibilityRole="header" style={styles.title}>{done ? 'หยุดได้แล้ว' : 'วางมือถือลง\nแล้วหายใจช้า ๆ'}</Text>
      <Text style={styles.body}>
        {done
          ? `เก่งมาก${reward ? ` ${reward}` : ''} อยากทำอะไรต่อก็เลือกได้เลย`
          : `นับให้แล้ว ${PAUSE_SECONDS} วินาที ครบแล้วเครื่องจะสั่นเบา ๆ`}
      </Text>

      <View style={styles.timerRow}>
        <Text accessibilityRole="timer" accessibilityLiveRegion={done ? 'polite' : 'none'} style={styles.timer}>0:{String(left).padStart(2, '0')}</Text>
        <Text style={styles.timerNote}>{done ? 'ครบแล้ว' : 'เวลาให้ตัวเอง'}</Text>
      </View>

      <Tap onPress={onQuest} style={styles.option}>
        <View style={styles.optionText}><Text style={styles.optionTitle}>ทำภารกิจสั้น ๆ</Text><Text style={styles.optionBody}>ไปทำสิ่งที่ชอบแทนการไถ</Text></View>
        <Feather name="arrow-right" size={18} color={theme.color.ink} />
      </Tap>
      {done && (
        <Tap onPress={() => setRound((value) => value + 1)} style={styles.option}>
          <View style={styles.optionText}><Text style={styles.optionTitle}>พักอีก {PAUSE_SECONDS} วิ</Text><Text style={styles.optionBody}>ยังอยากนิ่ง ๆ อีกหน่อย</Text></View>
          <Feather name="rotate-ccw" size={18} color={theme.color.ink} />
        </Tap>
      )}
      <Tap onPress={onLeave} style={styles.option}>
        <View style={styles.optionText}><Text style={styles.optionTitle}>ยังไม่พร้อมก็ไม่เป็นไร</Text><Text style={styles.optionBody}>กลับหน้าวันนี้ได้</Text></View>
        <Feather name="corner-down-left" size={18} color={theme.color.ink} />
      </Tap>
      <Text style={styles.hint}>รู้ตัวและหยุดได้หนึ่งครั้ง ก็นับแล้ว</Text>
    </ScrollView>
  );
}

function Tap({ onPress, style, label, children }: { onPress: () => void; style: StyleProp<ViewStyle>; label?: string; children: ReactNode }) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={({ pressed }) => [style, pressed && styles.pressed, focused && styles.focused]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.sm, backgroundColor: theme.color.paper },
  back: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, marginLeft: -8, borderRadius: theme.radius.round },
  backText: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.strong },
  stage: { height: 210, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.card, backgroundColor: theme.color.paperAlt },
  circle: { width: 168, height: 168, borderRadius: theme.radius.round, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.paperLift, borderWidth: 2, borderColor: theme.color.rule },
  breathWord: { color: theme.color.ink, fontSize: 18, lineHeight: 28, fontFamily: theme.font.strong },
  soundToggle: { minHeight: 44, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, marginTop: -4, borderRadius: theme.radius.round, borderWidth: 1.5, borderColor: theme.color.rule },
  soundText: { color: theme.color.ink, fontSize: 13, fontFamily: theme.font.strong },
  kicker: { marginTop: theme.space.xs, color: theme.color.muted, fontSize: 13, lineHeight: 20, fontFamily: theme.font.strong },
  title: { color: theme.color.ink, fontSize: 28, lineHeight: 40, fontFamily: theme.font.display },
  body: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 24, fontFamily: theme.font.body },
  timerRow: { flexDirection: 'row', alignItems: 'baseline', gap: theme.space.sm, paddingVertical: theme.space.sm, borderTopWidth: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: theme.color.rule },
  timer: { color: theme.color.ink, fontSize: 32, lineHeight: 44, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  timerNote: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.body },
  option: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.field, borderWidth: 1.5, borderColor: theme.color.rule },
  optionText: { flex: 1, minWidth: 0, gap: 2 },
  optionTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  optionBody: { color: theme.color.muted, fontSize: 13, lineHeight: 20, fontFamily: theme.font.body },
  hint: { color: theme.color.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', paddingTop: theme.space.xs, fontFamily: theme.font.body },
  pressed: { opacity: 0.75 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 3 },
});
