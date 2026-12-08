/* Hallmark · shape: app screen · genre: playful · theme: Sticker (deal 2/3) · nav: three-tab native bar · signature: personalized offline quest · states: onboarding, today, quest, usage, squad, progress · sticker: sheet, Noto Sans Thai · contrast: token pairs checked · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H4 E3 S4 R4 V4 · weakest: E, screenshot review unavailable; web export bundles cleanly */
/* Hallmark · finish-review: in-thread · source review only · screenshot render unavailable (puppeteer-core not installed) */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { NotoSansThai_400Regular, NotoSansThai_600SemiBold, NotoSansThai_700Bold } from '@expo-google-fonts/noto-sans-thai';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  StatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { interests, interestLabels, theme, type Interest } from './theme';
import { recommendQuest, type Quest } from './quests';

type Tab = 'today' | 'squad' | 'progress';
type StoredState = {
  tutorialSeen: boolean;
  interests: Interest[];
  appName: string;
  dateKey: string;
  usageIsSample: boolean;
  goal: number;
  usage: number;
  xp: number;
  squadXp: number;
  completed: { title: string; xp: number }[];
  squadName: string;
  inviteCode: string;
};

const STORE_KEY = 'aether-link-local-state-v1';
const getDateKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const DEFAULTS: StoredState = {
  tutorialSeen: false,
  interests: [],
  appName: 'โซเชียลมีเดีย',
  dateKey: getDateKey(),
  usageIsSample: true,
  goal: 60,
  usage: 90,
  xp: 0,
  squadXp: 0,
  completed: [],
  squadName: '',
  inviteCode: '',
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    'Noto Sans Thai': NotoSansThai_400Regular,
    'Noto Sans Thai SemiBold': NotoSansThai_600SemiBold,
    'Noto Sans Thai Bold': NotoSansThai_700Bold,
  });
  const [data, setData] = useState<StoredState>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('today');
  const [screen, setScreen] = useState<'tabs' | 'tutorial' | 'onboarding' | 'usage' | 'quest'>('tutorial');
  const [selectedInterests, setSelectedInterests] = useState<Interest[]>(['Art', 'Walking']);
  const [minutesInput, setMinutesInput] = useState(String(DEFAULTS.usage));
  const [goalInput, setGoalInput] = useState(String(DEFAULTS.goal));
  const [appInput, setAppInput] = useState('โซเชียลมีเดีย');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [squadDraft, setSquadDraft] = useState('');
  const [sampleSquad, setSampleSquad] = useState(true);
  const [activeQuest, setActiveQuest] = useState<Quest | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as StoredState;
        const currentDay = saved.dateKey === getDateKey();
        setData({ ...DEFAULTS, ...saved, dateKey: getDateKey(), usage: currentDay ? saved.usage : 0, completed: currentDay ? saved.completed : [], squadXp: currentDay ? saved.squadXp : 0 });
        setSelectedInterests(saved.interests?.length ? saved.interests : ['Art', 'Walking']);
        setGoalInput(String(saved.goal ?? DEFAULTS.goal));
        setMinutesInput(String(saved.usage ?? DEFAULTS.usage));
        setAppInput(saved.appName ?? DEFAULTS.appName);
        setScreen(saved.interests?.length ? 'tabs' : saved.tutorialSeen ? 'onboarding' : 'tutorial');
        setSampleSquad(!saved.squadName);
      })
      .catch(() => setScreen('onboarding'))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready && (data.interests.length || data.tutorialSeen)) {
      AsyncStorage.setItem(STORE_KEY, JSON.stringify(data)).catch(() => undefined);
    }
  }, [data, ready]);

  const quest = useMemo(() => recommendQuest(data.interests, 15), [data.interests]);
  const overGoal = data.usage > data.goal;
  const usagePercent = Math.min(data.usage / Math.max(data.goal, 1), 1);

  const saveInterests = () => {
    if (!selectedInterests.length) {
      Alert.alert('เลือกสิ่งที่ชอบสักอย่าง', 'เลือกความสนใจอย่างน้อยหนึ่งข้อ เพื่อแนะนำภารกิจให้ตรงกับคุณ');
      return;
    }
    setData((current) => ({ ...current, tutorialSeen: true, dateKey: getDateKey(), interests: selectedInterests }));
    setScreen('tabs');
  };

  const skipTutorial = () => {
    setData((current) => ({ ...current, tutorialSeen: true }));
    setScreen(data.interests.length ? 'tabs' : 'onboarding');
  };

  const toggleInterest = (interest: Interest) => {
    setSelectedInterests((current) => current.includes(interest)
      ? current.filter((item) => item !== interest)
      : [...current, interest]);
  };

  const saveUsage = () => {
    const minutes = Number(minutesInput);
    const goal = Number(goalInput);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      Alert.alert('ตรวจสอบจำนวนนาที', 'กรอกจำนวนเต็มตั้งแต่ 0 ถึง 1,440 นาที');
      return;
    }
    if (!Number.isInteger(goal) || goal < 1 || goal > 1440) {
      Alert.alert('ตรวจสอบเป้าหมายต่อวัน', 'กรอกจำนวนเต็มตั้งแต่ 1 ถึง 1,440 นาที');
      return;
    }
    Keyboard.dismiss();
    setData((current) => ({ ...current, dateKey: getDateKey(), usageIsSample: false, usage: minutes, goal, appName: appInput.trim() || 'โซเชียลมีเดีย' }));
    setScreen('tabs');
    setTab('today');
  };

  const openQuest = (nextQuest = quest) => {
    setActiveQuest(nextQuest);
    setScreen('quest');
  };

  const completeQuest = () => {
    if (!activeQuest) return;
    const reward = activeQuest.xp + (data.squadName || sampleSquad ? 10 : 0);
    setData((current) => ({
      ...current,
      xp: current.xp + reward,
      squadXp: current.squadXp + reward,
      completed: [...current.completed, { title: activeQuest.title, xp: reward }],
    }));
    setActiveQuest(null);
    setScreen('tabs');
    setTab('progress');
  };

  const createSquad = () => {
    const name = squadDraft.trim();
    if (!name) {
      Alert.alert('ตั้งชื่อทีมของคุณ', 'ใส่ชื่อทีมก่อนสร้างทีมในตัวอย่างนี้');
      return;
    }
    const code = `AETHER-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setData((current) => ({ ...current, squadName: name, inviteCode: code }));
    setSampleSquad(false);
    setSquadDraft('');
    Keyboard.dismiss();
  };

  if (!ready || (!fontsLoaded && !fontError)) {
    return <View style={styles.loading}><ActivityIndicator color={theme.color.accent} /><Text style={styles.loadingText}>กำลังเตรียมพื้นที่ของคุณ…</Text></View>;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      {screen === 'tutorial' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap}>
          <Brand />
          <View style={styles.onboardingCopy}>
            <Text style={styles.onboardingTitle}>เริ่มต้นง่าย ๆ{ '\n' }ใน 3 ขั้น</Text>
            <Text style={styles.body}>AETHER LINK ช่วยเปลี่ยนช่วงพักจากหน้าจอให้เป็นเวลาทำสิ่งที่คุณชอบ</Text>
          </View>
          <View style={styles.noteBand}><Feather name="heart" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>1 · เลือกสิ่งที่ชอบ</Text><Text style={styles.noteBandText}>เพื่อให้เราแนะนำภารกิจที่เหมาะกับคุณ</Text></View></View>
          <View style={styles.noteBand}><Feather name="edit-3" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>2 · บันทึกเวลาเอง</Text><Text style={styles.noteBandText}>ดูเวลาใช้จากโทรศัพท์แล้วกรอกในแอปได้ทุกวัน</Text></View></View>
          <View style={styles.noteBand}><Feather name="sun" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>3 · ทำภารกิจและสะสม XP</Text><Text style={styles.noteBandText}>ทำกิจกรรมนอกหน้าจอคนเดียวหรือชวนเพื่อน</Text></View></View>
          <Button label={data.interests.length ? 'กลับไปใช้แอป' : 'เริ่มต้นใช้งาน'} icon="arrow-right" onPress={skipTutorial} />
          <Pressable accessibilityRole="button" onPress={skipTutorial} style={styles.skipButton}><Text style={styles.skipText}>ข้ามบทสอน</Text></Pressable>
          <Text style={styles.demoNote}>MVP นี้ยังไม่อ่านเวลาใช้หรือเชื่อมทีมกับอุปกรณ์อื่นโดยอัตโนมัติ</Text>
        </ScrollView>
      ) : screen === 'onboarding' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap} keyboardShouldPersistTaps="handled">
          <Brand />
          <View style={styles.onboardingCopy}>
            <Text style={styles.onboardingTitle}>คืนเวลาให้{ '\n' }ชีวิตจริง</Text>
            <Text style={styles.body}>เลือกกิจกรรมที่ชอบ แล้วเปลี่ยนช่วงพักจากหน้าจอให้เป็นเวลาของคุณ</Text>
          </View>
          <Text style={styles.sectionTitle}>คุณชอบทำอะไร?</Text>
          <Text style={styles.helper}>เลือกได้มากกว่าหนึ่งอย่าง</Text>
          <View style={styles.chipWrap}>
            {interests.map((interest) => (
              <ChoiceChip key={interest} label={interestLabels[interest]} selected={selectedInterests.includes(interest)} onPress={() => toggleInterest(interest)} />
            ))}
          </View>
          <Button label="เริ่มเลือกภารกิจ" icon="arrow-right" onPress={saveInterests} />
          <Text style={styles.demoNote}>เวลาใช้หน้าจอเริ่มจากข้อมูลตัวอย่าง และยังไม่เชื่อมกับข้อมูลในโทรศัพท์</Text>
        </ScrollView>
      ) : screen === 'usage' ? (
        <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
          <BackButton label="วันนี้" onPress={() => setScreen('tabs')} />
          <Text style={styles.screenTitle}>เวลาใช้หน้าจอ</Text>
          <Text style={styles.body}>กรอกเวลาที่เห็นในโทรศัพท์ แอปยังอ่านเวลาใช้โซเชียลให้อัตโนมัติไม่ได้</Text>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>แอปหรือหมวดหมู่</Text>
            <TextInput accessibilityLabel="แอปหรือหมวดหมู่" value={appInput} onChangeText={setAppInput} style={[styles.input, focusedField === 'app' && styles.inputFocused]} onFocus={() => setFocusedField('app')} onBlur={() => setFocusedField(null)} placeholder="โซเชียลมีเดีย" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>ใช้วันนี้ (นาที)</Text>
            <TextInput accessibilityLabel="ใช้วันนี้ (นาที)" value={minutesInput} onChangeText={setMinutesInput} style={[styles.input, focusedField === 'minutes' && styles.inputFocused]} onFocus={() => setFocusedField('minutes')} onBlur={() => setFocusedField(null)} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>เป้าหมายต่อวัน (นาที)</Text>
            <TextInput accessibilityLabel="เป้าหมายต่อวัน (นาที)" value={goalInput} onChangeText={setGoalInput} style={[styles.input, focusedField === 'goal' && styles.inputFocused]} onFocus={() => setFocusedField('goal')} onBlur={() => setFocusedField(null)} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
          </View>
          <View style={styles.noteBand}>
            <Feather name="info" size={17} color={theme.color.ink} />
            <Text style={styles.noteBandText}>ข้อมูลในตัวอย่างนี้บันทึกไว้บนอุปกรณ์เครื่องนี้</Text>
          </View>
          <Button label="บันทึกเวลาใช้วันนี้" icon="check" onPress={saveUsage} />
        </ScrollView>
      ) : screen === 'quest' && activeQuest ? (
        <ScrollView contentContainerStyle={styles.screenContent}>
          <BackButton label="วันนี้" onPress={() => setScreen('tabs')} />
          <View style={styles.questHero}>
            <Text style={styles.questNumber}>{activeQuest.duration}</Text>
          <Text style={styles.questNumberLabel}>นาทีพักจากหน้าจอ</Text>
          </View>
          <Text style={styles.screenTitle}>{activeQuest.title}</Text>
          <Text style={styles.body}>{activeQuest.description}</Text>
          <View style={styles.questSteps}>
            <Feather name="sun" size={20} color={theme.color.ink} />
            <Text style={styles.questStepText}>{activeQuest.action}</Text>
          </View>
          <View style={styles.rewardLine}>
            <Text style={styles.rewardLabel}>รางวัลภารกิจ</Text>
            <Text style={styles.rewardValue}>+{activeQuest.xp} XP</Text>
          </View>
          <Button label="ทำภารกิจสำเร็จ" icon="check-circle" onPress={completeQuest} />
          <Text style={styles.demoNote}>ภารกิจเลือกตามความสนใจและเวลาว่างของคุณ</Text>
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.screenContent} showsVerticalScrollIndicator={false}>
            <Brand />
            {tab === 'today' && (
              <>
                <View style={styles.greetingRow}>
                  <View style={styles.flexOne}>
                    <Text style={styles.screenTitle}>พักหน้าจอ{ '\n' }ไปทำสิ่งที่ชอบ</Text>
                    <Text style={styles.body}>พักจากการเลื่อนหน้าจอ แล้วทำกิจกรรมที่ชอบสักอย่าง</Text>
                  </View>
                  <View style={styles.samplePill}><Text style={styles.sampleText}>{data.usageIsSample ? 'ข้อมูลตัวอย่าง' : 'บันทึกเอง'}</Text></View>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setScreen('tutorial')} style={styles.inlineAction}><Feather name="help-circle" size={16} color={theme.color.ink} /><Text style={styles.inlineActionText}>วิธีใช้ AETHER LINK</Text></Pressable>

                <View style={styles.usagePanel}>
                  <View style={styles.usageTop}>
                    <View><Text style={styles.cardLabel}>{data.appName} วันนี้</Text><Text style={styles.usageFigure}>{data.usage}<Text style={styles.usageUnit}> นาที</Text></Text></View>
                    <View style={[styles.statusPill, overGoal ? styles.statusOver : styles.statusOk]}>
                      <Text style={[styles.statusText, overGoal ? styles.statusOverText : styles.statusOkText]}>{overGoal ? 'เกินเป้าหมายแล้ว' : 'ยังไม่เกินเป้าหมาย'}</Text>
                    </View>
                  </View>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(usagePercent * 100, 3)}%`, backgroundColor: overGoal ? theme.color.accent : theme.color.accentAlt }]} /></View>
                  <Text style={styles.goalLine}>เป้าหมายวันนี้ {data.goal} นาที</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="บันทึกเวลาใช้และแก้ไขเป้าหมาย" onFocus={() => setFocusedField('update')} onBlur={() => setFocusedField(null)} onPress={() => { setMinutesInput(String(data.usage)); setGoalInput(String(data.goal)); setScreen('usage'); }} style={({ pressed }) => [styles.textAction, pressed && styles.pressed, focusedField === 'update' && styles.focused]}>
                    <Feather name="edit-2" size={15} color={theme.color.ink} /><Text style={styles.textActionLabel}>แก้ไขเวลาใช้</Text><Feather name="arrow-up-right" size={15} color={theme.color.ink} />
                  </Pressable>
                </View>

                {overGoal && (
                  <View style={styles.breakBanner}>
                    <View style={styles.breakIcon}><Feather name="wind" size={20} color={theme.color.ink} /></View>
                    <View style={styles.flexOne}><Text style={styles.breakTitle}>ถึงเวลาออกไปทำสิ่งที่ชอบ</Text><Text style={styles.breakBody}>เลือกภารกิจสั้น ๆ สัก 15 นาที</Text></View>
                  </View>
                )}

                <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>ภารกิจที่เหมาะกับคุณ</Text><Text style={styles.interestTag}>{interestLabels[quest.interest]}</Text></View>
                <Pressable accessibilityRole="button" accessibilityLabel={`เปิดภารกิจ: ${quest.title}`} onFocus={() => setFocusedField('quest')} onBlur={() => setFocusedField(null)} onPress={() => openQuest()} style={({ pressed }) => [styles.questCard, pressed && styles.pressed, focusedField === 'quest' && styles.focused]}>
                  <View style={styles.questCardTop}><View style={styles.questMark}><Feather name="target" size={21} color={theme.color.ink} /></View><Text style={styles.questDuration}>{quest.duration} min</Text></View>
                  <Text style={styles.questCardTitle}>{quest.title}</Text>
                  <Text style={styles.questCardBody}>{quest.description}</Text>
                  <View style={styles.questCardBottom}><Text style={styles.xpText}>+{quest.xp} XP</Text><View style={styles.roundArrow}><Feather name="arrow-up-right" size={17} color={theme.color.white} /></View></View>
                </Pressable>

                <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>ชวนเพื่อนมาด้วยกัน</Text><Pressable accessibilityRole="button" onFocus={() => setFocusedField('squadTab')} onBlur={() => setFocusedField(null)} onPress={() => setTab('squad')} style={({ pressed }) => [styles.inlineAction, pressed && styles.pressed, focusedField === 'squadTab' && styles.focused]}><Text style={styles.inlineActionText}>ดูทีม</Text><Feather name="arrow-right" size={15} color={theme.color.ink} /></Pressable></View>
                <Pressable accessibilityRole="button" onFocus={() => setFocusedField('teaser')} onBlur={() => setFocusedField(null)} onPress={() => setTab('squad')} style={({ pressed }) => [styles.squadTeaser, pressed && styles.pressed, focusedField === 'teaser' && styles.focused]}>
                  <View style={styles.avatarStack}><View style={[styles.avatar, styles.avatarInk]}><Text style={styles.avatarInitial}>Y</Text></View><View style={[styles.avatar, styles.avatarPink]}><Text style={styles.avatarInitial}>+</Text></View></View>
                  <View style={styles.flexOne}><Text style={styles.teaserTitle}>ทำภารกิจไปด้วยกัน</Text><Text style={styles.teaserBody}>สร้างทีมแล้วชวนเพื่อนมาเริ่มด้วยกัน</Text></View><Feather name="chevron-right" size={18} color={theme.color.inkSoft} />
                </Pressable>
              </>
            )}

            {tab === 'squad' && (
              <>
                <Text style={styles.screenTitle}>ทำด้วยกันสนุกกว่า</Text>
                <Text style={styles.body}>ชวนเพื่อนมาพักจากหน้าจอ แล้วทำกิจกรรมด้วยกัน</Text>
                <View style={styles.squadPanel}>
                  <View style={styles.squadPanelTop}><Text style={styles.cardLabel}>{data.squadName ? 'ทีมของคุณ' : 'ตัวอย่างทีม'}</Text><View style={styles.samplePill}><Text style={styles.sampleText}>{data.squadName ? 'ในอุปกรณ์นี้' : 'ทีมตัวอย่าง'}</Text></View></View>
                  <Text style={styles.squadName}>{data.squadName || 'ทีมพักหน้าจอ'}</Text>
                  <View style={styles.membersRow}><View style={[styles.avatar, styles.avatarInk]}><Text style={styles.avatarInitial}>Y</Text></View><View style={[styles.avatar, styles.avatarPink]}><Text style={styles.avatarInitial}>+</Text></View><Text style={styles.memberLabel}>{data.squadName ? 'คุณ' : 'คุณและเพื่อน'}</Text></View>
                  <View style={styles.squadRule} />
                  <Text style={styles.cardLabel}>ภารกิจของทีม</Text>
                  <Text style={styles.squadQuestTitle}>{quest.title}</Text>
                  <Text style={styles.teaserBody}>ทำด้วยกัน แล้วบันทึก XP ของทีม</Text>
                  <Button label="ดูภารกิจของทีม" icon="arrow-right" onPress={() => openQuest()} compact />
                </View>
                <Text style={styles.sectionTitle}>สร้างทีมของคุณ</Text>
                <Text style={styles.helper}>ข้อมูลทีมในตัวอย่างนี้บันทึกไว้บนอุปกรณ์นี้</Text>
                <TextInput accessibilityLabel="ชื่อทีม" style={[styles.input, focusedField === 'squad' && styles.inputFocused]} onFocus={() => setFocusedField('squad')} onBlur={() => setFocusedField(null)} value={squadDraft} onChangeText={setSquadDraft} placeholder="ตั้งชื่อทีม" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
                <Button label="สร้างทีม" icon="users" onPress={createSquad} compact />
                {Boolean(data.inviteCode) && <Pressable accessibilityRole="button" onFocus={() => setFocusedField('invite')} onBlur={() => setFocusedField(null)} onPress={() => Alert.alert('รหัสเชิญ', `${data.inviteCode}\n\nตัวอย่างนี้ยังเชื่อมต่อกับอุปกรณ์อื่นไม่ได้`)} style={({ pressed }) => [styles.inviteButton, pressed && styles.pressed, focusedField === 'invite' && styles.focused]}><Feather name="share-2" size={17} color={theme.color.ink} /><Text style={styles.inviteText}>แสดงรหัสเชิญ</Text></Pressable>}
              </>
            )}

            {tab === 'progress' && (
              <>
                <Text style={styles.screenTitle}>ความก้าวหน้าของคุณ</Text>
                <Text style={styles.body}>ทุกภารกิจคือเวลาที่คุณเลือกใช้ไปกับสิ่งที่ชอบ</Text>
                <View style={styles.xpPanel}>
                  <View><Text style={[styles.cardLabel, styles.xpPanelLabel]}>XP ของคุณ</Text><Text style={styles.xpFigure}>{data.xp}</Text></View>
                  <View style={styles.xpBadge}><Feather name="award" size={24} color={theme.color.ink} /></View>
                </View>
                <View style={styles.progressStats}>
                  <View style={styles.statBlock}><Text style={styles.statValue}>{data.completed.length}</Text><Text style={styles.statLabel}>ภารกิจที่ทำแล้ว</Text></View>
                  <View style={styles.statRule} />
                  <View style={styles.statBlock}><Text style={styles.statValue}>{data.squadXp}</Text><Text style={styles.statLabel}>XP ของทีมวันนี้</Text></View>
                </View>
                <Text style={styles.sectionTitle}>บันทึกภารกิจ</Text>
                {data.completed.length ? [...data.completed].reverse().map((entry, index) => (
                  <View key={`${entry.title}-${index}`} style={styles.logRow}><View style={styles.logCheck}><Feather name="check" size={15} color={theme.color.ink} /></View><Text style={styles.logTitle}>{entry.title}</Text><Text style={styles.logXP}>+{entry.xp} XP</Text></View>
                )) : (
                  <View style={styles.emptyState}><View style={styles.emptyMark}><Feather name="sun" size={22} color={theme.color.ink} /></View><Text style={styles.emptyTitle}>ภารกิจแรกของคุณรออยู่</Text><Text style={styles.body}>เลือกสิ่งที่ชอบ แล้วลองใช้เวลากับมันสักนิด</Text><Button label="เลือกภารกิจ" icon="arrow-right" onPress={() => { setTab('today'); openQuest(); }} compact /></View>
                )}
                <View style={styles.noteBand}><Feather name="smartphone" size={17} color={theme.color.ink} /><Text style={styles.noteBandText}>ความก้าวหน้าบันทึกไว้บนอุปกรณ์นี้</Text></View>
              </>
            )}
          </ScrollView>
          <View accessibilityRole="tabbar" accessibilityLabel="เมนูหลัก" style={styles.tabBar}>
            <TabButton label="วันนี้" icon="sun" selected={tab === 'today'} onPress={() => setTab('today')} />
            <TabButton label="ทีม" icon="users" selected={tab === 'squad'} onPress={() => setTab('squad')} />
            <TabButton label="ความก้าวหน้า" icon="activity" selected={tab === 'progress'} onPress={() => setTab('progress')} />
          </View>
        </>
      )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Brand() {
  return <View style={styles.brand}><View style={styles.brandMark}><Feather name="link-2" size={17} color={theme.color.ink} /></View><Text style={styles.brandName}>AETHER LINK</Text><Text style={styles.brandNote}>เวลาเป็นของคุณ</Text></View>;
}

function ChoiceChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.choiceChip, selected && styles.choiceChipSelected, pressed && styles.pressed, focused && styles.focused]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>{selected && <Feather name="check" size={15} color={theme.color.white} />}</Pressable>;
}

function Button({ label, icon, onPress, compact = false, disabled = false }: { label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; compact?: boolean; disabled?: boolean }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} hitSlop={{ top: 2, bottom: 2 }} onPress={onPress} style={({ pressed }) => [styles.primaryButton, compact && styles.primaryButtonCompact, pressed && styles.buttonPressed, focused && styles.buttonFocused, disabled && styles.buttonDisabled]}><Text style={styles.primaryText}>{label}</Text><Feather name={icon} size={18} color={theme.color.white} /></Pressable>;
}

function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.backButton, pressed && styles.pressed, focused && styles.focused]}><Feather name="arrow-left" size={17} color={theme.color.ink} /><Text style={styles.backText}>{label}</Text></Pressable>;
}

function TabButton({ label, icon, selected, onPress }: { label: string; icon: keyof typeof Feather.glyphMap; selected: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.tabItem, selected && styles.tabItemSelected, pressed && styles.pressed, focused && styles.tabFocused]}><Feather name={icon} size={19} color={selected ? theme.color.ink : theme.color.muted} /><Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.paper },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md, backgroundColor: theme.color.paper },
  loadingText: { color: theme.color.inkSoft, fontSize: 16, fontFamily: theme.font.body },
  screenContent: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: theme.space.lg, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.md },
  onboardingWrap: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', paddingHorizontal: theme.space.lg, paddingTop: theme.space.xl, paddingBottom: theme.space.xl, gap: theme.space.md },
  skipButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', paddingHorizontal: theme.space.md },
  skipText: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.medium, textDecorationLine: 'underline' },
  brand: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, marginBottom: theme.space.md },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: theme.color.accentAlt, alignItems: 'center', justifyContent: 'center', borderColor: theme.color.white, borderWidth: 3, shadowColor: theme.color.ink, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
  brandName: { color: theme.color.ink, fontSize: 15, fontFamily: theme.font.display, textTransform: 'uppercase', letterSpacing: 0.3 },
  brandNote: { marginLeft: 'auto', color: theme.color.muted, fontSize: 13, fontFamily: theme.font.medium },
  onboardingCopy: { paddingTop: theme.space.xl, paddingBottom: theme.space.md, gap: theme.space.sm },
  onboardingTitle: { color: theme.color.ink, fontSize: 36, lineHeight: 40, fontFamily: theme.font.display, textTransform: 'uppercase' },
  screenTitle: { color: theme.color.ink, fontSize: 30, lineHeight: 35, fontFamily: theme.font.display, textTransform: 'uppercase' },
  body: { color: theme.color.inkSoft, fontSize: 16, lineHeight: 24, fontFamily: theme.font.body },
  helper: { color: theme.color.muted, fontSize: 14, lineHeight: 20, fontFamily: theme.font.body },
  sectionTitle: { color: theme.color.ink, fontSize: 21, lineHeight: 27, fontFamily: theme.font.display, textTransform: 'uppercase' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, paddingVertical: theme.space.sm },
  choiceChip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: theme.space.md, borderRadius: theme.radius.control, borderWidth: 2, borderColor: theme.color.rule, backgroundColor: theme.color.paperLift },
  choiceChipSelected: { borderColor: theme.color.ink, backgroundColor: theme.color.ink },
  choiceText: { color: theme.color.ink, fontSize: 15, fontFamily: theme.font.medium },
  choiceTextSelected: { color: theme.color.white },
  primaryButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.control, borderWidth: 5, borderColor: theme.color.white, backgroundColor: theme.color.accentDeep, shadowColor: theme.color.ink, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
  primaryButtonCompact: { minHeight: 40, alignSelf: 'flex-start', marginTop: theme.space.md, paddingHorizontal: theme.space.md },
  primaryText: { color: theme.color.white, fontSize: 16, fontFamily: theme.font.strong },
  buttonPressed: { transform: [{ translateY: 2 }], shadowOffset: { width: 2, height: 2 } },
  buttonFocused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  buttonDisabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  demoNote: { color: theme.color.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: theme.space.sm, paddingTop: theme.space.sm, fontFamily: theme.font.body },
  greetingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.sm, paddingTop: theme.space.sm, paddingBottom: theme.space.xs },
  flexOne: { flex: 1, minWidth: 0, gap: 4 },
  samplePill: { alignSelf: 'flex-start', borderRadius: theme.radius.control, backgroundColor: theme.color.accentAlt, paddingHorizontal: 10, paddingVertical: 6 },
  sampleText: { color: theme.color.ink, fontSize: 12, fontFamily: theme.font.strong },
  usagePanel: { padding: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.paperLift, borderColor: theme.color.white, borderWidth: 5, shadowColor: theme.color.ink, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation, gap: theme.space.sm },
  usageTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm },
  cardLabel: { color: theme.color.muted, fontSize: 13, lineHeight: 18, fontFamily: theme.font.medium },
  usageFigure: { color: theme.color.ink, fontSize: 40, lineHeight: 45, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  usageUnit: { color: theme.color.inkSoft, fontSize: 16, fontFamily: theme.font.medium },
  statusPill: { borderRadius: theme.radius.control, paddingVertical: 7, paddingHorizontal: 10 },
  statusOver: { backgroundColor: theme.color.accentPale },
  statusOk: { backgroundColor: theme.color.successPale },
  statusText: { fontSize: 12, fontFamily: theme.font.strong },
  statusOverText: { color: theme.color.accentDeep },
  statusOkText: { color: theme.color.success },
  progressTrack: { height: 10, borderRadius: 8, backgroundColor: theme.color.paperAlt, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8 },
  goalLine: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.body },
  textAction: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, borderRadius: theme.radius.field },
  textActionLabel: { color: theme.color.ink, fontFamily: theme.font.medium, fontSize: 14 },
  breakBanner: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.accentAlt },
  breakIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: theme.color.paperLift },
  breakTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 21, fontFamily: theme.font.strong },
  breakBody: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 20, fontFamily: theme.font.body },
  sectionHeader: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm, marginTop: theme.space.sm },
  interestTag: { color: theme.color.ink, backgroundColor: theme.color.accentAlt, paddingHorizontal: 11, paddingVertical: 6, borderRadius: theme.radius.control, fontSize: 13, fontFamily: theme.font.strong },
  questCard: { padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: 5, borderColor: theme.color.white, backgroundColor: theme.color.accentPale, shadowColor: theme.color.ink, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
  questCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  questMark: { width: 42, height: 42, borderRadius: 15, backgroundColor: theme.color.accentAlt, alignItems: 'center', justifyContent: 'center' },
  questDuration: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  questCardTitle: { color: theme.color.ink, fontSize: 23, lineHeight: 28, fontFamily: theme.font.display, textTransform: 'uppercase', marginTop: theme.space.md },
  questCardBody: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 22, marginTop: 4, fontFamily: theme.font.body },
  questCardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: theme.space.md },
  xpText: { color: theme.color.accentDeep, fontSize: 15, fontFamily: theme.font.strong },
  roundArrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.ink },
  inlineAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, borderRadius: theme.radius.field },
  inlineActionText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  squadTeaser: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.color.rule },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 36, height: 36, borderRadius: 18, borderColor: theme.color.paper, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  avatarInk: { backgroundColor: theme.color.ink },
  avatarPink: { backgroundColor: theme.color.accentDeep, marginLeft: -9 },
  avatarInitial: { color: theme.color.white, fontSize: 13, fontWeight: '800' },
  teaserTitle: { color: theme.color.ink, fontSize: 15, lineHeight: 20, fontFamily: theme.font.strong },
  teaserBody: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 20, fontFamily: theme.font.body },
  tabBar: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: theme.color.rule, backgroundColor: theme.color.paper, paddingTop: 7, paddingBottom: 4, paddingHorizontal: theme.space.sm },
  tabItem: { minWidth: 82, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: theme.radius.field },
  tabItemSelected: { backgroundColor: theme.color.accentAlt },
  tabLabel: { color: theme.color.muted, fontSize: 12, fontFamily: theme.font.medium },
  tabLabelSelected: { color: theme.color.ink, fontFamily: theme.font.strong },
  tabFocused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  fieldGroup: { gap: theme.space.xs, marginTop: theme.space.sm },
  fieldLabel: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.strong },
  input: { minHeight: 44, paddingHorizontal: theme.space.md, borderWidth: 2, borderColor: theme.color.ink, borderRadius: theme.radius.field, backgroundColor: theme.color.paperLift, color: theme.color.ink, fontSize: 17, fontFamily: theme.font.body },
  inputFocused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  noteBand: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt, marginVertical: theme.space.sm },
  noteBandText: { flex: 1, color: theme.color.inkSoft, fontSize: 14, lineHeight: 20 },
  backButton: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, borderRadius: theme.radius.field },
  backText: { color: theme.color.ink, fontSize: 14, fontWeight: '700' },
  questHero: { minHeight: 150, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.card, backgroundColor: theme.color.accentAlt, borderWidth: 5, borderColor: theme.color.white },
  questNumber: { color: theme.color.ink, fontSize: 66, lineHeight: 72, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  questNumberLabel: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  questSteps: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, borderBottomWidth: 1, borderBottomColor: theme.color.rule },
  questStepText: { flex: 1, color: theme.color.inkSoft, fontSize: 15, lineHeight: 22, fontFamily: theme.font.body },
  rewardLine: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: theme.color.rule, marginBottom: theme.space.sm },
  rewardLabel: { color: theme.color.inkSoft, fontSize: 15, fontFamily: theme.font.body },
  rewardValue: { color: theme.color.ink, fontSize: 18, fontFamily: theme.font.strong },
  squadPanel: { padding: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.accentAlt, gap: theme.space.sm, marginTop: theme.space.lg },
  squadPanelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  squadName: { color: theme.color.ink, fontSize: 27, lineHeight: 32, fontFamily: theme.font.display, textTransform: 'uppercase' },
  membersRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 4 },
  memberLabel: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.medium, marginLeft: 4 },
  squadRule: { height: 1, backgroundColor: theme.color.ink, opacity: 0.2, marginVertical: theme.space.xs },
  squadQuestTitle: { color: theme.color.ink, fontSize: 19, lineHeight: 25, fontFamily: theme.font.strong },
  inviteButton: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.sm, borderRadius: theme.radius.field },
  inviteText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  xpPanel: { minHeight: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: theme.space.lg, borderRadius: theme.radius.card, borderWidth: 5, borderColor: theme.color.white, backgroundColor: theme.color.accentDeep, shadowColor: theme.color.ink, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation, marginTop: theme.space.lg },
  xpPanelLabel: { color: theme.color.white },
  xpFigure: { color: theme.color.white, fontSize: 58, lineHeight: 66, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  xpBadge: { width: 54, height: 54, borderRadius: 20, backgroundColor: theme.color.accentAlt, alignItems: 'center', justifyContent: 'center' },
  progressStats: { flexDirection: 'row', alignItems: 'center', paddingVertical: theme.space.md, borderBottomWidth: 1, borderBottomColor: theme.color.rule, marginBottom: theme.space.md },
  statBlock: { flex: 1, alignItems: 'flex-start', gap: 2, paddingHorizontal: theme.space.sm },
  statValue: { color: theme.color.ink, fontSize: 26, lineHeight: 32, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  statLabel: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.body },
  statRule: { height: 40, width: 1, backgroundColor: theme.color.rule },
  logRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.color.rule },
  logCheck: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.accentAlt },
  logTitle: { flex: 1, color: theme.color.ink, fontSize: 15, fontFamily: theme.font.medium },
  logXP: { color: theme.color.success, fontSize: 14, fontFamily: theme.font.strong },
  emptyState: { alignItems: 'flex-start', gap: theme.space.sm, paddingVertical: theme.space.lg },
  emptyMark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: theme.color.accentAlt },
  emptyTitle: { color: theme.color.ink, fontSize: 18, fontFamily: theme.font.strong },
});
