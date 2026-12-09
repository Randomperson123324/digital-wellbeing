import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { lockState, startLock, stopLock, type LockState } from '../lib/screenLock';
import { theme } from '../theme';

// TEMPORARY, for the lock phone test only. Shown only in test builds on Android
// (the build sets EXPO_PUBLIC_TEST_BUILD); it is removed once the lock is on the break screen.
export const lockTestOn = Platform.OS === 'android' && (__DEV__ || process.env.EXPO_PUBLIC_TEST_BUILD === '1');

const stateText: Record<LockState, string> = {
  none: 'ยังไม่ได้ล็อก',
  pinned: 'ล็อกอยู่ (ออกได้ด้วยการกดค้างปุ่มย้อนกลับกับปุ่มแอปล่าสุด)',
  locked: 'ล็อกเต็มรูปแบบ',
  unsupported: 'รุ่นนี้ยังไม่มีตัวล็อก',
};

export function LockTest() {
  const [state, setState] = useState<LockState>(lockState());
  const [note, setNote] = useState('');

  // The phone may ask before pinning, so look again a moment later and keep watching.
  useEffect(() => {
    const timer = setInterval(() => setState(lockState()), 1000);
    return () => clearInterval(timer);
  }, []);

  const start = () => setNote(startLock() ? 'ส่งคำขอล็อกแล้ว ถ้าเครื่องถามให้กดยืนยัน' : 'ส่งคำขอไม่ได้');
  const stop = () => setNote(stopLock() ? 'ส่งคำขอปลดล็อกแล้ว' : 'ปลดล็อกไม่ได้');

  return (
    <View style={styles.box}>
      <Text style={styles.title}>ทดสอบล็อกจอ (เฉพาะรุ่นทดสอบ)</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>สถานะ: {stateText[state]}</Text>
      {note !== '' && <Text style={styles.body}>{note}</Text>}
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={start} style={styles.button}><Text style={styles.buttonText}>เริ่มล็อก</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={stop} style={styles.button}><Text style={styles.buttonText}>หยุดล็อก</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, borderWidth: 1, borderColor: theme.color.rule, backgroundColor: theme.color.paperLift },
  title: { color: theme.color.ink, fontSize: 15, lineHeight: 22, fontFamily: theme.font.strong },
  body: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 22, fontFamily: theme.font.body },
  row: { flexDirection: 'row', gap: theme.space.sm },
  button: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.control, borderWidth: 1.5, borderColor: theme.color.ink, backgroundColor: theme.color.paperLift },
  buttonText: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
});
