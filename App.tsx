/* Hallmark · shape: app screen · genre: playful · theme: Sticker (deal 2/3) · nav: three-tab native bar · signature: personalized offline quest · states: onboarding, today, quest, usage, squad, progress · sticker: sheet, Noto Sans Thai · contrast: token pairs checked · v2.0.0 */
/* Hallmark · pre-emit critique: P4 H4 E3 S4 R4 V4 · weakest: E, screenshot review unavailable; web export bundles cleanly */
/* Hallmark · copy and controls pass, system kept · web screenshots at 390 and 320 · waive 72 (40px button text spacing): owner asked to keep the look */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Feather from '@expo/vector-icons/Feather';
import { useFonts } from 'expo-font';
import { NotoSansThai_400Regular } from '@expo-google-fonts/noto-sans-thai/400Regular';
import { NotoSansThai_600SemiBold } from '@expo-google-fonts/noto-sans-thai/600SemiBold';
import { NotoSansThai_700Bold } from '@expo-google-fonts/noto-sans-thai/700Bold';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  StatusBar,
  Text,
  TextInput,
  Platform,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { interests, interestLabels, theme, type Interest } from './theme';
import { planOptions, quests, recommendQuest, triggerLabels, triggers, triggerWhen, type Quest, type Trigger } from './quests';
import * as sync from './lib/sync';
import { getTodayUsage, hasPermission, openSettings, screenTimeSupported, type TodayUsage } from './modules/screen-time';
import { MemberCard, ProfileSection } from './components/Profile';
import { addToStats, badges, cardFrom, defaultCard, earnedBadges, emptyStats, isBadgeId, levelFor, statsFrom, type BadgeId, type Member, type PlayerCard, type Stats } from './rewards';

type Tab = 'today' | 'squad' | 'progress';
type Mode = 'demo' | 'online';
/** The quest being timed. `endsAt` is on this phone's clock; `mode` keeps a demo timer out of online mode. */
type Running = { questId: string; endsAt: number; mode: Mode };
type FeatherIcon = keyof typeof Feather.glyphMap;
type StoredState = {
  /** Old installs have no mode: they load as 'demo'. */
  mode: Mode;
  tutorialSeen: boolean;
  interests: Interest[];
  appName: string;
  dateKey: string;
  usageIsSample: boolean;
  /** Android only: the minutes were read from the phone, not typed. Old saves do not have it. */
  usageAuto?: boolean;
  goal: number;
  usage: number;
  xp: number;
  squadXp: number;
  completed: { title: string; xp: number }[];
  squadName: string;
  inviteCode: string;
  /** Online only: how many people are in the real team. */
  squadMembers: number;
  /** The plan: when the scrolling usually starts (private, never on the team page) and the quest to do instead. */
  trigger: Trigger | '';
  planQuestId: string;
  running: Running | null;
  /** Lifetime counters for badges (demo mode; online asks the server). */
  stats: Stats;
  card: PlayerCard;
};

const STORE_KEY = 'aether-link-local-state-v1';
const getDateKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const DEFAULTS: StoredState = {
  mode: 'demo',
  tutorialSeen: false,
  interests: [],
  appName: 'โซเชียล',
  dateKey: getDateKey(),
  usageIsSample: true,
  goal: 60,
  usage: 90,
  xp: 0,
  squadXp: 0,
  completed: [],
  squadName: '',
  inviteCode: '',
  squadMembers: 0,
  trigger: '',
  planQuestId: '',
  running: null,
  stats: emptyStats,
  card: defaultCard,
};

// Saved or remote values are used only when this version of the app knows them.
const isTrigger = (value: unknown): value is Trigger => (triggers as unknown[]).includes(value);
const findQuest = (id: unknown) => quests.find((item) => item.id === id);
const runningFrom = (value: unknown): Running | null => {
  const saved = value as Running | null | undefined;
  return saved && findQuest(saved.questId) && Number.isFinite(saved.endsAt) && (saved.mode === 'demo' || saved.mode === 'online') ? saved : null;
};
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const badgeNote = (ids: BadgeId[]) => ids.map((id) => `ได้เหรียญใหม่: ${badges.find((badge) => badge.id === id)!.label}`);
const FRIENDS_REFRESH_MS = 30000;
// Demo mode only: an example of the friends row, with no made-up head count.
const SAMPLE_FRIEND_QUEST = 'walk';

// Online calls must never leave a spinner running: a call that hangs counts as no internet.
const ONLINE_TIMEOUT_MS = 15000;
function withTimeout<T>(promise: Promise<T>, ms = ONLINE_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new sync.SyncError('offline', 'timeout')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}
const errorCode = (error: unknown): sync.SyncErrorCode => (error instanceof sync.SyncError ? error.code : 'unknown');
const connectErrorText = (code?: sync.SyncErrorCode) =>
  code === 'offline' ? 'ไม่มีอินเทอร์เน็ต'
    : code === 'anonymous_disabled' || code === 'not_configured' ? 'ยังต่อระบบออนไลน์ไม่ได้'
    : 'ต่อระบบออนไลน์ไม่สำเร็จ';
const squadErrorText = (error: unknown) => {
  const code = errorCode(error);
  return code === 'squad_not_found' ? 'ไม่เจอทีมนี้ ลองเช็กรหัสอีกที'
    : code === 'already_in_squad' ? 'คุณอยู่ในทีมอื่นแล้ว'
    : code === 'offline' ? 'ไม่มีอินเทอร์เน็ต ลองใหม่อีกครั้ง'
    : code === 'invalid_name' ? 'ชื่อทีมนี้ใช้ไม่ได้ ลองชื่ออื่นนะ'
    : 'ทำไม่สำเร็จ ลองใหม่อีกครั้ง';
};
const squadFields = (squad: sync.RemoteSquad | null) => ({
  squadName: squad?.name ?? '',
  inviteCode: squad?.inviteCode ?? '',
  squadMembers: squad?.memberCount ?? 0,
  squadXp: squad?.todayXp ?? 0,
});
const SAVE_FAILED = 'บันทึกออนไลน์ไม่สำเร็จ';
// Phone minutes go online at most this often.
const PHONE_UPLOAD_MS = 5 * 60 * 1000;

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    'Noto Sans Thai': NotoSansThai_400Regular,
    'Noto Sans Thai SemiBold': NotoSansThai_600SemiBold,
    'Noto Sans Thai Bold': NotoSansThai_700Bold,
  });
  const [data, setData] = useState<StoredState>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('today');
  const [screen, setScreen] = useState<'tabs' | 'tutorial' | 'onboarding' | 'plan' | 'usage' | 'quest' | 'connect'>('tutorial');
  const [selectedInterests, setSelectedInterests] = useState<Interest[]>(['Art', 'Walking']);
  const [selectedTrigger, setSelectedTrigger] = useState<Trigger | ''>('');
  // Where the plan screen was opened from: onboarding already asked for the trigger.
  const [planFrom, setPlanFrom] = useState<'onboarding' | 'today'>('today');
  // Starting and finishing wait for the server online; the refs stop a double tap.
  const [starting, setStarting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const startingRef = useRef(false);
  const finishingRef = useRef(false);
  const [fromRandom, setFromRandom] = useState(false);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [serverBadges, setServerBadges] = useState<BadgeId[] | null>(null);
  const serverBadgesRef = useRef(serverBadges);
  serverBadgesRef.current = serverBadges;
  const [savingCard, setSavingCard] = useState(false);
  const progressSeq = useRef(0);
  const [friendsNow, setFriendsNow] = useState<sync.SquadNow[]>([]);
  const [dismissedFriends, setDismissedFriends] = useState<string[]>([]);
  const [minutesInput, setMinutesInput] = useState(String(DEFAULTS.usage));
  const [goalInput, setGoalInput] = useState(String(DEFAULTS.goal));
  const [appInput, setAppInput] = useState('โซเชียล');
  const [squadDraft, setSquadDraft] = useState('');
  const [sampleSquad, setSampleSquad] = useState(true);
  const [viewedQuest, setViewedQuest] = useState<Quest | null>(null);
  // Shown under the field itself: Alert.alert does nothing on web.
  const [errors, setErrors] = useState<{ interests?: string; trigger?: string; minutes?: string; goal?: string; squad?: string; join?: string; leave?: string; quest?: string; profile?: string }>({});
  // Online mode only.
  const [connect, setConnect] = useState<{ status: 'loading' | 'error'; code?: sync.SyncErrorCode }>({ status: 'loading' });
  const [joinDraft, setJoinDraft] = useState('');
  const [squadBusy, setSquadBusy] = useState(false);
  // One short note for the page it belongs to (e.g. an online save that failed). It goes away with the page.
  const [notice, setNotice] = useState<{ text: string; page: string; icon: FeatherIcon } | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const currentPage = useRef('tutorial');
  const session = useRef<Promise<string> | null>(null);
  const connectAttempt = useRef(0);
  // Quest session calls run one after another, so a stop never overtakes its start.
  const sessionQueue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as StoredState;
        const currentDay = saved.dateKey === getDateKey();
        const mode: Mode = saved.mode === 'online' ? 'online' : 'demo';
        const trigger = isTrigger(saved.trigger) ? saved.trigger : '';
        const planQuestId = findQuest(saved.planQuestId)?.id ?? '';
        setData({ ...DEFAULTS, ...saved, mode, trigger, planQuestId, dateKey: getDateKey(), usage: currentDay ? saved.usage : 0, usageAuto: currentDay && saved.usageAuto === true, completed: currentDay ? saved.completed : [], squadXp: currentDay ? saved.squadXp : 0, running: runningFrom(saved.running), stats: statsFrom(saved.stats), card: cardFrom(saved.card) });
        setSelectedInterests(saved.interests?.length ? saved.interests : ['Art', 'Walking']);
        setSelectedTrigger(trigger);
        setGoalInput(String(saved.goal ?? DEFAULTS.goal));
        setMinutesInput(String(saved.usage ?? DEFAULTS.usage));
        setAppInput(saved.appName ?? DEFAULTS.appName);
        setScreen(saved.interests?.length ? 'tabs' : saved.tutorialSeen ? 'onboarding' : 'tutorial');
        setSampleSquad(!saved.squadName);
        // Online: show what is saved on this phone right away, then catch up with the server quietly.
        if (mode === 'online') refreshOnline();
      })
      .catch(() => setScreen('onboarding'))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready && (data.interests.length || data.tutorialSeen)) {
      AsyncStorage.setItem(STORE_KEY, JSON.stringify(data)).catch(() => undefined);
    }
  }, [data, ready]);

  // An error belongs to the page it appeared on.
  useEffect(() => setErrors({}), [tab, screen]);

  // Page transitions: a deeper page slides in from the right, going back slides from the left,
  // tabs slide toward the side they sit on, and everything else fades in.
  const page = screen === 'quest' && !viewedQuest ? 'tabs' : screen;
  const pageKey = page === 'tabs' ? `tabs-${tab}` : page;
  const previousPage = useRef(pageKey);
  const tabOrder = ['tabs-today', 'tabs-squad', 'tabs-progress'];
  const isDeep = (key: string) => key === 'usage' || key === 'quest' || key === 'plan';
  const from = previousPage.current === pageKey ? 0
    : isDeep(pageKey) ? 1
    : previousPage.current === 'plan' && pageKey === 'onboarding' ? -1
    : isDeep(previousPage.current) && page === 'tabs' ? -1
    : page === 'tabs' && tabOrder.includes(previousPage.current) ? Math.sign(tabOrder.indexOf(pageKey) - tabOrder.indexOf(previousPage.current))
    : 0;
  useEffect(() => {
    // A note is read once: leaving its page drops it.
    const left = previousPage.current;
    if (left !== pageKey) setNotice((current) => (current?.page === left ? null : current));
    previousPage.current = pageKey;
    currentPage.current = pageKey;
  }, [pageKey]);

  const online = data.mode === 'online';
  const recommended = useMemo(() => recommendQuest(data.interests, 15), [data.interests]);
  const planQuest = data.trigger ? findQuest(data.planQuestId) : undefined;
  // Today's quest is the plan when there is one. The team page keeps the interest-based pick.
  const quest = planQuest ?? recommended;
  // Composed when shown, never stored: "with friends" follows the team the player is in now.
  const planSentence = (trigger: Trigger, target: Quest) => `${triggerWhen[trigger]} ฉันจะ${target.title} ${target.duration} นาที${data.squadName ? ' กับเพื่อน' : ''}`;
  const todayPlan = data.trigger && planQuest ? planSentence(data.trigger, planQuest) : '';

  // Online counts come only from the server; demo shows one marked example.
  const friendKey = (row: sync.SquadNow) => `${row.questId}|${row.latestStarted}`;
  const friendRow = online
    ? friendsNow
      .filter((row) => row.friendCount > 0 && findQuest(row.questId) && !dismissedFriends.includes(friendKey(row)))
      .sort((a, b) => b.latestStarted.localeCompare(a.latestStarted))
      .map((row) => ({ key: friendKey(row), count: row.friendCount, quest: findQuest(row.questId)! }))[0]
    : dismissedFriends.includes('sample') ? undefined : { key: 'sample', count: null, quest: findQuest(SAMPLE_FRIEND_QUEST)! };

  // Asked when Today appears, then every 30 seconds while it stays on screen. Errors are ignored.
  const watchFriends = pageKey === 'tabs-today' && online && Boolean(data.squadName);
  useEffect(() => {
    if (!watchFriends) return;
    let active = true;
    const refresh = () => {
      if (AppState.currentState === 'background') return;
      runOnline(() => sync.getSquadNow())
        .then((rows) => { if (active) setFriendsNow(rows); })
        .catch(() => { if (active) setFriendsNow([]); });
    };
    refresh();
    const timer = setInterval(refresh, FRIENDS_REFRESH_MS);
    return () => { active = false; clearInterval(timer); setFriendsNow([]); };
  }, [watchFriends]);
  // Online never shows the sample minutes: until the player logs real time, today is 0 and labelled 'not logged'.
  const usageNow = online && data.usageIsSample ? 0 : data.usage;
  const overGoal = usageNow > data.goal;
  const usagePercent = Math.min(usageNow / Math.max(data.goal, 1), 1);
  // Online: the server adds 10 XP only for a real team. Demo: the sample team counts too.
  const squadBonus = online ? (data.squadName ? 10 : 0) : data.squadName || sampleSquad ? 10 : 0;
  const squadBonusLabel = data.squadName ? 'โบนัสทีม' : 'โบนัสทีมสมมติ';

  const showNotice = (text: string, page = currentPage.current, icon: FeatherIcon = 'wifi-off') => setNotice({ text, page, icon });

  // The time left is always worked out from the clock, so it stays right after a lock or a reload.
  const running = data.running && data.running.mode === data.mode ? data.running : null;
  const runningQuest = running ? findQuest(running.questId) : undefined;

  const earned = online && serverBadges ? serverBadges : earnedBadges(data.stats);
  const myMember: Member = { ...data.card, shownBadges: data.card.shownBadges.filter((id) => earned.includes(id)), level: levelFor(data.xp), isMe: true };

  // Signs in once and reuses it; a failed sign-in is tried again on the next call.
  const ensureSignedIn = () => {
    if (!session.current) {
      session.current = withTimeout(sync.signIn()).catch((error) => {
        session.current = null;
        throw error;
      });
    }
    return session.current;
  };
  function runOnline<T>(task: () => Promise<T>): Promise<T> {
    return ensureSignedIn().then(() => withTimeout(task()));
  }
  // Writes never block the user: the local change stays, a failure only shows one short note.
  const pushOnline = (task: () => Promise<unknown>) => {
    runOnline(task).catch(() => {
      if (dataRef.current.mode === 'online') showNotice(SAVE_FAILED);
    });
  };

  // Android screen time. Everything here stays off when the native module is missing (iOS, web, Expo Go).
  const [phoneAllowed, setPhoneAllowed] = useState(false);
  const [phoneUsage, setPhoneUsage] = useState<TodayUsage | null>(null);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const phoneRead = useRef(0);
  const phoneUpload = useRef({ dateKey: '', minutes: -1, at: 0 });
  const lastPhoneTotal = useRef<number | null>(null);
  const usageEdited = useRef(false);

  // Online only: keep today's minutes equal to the phone's. Demo mode never changes or uploads anything.
  const applyPhoneUsage = (usage: TodayUsage) => {
    const current = dataRef.current;
    if (current.mode !== 'online' || !current.interests.length || currentPage.current === 'connect') return;
    const minutes = Math.min(usage.totalMinutes, 1440);
    const dateKey = getDateKey();
    // The phone's number replaces today's only when the phone's number moved (or today is still a sample),
    // so a number the player just typed stays until the phone changes.
    const phoneMoved = current.usageIsSample || lastPhoneTotal.current !== minutes;
    lastPhoneTotal.current = minutes;
    if (phoneMoved && (current.usageIsSample || current.usage !== minutes || current.usageAuto !== true)) {
      setData((latest) => ({ ...latest, dateKey, usageIsSample: false, usageAuto: true, usage: minutes }));
    }
    const showingPhone = phoneMoved || (current.usageAuto === true && current.usage === minutes);
    // At most one upload every 5 minutes. A change that has to wait goes up on a later check.
    const last = phoneUpload.current;
    if (showingPhone && (last.dateKey !== dateKey || last.minutes !== minutes) && Date.now() - last.at >= PHONE_UPLOAD_MS) {
      phoneUpload.current = { ...last, at: Date.now() };
      const appName = current.appName;
      runOnline(() => sync.saveUsage(dateKey, appName, minutes))
        .then(() => { phoneUpload.current = { dateKey, minutes, at: Date.now() }; })
        .catch(() => undefined);
    }
  };

  const syncPhoneUsage = () => {
    if (!screenTimeSupported) return;
    const allowed = hasPermission();
    setPhoneAllowed(allowed);
    const read = ++phoneRead.current;
    if (!allowed) {
      setPhoneUsage(null);
      return;
    }
    getTodayUsage()
      .then((usage) => {
        if (read !== phoneRead.current) return;
        setPhoneUsage(usage);
        applyPhoneUsage(usage);
      })
      .catch(() => undefined);
  };
  const syncPhoneUsageRef = useRef(syncPhoneUsage);
  syncPhoneUsageRef.current = syncPhoneUsage;

  // Coming back from Settings (or from another app) checks the permission and reads again.
  useEffect(() => {
    if (!screenTimeSupported) return;
    const watcher = AppState.addEventListener('change', (state) => {
      if (state === 'active' && ready) syncPhoneUsageRef.current();
    });
    return () => watcher.remove();
  }, [ready]);

  // Read when Today or the usage page opens.
  useEffect(() => {
    if (ready && (pageKey === 'tabs-today' || pageKey === 'usage')) syncPhoneUsageRef.current();
  }, [ready, pageKey, data.mode]);

  // Opening the usage page starts with the phone's numbers unless the player has typed something.
  useEffect(() => {
    if (screen === 'usage') usageEdited.current = false;
  }, [screen]);
  useEffect(() => {
    if (screen !== 'usage' || !phoneUsage || usageEdited.current) return;
    setMinutesInput(String(phoneUsage.totalMinutes));
    const top = phoneUsage.apps[0];
    if (top) setAppInput(top.label.slice(0, 32));
  }, [screen, phoneUsage]);

  const openPhoneSettings = () => setSettingsFailed(!openSettings());

  // Remote wins, except a brand-new online profile (no interests yet) keeps this phone's profile and uploads it.
  const applyRemote = (remote: sync.RemoteState, extra: Partial<StoredState> = {}) => {
    const current = dataRef.current;
    const remoteInterests = remote.interests.filter((item): item is Interest => (interests as string[]).includes(item));
    const keepLocalProfile = !remoteInterests.length && current.interests.length > 0;
    const today = getDateKey();
    const merged: StoredState = {
      ...current,
      ...extra,
      mode: 'online',
      dateKey: today,
      interests: keepLocalProfile ? current.interests : remoteInterests,
      goal: keepLocalProfile ? current.goal : remote.goal,
      appName: keepLocalProfile ? current.appName : remote.appName,
      xp: remote.xp,
      usage: remote.usageToday ?? current.usage,
      usageIsSample: remote.usageToday === null ? current.usageIsSample : false,
      completed: remote.completedToday,
      trigger: isTrigger(remote.trigger) ? remote.trigger : current.trigger,
      planQuestId: findQuest(remote.planQuestId)?.id ?? current.planQuestId,
      ...squadFields(remote.squad),
    };
    setData(merged);
    if (merged.interests.length) setSelectedInterests(merged.interests);
    if (merged.trigger) setSelectedTrigger(merged.trigger);
    setGoalInput(String(merged.goal));
    setMinutesInput(String(merged.usage));
    setAppInput(merged.appName);
    if (keepLocalProfile) pushOnline(() => sync.saveProfile({ interests: merged.interests, goal: merged.goal, appName: merged.appName }));
    // A plan made on this phone goes up with that first profile upload.
    if (keepLocalProfile && !remote.trigger && merged.trigger && merged.planQuestId) {
      const { trigger, planQuestId } = merged;
      pushOnline(() => sync.savePlan(trigger, planQuestId));
    }
    // Usage is uploaded only from บันทึกเวลา, never from here (no sample or carried-over minutes).
    return merged;
  };

  const refreshOnline = () => {
    runOnline(() => sync.loadRemote(getDateKey()))
      .then((remote) => {
        if (dataRef.current.mode === 'online') applyRemote(remote);
      })
      .catch(() => {
        if (dataRef.current.mode === 'online') showNotice('ต่อออนไลน์ไม่สำเร็จ ใช้ข้อมูลในเครื่องไปก่อน');
      });
  };

  // Level, badges and card from the server. Fails quietly: the phone's own copy stays.
  const refreshProgress = () => {
    const seq = ++progressSeq.current;
    return runOnline(() => sync.getMyProgress())
      .then((progress) => {
        const got = progress.badges.filter(isBadgeId);
        // A newer read or a save since then wins.
        if (seq === progressSeq.current && dataRef.current.mode === 'online') {
          setServerBadges(got);
          setData((current) => ({ ...current, xp: progress.xp, card: cardFrom(progress) }));
        }
        return got;
      })
      .catch(() => undefined);
  };
  const onProgress = pageKey === 'tabs-progress';
  useEffect(() => {
    if (ready && online) refreshProgress();
  }, [ready, online, onProgress]);

  const watchMembers = pageKey === 'tabs-squad' && online && Boolean(data.squadName);
  useEffect(() => {
    if (!watchMembers) return;
    let active = true;
    runOnline(() => sync.getSquadMembers())
      .then((rows) => { if (active) setMembers(rows.map((row) => ({ ...cardFrom(row), level: row.level, isMe: row.isMe }))); })
      .catch(() => { if (active) setMembers(null); });
    return () => { active = false; setMembers(null); };
  }, [watchMembers, data.inviteCode, data.squadMembers]);

  const saveCard = (card: PlayerCard): boolean | Promise<boolean> => {
    setErrors({});
    if (!online) {
      setData((current) => ({ ...current, card }));
      return true;
    }
    progressSeq.current += 1;
    setSavingCard(true);
    // Online the card is kept only once the server has accepted it.
    return runOnline(() => sync.saveLook(card.name, card.look, card.shownBadges))
      .then(() => {
        progressSeq.current += 1;
        setData((current) => ({ ...current, card }));
        return true;
      })
      .catch((error) => {
        const code = errorCode(error);
        setErrors({ profile: code === 'locked_item' ? 'ยังไม่ปลดล็อก' : code === 'invalid_name' ? 'ชื่อนี้ใช้ไม่ได้ ลองชื่ออื่นนะ' : SAVE_FAILED });
        return false;
      })
      .finally(() => setSavingCard(false));
  };

  // Full-screen sign-in: used by เริ่มเลย, ลองใหม่ and เปลี่ยนเป็นออนไลน์.
  const connectOnline = () => {
    const attempt = ++connectAttempt.current;
    setConnect({ status: 'loading' });
    setScreen('connect');
    ensureSignedIn()
      .then(() => withTimeout(sync.loadRemote(getDateKey())))
      .then((remote) => {
        if (attempt !== connectAttempt.current) return;
        const merged = applyRemote(remote, { tutorialSeen: true });
        setScreen(merged.interests.length ? 'tabs' : 'onboarding');
      })
      .catch((error) => {
        if (attempt !== connectAttempt.current) return;
        setConnect({ status: 'error', code: errorCode(error) });
      });
  };

  const chooseDemoMode = (note?: string) => {
    connectAttempt.current += 1; // a sign-in still running is ignored
    const hasInterests = dataRef.current.interests.length > 0;
    setData((current) => ({ ...current, mode: 'demo', tutorialSeen: true }));
    setSampleSquad(!dataRef.current.squadName);
    setScreen(hasInterests ? 'tabs' : 'onboarding');
    if (note) showNotice(note, hasInterests ? `tabs-${tab}` : 'onboarding');
  };

  const startOnline = () => {
    if (!sync.onlineAvailable) {
      chooseDemoMode('ยังต่อระบบออนไลน์ไม่ได้ เลยใช้โหมดตัวอย่างไปก่อน');
      return;
    }
    connectOnline();
  };

  const switchToOnline = () => {
    if (!sync.onlineAvailable) {
      showNotice('ยังต่อระบบออนไลน์ไม่ได้');
      return;
    }
    connectOnline();
  };

  const switchToDemo = () => {
    setData((current) => ({ ...current, mode: 'demo' }));
    setSampleSquad(!data.squadName);
    setNotice(null);
  };

  const saveInterests = () => {
    if (!selectedInterests.length || !selectedTrigger) {
      setErrors({
        interests: selectedInterests.length ? undefined : 'เลือกอย่างน้อย 1 อย่างนะ',
        trigger: selectedTrigger ? undefined : 'เลือกว่าไถตอนไหนก่อนนะ',
      });
      return;
    }
    setData((current) => ({ ...current, tutorialSeen: true, dateKey: getDateKey(), interests: selectedInterests }));
    setPlanFrom('onboarding');
    setScreen('plan');
    if (online) {
      const profile = { interests: selectedInterests, goal: data.goal, appName: data.appName };
      pushOnline(() => sync.saveProfile(profile));
    }
  };

  const openPlan = () => {
    setSelectedTrigger(data.trigger);
    setPlanFrom('today');
    setScreen('plan');
  };

  // One tap on a plan card saves it and goes to Today.
  const choosePlan = (trigger: Trigger, planQuestId: string) => {
    setData((current) => ({ ...current, trigger, planQuestId }));
    setScreen('tabs');
    setTab('today');
    if (online) pushOnline(() => sync.savePlan(trigger, planQuestId));
  };

  const skipTutorial = () => {
    setData((current) => ({ ...current, tutorialSeen: true }));
    setScreen(data.interests.length ? 'tabs' : 'onboarding');
  };

  const toggleInterest = (interest: Interest) => {
    setErrors({});
    setSelectedInterests((current) => current.includes(interest)
      ? current.filter((item) => item !== interest)
      : [...current, interest]);
  };

  const saveUsage = () => {
    const minutes = Number(minutesInput);
    const goal = Number(goalInput);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      setErrors({ minutes: 'ใส่เลขเต็ม 0 ถึง 1,440 นาทีนะ' });
      return;
    }
    if (!Number.isInteger(goal) || goal < 1 || goal > 1440) {
      setErrors({ goal: 'ใส่เลขเต็ม 1 ถึง 1,440 นาทีนะ' });
      return;
    }
    Keyboard.dismiss();
    const appName = appInput.trim() || 'โซเชียล';
    // Counts as "from the phone" only while the number is still the one the phone gave.
    const fromPhone = phoneAllowed && phoneUsage?.totalMinutes === minutes;
    setData((current) => ({ ...current, dateKey: getDateKey(), usageIsSample: false, usageAuto: fromPhone, usage: minutes, goal, appName }));
    setScreen('tabs');
    setTab('today');
    if (online) {
      const profile = { interests: data.interests, goal, appName };
      const dateKey = getDateKey();
      pushOnline(() => Promise.all([sync.saveProfile(profile), sync.saveUsage(dateKey, appName, minutes)]));
      phoneUpload.current = { dateKey, minutes, at: Date.now() };
    }
  };

  const openQuest = (nextQuest = quest, random = false) => {
    setViewedQuest(nextQuest);
    setFromRandom(random);
    setErrors({});
    setScreen('quest');
  };

  // Any quest except the one already shown.
  const openRandomQuest = (shownId: string) => {
    const others = quests.filter((item) => item.id !== shownId);
    openQuest(others[Math.floor(Math.random() * others.length)], true);
  };

  const queueSession = <T,>(task: () => Promise<T>): Promise<T> => {
    const result = sessionQueue.current.then(() => runOnline(task));
    sessionQueue.current = result.catch(() => undefined);
    return result;
  };

  const startQuest = (target: Quest) => {
    if (running || startingRef.current) return;
    const mode = data.mode;
    const fullTime = target.duration * 60000;
    const begin = (ms: number) => setData((current) => ({ ...current, running: { questId: target.id, endsAt: Date.now() + ms, mode } }));
    setErrors({});
    if (mode === 'demo') {
      begin(fullTime);
      return;
    }
    // Online the server keeps its own start time, and checks it when the quest is finished.
    startingRef.current = true;
    setStarting(true);
    queueSession(() => sync.startQuestSession(target.id))
      .then(({ endsAt, serverNow }) => {
        const left = Date.parse(endsAt) - Date.parse(serverNow);
        begin(Number.isFinite(left) && left > 0 ? left : fullTime);
      })
      .catch((error) => {
        // A database without rewards-and-timer.sql starts the session but sends no times back.
        if (errorCode(error) === 'unknown' && (error as Error).message === 'no session returned') begin(fullTime);
        else setErrors({ quest: 'เริ่มไม่ได้ ลองใหม่อีกที' });
      })
      .finally(() => {
        startingRef.current = false;
        setStarting(false);
      });
  };

  const leaveQuest = () => setScreen('tabs');

  const cancelQuest = () => {
    setData((current) => ({ ...current, running: null }));
    setErrors({});
    if (online) queueSession(() => sync.stopQuestSession()).catch(() => undefined);
  };

  /** Adds a finished quest and returns the notes worth celebrating. */
  const recordQuest = (finished: Quest, reward: number, teamShare: number, withTeam: boolean, totalXp?: number) => {
    const before = dataRef.current;
    const today = getDateKey();
    const newXp = totalXp ?? before.xp + reward;
    const oldBadges = earnedBadges(before.stats);
    const newBadges = earnedBadges(addToStats(before.stats, finished.interest, withTeam, today));
    setData((current) => ({
      ...current,
      running: null,
      xp: totalXp ?? current.xp + reward,
      squadXp: current.squadXp + teamShare,
      completed: [...current.completed, { title: finished.title, xp: reward }],
      stats: addToStats(current.stats, finished.interest, withTeam, today),
    }));
    const levelUp = levelFor(newXp) > levelFor(before.xp) ? [`เลเวลอัป! ตอนนี้เลเวล ${levelFor(newXp)}`] : [];
    return { levelUp, badgesWon: newBadges.filter((id) => !oldBadges.includes(id)) };
  };

  const showResults = () => {
    setViewedQuest(null);
    setScreen('tabs');
    setTab('progress');
  };

  const completeQuest = () => {
    const finished = runningQuest;
    if (!running || !finished || Date.now() < running.endsAt || finishingRef.current) return;
    if (!online) {
      const reward = finished.xp + squadBonus;
      const { levelUp, badgesWon } = recordQuest(finished, reward, reward, Boolean(data.squadName));
      showResults();
      const notes = [...levelUp, ...badgeNote(badgesWon)];
      if (notes.length) showNotice(notes.join(' · '), 'tabs-progress', 'award');
      return;
    }
    // Online nothing is added until the server says yes.
    finishingRef.current = true;
    setFinishing(true);
    setErrors({});
    const hadBadges = serverBadgesRef.current;
    runOnline(() => sync.completeQuest(finished.id, getDateKey()))
      .then((result) => {
        if (dataRef.current.mode !== 'online') return;
        // result.squadXp is the team's all-time XP; today's team XP only moves by this quest.
        const inTeam = result.squadXp !== null;
        const { levelUp } = recordQuest(finished, result.xpEarned, inTeam ? result.xpEarned : 0, inTeam, result.totalXp);
        // Someone who left this page while it was saving is not pulled back.
        if (currentPage.current === 'quest') showResults();
        if (levelUp.length) showNotice(levelUp.join(' · '), 'tabs-progress', 'award');
        refreshProgress().then((got) => {
          const won = got && hadBadges ? got.filter((id) => !hadBadges.includes(id)) : [];
          if (won.length) showNotice([...levelUp, ...badgeNote(won)].join(' · '), 'tabs-progress', 'award');
        });
      })
      .catch((error) => {
        if (dataRef.current.mode !== 'online') return;
        const code = errorCode(error);
        if (code === 'too_early') {
          setErrors({ quest: 'ยังไม่ครบเวลา' });
        } else if (code === 'no_session' || code === 'daily_limit') {
          // This timer can never be claimed. The server's totals are read again in case it already was.
          setData((current) => ({ ...current, running: null }));
          setErrors({ quest: code === 'no_session' ? 'ต้องเริ่มภารกิจใหม่' : 'วันนี้เก็บ XP ครบแล้ว พรุ่งนี้ค่อยมาใหม่' });
          refreshOnline();
        } else {
          setErrors({ quest: SAVE_FAILED });
        }
      })
      .finally(() => {
        finishingRef.current = false;
        setFinishing(false);
      });
  };

  const createSquad = () => {
    const name = squadDraft.trim();
    if (!name) {
      setErrors({ squad: 'ตั้งชื่อทีมก่อนนะ' });
      return;
    }
    if (online) {
      runSquadAction(() => sync.createSquad(name, getDateKey()), 'squad', () => setSquadDraft(''));
      return;
    }
    const code = `AETHER-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setData((current) => ({ ...current, squadName: name, inviteCode: code }));
    setSampleSquad(false);
    setSquadDraft('');
    Keyboard.dismiss();
  };

  // Online team actions need the server's answer (the real code), so they wait and show errors under the field.
  const runSquadAction = (task: () => Promise<sync.RemoteSquad | null>, field: 'squad' | 'join' | 'leave', onDone?: () => void) => {
    if (squadBusy) return;
    setErrors({});
    setSquadBusy(true);
    Keyboard.dismiss();
    runOnline(task)
      .then((squad) => {
        if (dataRef.current.mode !== 'online') return;
        setData((current) => ({ ...current, ...squadFields(squad) }));
        onDone?.();
      })
      .catch((error) => {
        if (dataRef.current.mode === 'online' && currentPage.current === 'tabs-squad') setErrors({ [field]: squadErrorText(error) });
      })
      .finally(() => setSquadBusy(false));
  };

  const joinSquad = () => {
    const code = joinDraft.trim().toUpperCase();
    if (!code) {
      setErrors({ join: 'ใส่รหัสจากเพื่อนก่อนนะ' });
      return;
    }
    runSquadAction(() => sync.joinSquad(code, getDateKey()), 'join', () => setJoinDraft(''));
  };

  const leaveSquad = () => {
    runSquadAction(() => sync.leaveSquad().then(() => null), 'leave');
  };

  if (!ready || (!fontsLoaded && !fontError)) {
    return <View style={styles.loading}><ActivityIndicator color={theme.color.accent} /><Text style={styles.loadingText}>รอแป๊บนึงนะ…</Text></View>;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <PageTransition key={pageKey} from={from}>
      {screen === 'tutorial' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap}>
          <Brand />
          <View style={styles.onboardingCopy}>
            <Text style={styles.onboardingTitle}>ใช้แอปยังไง{ '\n' }แค่ 3 ขั้น</Text>
            <Text style={styles.body}>AETHER LINK ชวนคุณพักจอ แล้วไปทำสิ่งที่ชอบ</Text>
          </View>
          <View style={styles.noteBand}><Feather name="heart" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>1. เลือกสิ่งที่ชอบ</Text><Text style={styles.noteBandText}>เราจะหาภารกิจที่เข้ากับคุณ</Text></View></View>
          <View style={styles.noteBand}><Feather name="edit-3" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>2. กรอกเวลาเล่นมือถือ</Text><Text style={styles.noteBandText}>{screenTimeSupported ? 'ให้สิทธิ์ครั้งเดียว แอปจะอ่านเวลาเล่นมือถือให้เอง หรือจะกรอกเองก็ได้' : 'ดูในมือถือว่าวันนี้เล่นไปกี่นาที แล้วมากรอกทุกวัน'}</Text></View></View>
          <View style={styles.noteBand}><Feather name="sun" size={19} color={theme.color.ink} /><View style={styles.flexOne}><Text style={styles.fieldLabel}>3. ทำภารกิจ รับ XP</Text><Text style={styles.noteBandText}>ภารกิจคือเรื่องสั้น ๆ ที่ทำนอกจอ ครบเวลาแล้วได้ XP เอาไปปลดล็อกของแต่งโปรไฟล์</Text></View></View>
          <Button label={data.interests.length ? 'กลับไปใช้แอป' : 'เริ่มเลย'} icon="arrow-right" onPress={data.interests.length ? skipTutorial : startOnline} />
          {!data.interests.length && <Button label="ลองโหมดตัวอย่าง" icon="smartphone" variant="secondary" onPress={() => chooseDemoMode()} />}
          <Text style={styles.demoNote}>{screenTimeSupported ? 'ให้สิทธิ์อ่านเวลาเล่นได้ที่หน้ากรอกเวลา' : 'แอปนี้ยังดูเวลาเล่นมือถือให้เองไม่ได้ ต้องกรอกเอง'}</Text>
        </ScrollView>
      ) : screen === 'connect' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap}>
          <Brand />
          {connect.status === 'loading' ? (
            <>
              <View accessibilityLiveRegion="polite" style={styles.connectRow}>
                <ActivityIndicator color={theme.color.accent} />
                <Text style={styles.body}>กำลังต่อระบบออนไลน์…</Text>
              </View>
              <Button label="ใช้โหมดตัวอย่าง" icon="smartphone" variant="secondary" onPress={() => chooseDemoMode()} />
            </>
          ) : (
            <>
              <View style={styles.onboardingCopy}>
                <Text accessibilityRole="alert" style={styles.screenTitle}>{connectErrorText(connect.code)}</Text>
                <Text style={styles.body}>ลองใหม่อีกที หรือใช้โหมดตัวอย่างไปก่อนก็ได้</Text>
              </View>
              <Button label="ลองใหม่" icon="refresh-cw" onPress={connectOnline} />
              <Button label="ใช้โหมดตัวอย่าง" icon="smartphone" variant="secondary" onPress={() => chooseDemoMode()} />
            </>
          )}
        </ScrollView>
      ) : screen === 'onboarding' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap} keyboardShouldPersistTaps="handled">
          <Brand />
          <View style={styles.onboardingCopy}>
            <Text style={styles.onboardingTitle}>เลือกสิ่งที่{ '\n' }คุณชอบ</Text>
            <Text style={styles.body}>เราจะหาภารกิจตามที่คุณชอบ เลือกได้หลายอย่าง</Text>
          </View>
          <View style={styles.chipWrap}>
            {interests.map((interest) => (
              <ChoiceChip key={interest} label={interestLabels[interest]} selected={selectedInterests.includes(interest)} onPress={() => toggleInterest(interest)} />
            ))}
          </View>
          <FieldError message={errors.interests} />
          <TriggerPicker value={selectedTrigger} onChange={(value) => { setErrors({}); setSelectedTrigger(value); }} />
          <FieldError message={errors.trigger} />
          <Button label="ดูภารกิจของฉัน" icon="arrow-right" onPress={saveInterests} />
          <Text style={styles.demoNote}>{online ? 'กรอกเวลาเล่นเองได้ที่หน้าวันนี้' : screenTimeSupported ? 'ตอนเริ่ม เวลาเล่นจะเป็นตัวเลขสมมติ อ่านจากมือถือได้ที่หน้ากรอกเวลา' : 'ตอนเริ่ม เวลาเล่นจะเป็นตัวเลขสมมติ แอปยังไม่ได้ต่อกับข้อมูลในมือถือคุณ'}</Text>
        </ScrollView>
      ) : screen === 'plan' ? (
        <ScrollView contentContainerStyle={styles.screenContent}>
          <BackButton label="กลับหน้าเดิม" onPress={() => setScreen(planFrom === 'onboarding' ? 'onboarding' : 'tabs')} />
          <Text style={styles.screenTitle}>เลือกแผนของคุณ</Text>
          <Text style={styles.body}>แตะเลือกได้ 1 อย่าง</Text>
          {planFrom === 'today' && <TriggerPicker value={selectedTrigger} onChange={setSelectedTrigger} />}
          {selectedTrigger !== '' && planOptions(selectedTrigger, data.interests).map((option) => (
            <PlanCard key={option.id} sentence={planSentence(selectedTrigger, option)} onPress={() => choosePlan(selectedTrigger, option.id)} />
          ))}
        </ScrollView>
      ) : screen === 'usage' ? (
        <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
          <BackButton label="กลับหน้าเดิม" onPress={() => setScreen('tabs')} />
          <Text style={styles.screenTitle}>กรอกเวลาเล่นวันนี้</Text>
          <Text style={styles.body}>{!screenTimeSupported ? 'ดูเวลาในมือถือแล้วมากรอกเอง แอปยังดูเวลาเล่นโซเชียลให้เองไม่ได้' : phoneAllowed ? 'แอปอ่านเวลาจากมือถือให้แล้ว กดบันทึกได้เลย หรือแก้เลขเองก็ได้' : 'ให้สิทธิ์ข้างล่างเพื่อให้แอปอ่านให้เอง หรือดูในมือถือแล้วมากรอกเอง'}</Text>
          {screenTimeSupported && !phoneAllowed && (
            <>
              <View style={styles.noteBand}>
                <Feather name="smartphone" size={19} color={theme.color.ink} />
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>ให้แอปอ่านเวลาเล่นมือถือให้อัตโนมัติ</Text>
                  <Text style={styles.noteBandText}>กดปุ่มข้างล่างเพื่อเปิดตั้งค่า ไปที่ สิทธิ์การเข้าถึงการใช้งาน หา AETHER LINK แล้วเปิดไว้</Text>
                </View>
              </View>
              <Button label="เปิดหน้าตั้งค่า" icon="smartphone" variant="secondary" onPress={openPhoneSettings} />
              {settingsFailed && <Text style={styles.demoNote}>เปิดหน้าตั้งค่าให้ไม่ได้ ลองไปที่ ตั้งค่า แล้วค้นหา สิทธิ์การเข้าถึงการใช้งาน เอง หรือกรอกเวลาข้างล่างแทน</Text>}
            </>
          )}
          {screenTimeSupported && phoneAllowed && phoneUsage && (
            <View style={styles.noteBand}>
              <Feather name="smartphone" size={19} color={theme.color.ink} />
              <View style={styles.flexOne}>
                <Text style={styles.fieldLabel}>จากมือถือ วันนี้เล่นไป {phoneUsage.totalMinutes} นาที</Text>
                {phoneUsage.apps.slice(0, 3).map((app) => <Text key={app.packageName} style={styles.noteBandText}>{app.label} {app.minutes} นาที</Text>)}
              </View>
            </View>
          )}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>วันนี้เล่นไปกี่นาที</Text>
            <Field accessibilityLabel="วันนี้เล่นไปกี่นาที" value={minutesInput} onChangeText={(value) => { usageEdited.current = true; setErrors({}); setMinutesInput(value); }} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
            <FieldError message={errors.minutes} />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>ตั้งไว้วันละไม่เกินกี่นาที</Text>
            <Field accessibilityLabel="ตั้งไว้วันละไม่เกินกี่นาที" value={goalInput} onChangeText={(value) => { setErrors({}); setGoalInput(value); }} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
            <FieldError message={errors.goal} />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>เล่นแอปอะไร</Text>
            <Field accessibilityLabel="เล่นแอปอะไร" value={appInput} onChangeText={(value) => { usageEdited.current = true; setAppInput(value); }} placeholder="โซเชียล" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
          </View>
          <View style={styles.noteBand}>
            <Feather name="info" size={17} color={theme.color.ink} />
            <Text style={styles.noteBandText}>{online ? 'เก็บไว้ในเครื่องนี้ และบันทึกออนไลน์ด้วย' : 'แอปนี้ยังเป็นแบบทดลอง ข้อมูลเก็บไว้ในเครื่องนี้'}</Text>
          </View>
          <Button label="บันทึกเวลา" icon="check" onPress={saveUsage} />
        </ScrollView>
      ) : screen === 'quest' && viewedQuest ? (
        <ScrollView contentContainerStyle={styles.screenContent}>
          <BackButton label="กลับหน้าเดิม" onPress={leaveQuest} />
          <Text style={styles.screenTitle}>{viewedQuest.title}</Text>
          <Text style={styles.body}>{viewedQuest.description}</Text>
          {running?.questId === viewedQuest.id ? <RunningHero endsAt={running.endsAt} /> : <QuestHero number={viewedQuest.duration} label="นาทีพักจอ" />}
          <View style={styles.infoCard}>
            {running?.questId !== viewedQuest.id && (
              <View style={styles.infoRow}>
                <Feather name="sun" size={20} color={theme.color.ink} />
                <View style={styles.flexOne}><Text style={styles.cardLabel}>ก่อนเริ่ม</Text><Text style={styles.questStepText}>{viewedQuest.action}</Text></View>
              </View>
            )}
            <View style={styles.infoRow}>
              <Feather name="award" size={20} color={theme.color.ink} />
              <View style={styles.flexOne}><Text style={styles.cardLabel}>ทำเสร็จได้</Text>{squadBonus > 0 && <Text style={styles.helper}>ภารกิจ {viewedQuest.xp} + {squadBonusLabel} {squadBonus}</Text>}</View>
              <Text style={styles.rewardValue}>+{viewedQuest.xp + squadBonus} XP</Text>
            </View>
            {Boolean(viewedQuest.placeKeyword) && (
              <View style={styles.infoLink}><TextButton label="ดูสถานที่ใกล้ฉัน" icon="map-pin" onPress={() => { Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(viewedQuest.placeKeyword!)}`).catch(() => undefined); }} /></View>
            )}
          </View>
          <FieldError message={errors.quest} />
          {running?.questId === viewedQuest.id ? (
            <RunningControls endsAt={running.endsAt} finishing={finishing} onDone={completeQuest} onCancel={cancelQuest} />
          ) : running && runningQuest ? (
            <>
              <View style={styles.noteBand}>
                <Feather name="clock" size={19} color={theme.color.ink} />
                <View style={styles.flexOne}><Text style={styles.fieldLabel}>กำลังทำภารกิจอื่นอยู่</Text><Text style={styles.noteBandText}>{runningQuest.title} ทำได้ทีละอย่างนะ</Text></View>
              </View>
              <Button label="กลับไปที่ภารกิจ" icon="arrow-right" onPress={() => openQuest(runningQuest)} />
            </>
          ) : (
            <>
              <Button key="start" label="เริ่มภารกิจ" icon="play" onPress={() => startQuest(viewedQuest)} disabled={starting} />
              {fromRandom && <Button label="สุ่มใหม่" icon="shuffle" variant="secondary" onPress={() => openRandomQuest(viewedQuest.id)} disabled={starting} />}
            </>
          )}
          {!fromRandom && viewedQuest.id === recommended.id && <Text style={styles.demoNote}>เราเลือกภารกิจนี้จากสิ่งที่คุณชอบและเวลาที่คุณมี</Text>}
        </ScrollView>
      ) : (
          /* key: each tab opens at its own top, not at the last tab's scroll position */
          <ScrollView key={tab} contentContainerStyle={styles.screenContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Brand onHelp={() => setScreen('tutorial')} />
            {tab === 'today' && (
              <>
                <PageHeader title="วันนี้พักจอกัน" body="พักจอด้วยภารกิจสั้น ๆ" />
                {!online && (
                  // Demo says so where people look first, with a one-tap way to go online.
                  <View style={styles.demoBar}>
                    <Feather name="smartphone" size={17} color={theme.color.ink} />
                    <Text style={styles.noteBandText}>โหมดตัวอย่าง</Text>
                    <TextButton label="ใช้ออนไลน์" icon="wifi" onPress={switchToOnline} />
                  </View>
                )}

                {running && runningQuest ? (
                  <RunningToday title={runningQuest.title} endsAt={running.endsAt} onOpen={() => openQuest(runningQuest)} />
                ) : (
                  <>
                    <View style={styles.sectionHeader}><Text style={[styles.sectionTitle, styles.flexShrink]}>{overGoal ? 'ถึงเวลาพักแล้ว' : 'ภารกิจสำหรับคุณ'}</Text><Text style={styles.interestTag}>{interestLabels[quest.interest]}</Text></View>
                    <FocusPressable accessibilityRole="button" accessibilityLabel={todayPlan ? `ดูภารกิจ ${quest.title} ${todayPlan}` : `ดูภารกิจ ${quest.title}`} onPress={() => openQuest()} style={styles.questCard}>
                      <View style={styles.questCardTop}><Text style={styles.questDuration}>{quest.duration} นาที</Text></View>
                      {todayPlan !== '' && <Text style={styles.planText}>{todayPlan}</Text>}
                      {todayPlan === '' && <Text style={styles.questCardTitle}>{quest.title}</Text>}
                      <Text style={styles.questCardBody}>{quest.description}</Text>
                      <View style={styles.questCardBottom}><Text style={styles.xpText}>+{quest.xp + squadBonus} XP</Text><View style={styles.cardAction}><Text style={styles.cardActionText}>ดูภารกิจ</Text><Feather name="chevron-right" size={16} color={theme.color.white} /></View></View>
                    </FocusPressable>
                    <View style={styles.buttonRow}>
                      <View style={styles.rowItem}><Button label={todayPlan ? 'เปลี่ยนแผน' : 'ตั้งแผนพักจอ'} icon={todayPlan ? 'repeat' : 'flag'} variant="secondary" onPress={openPlan} /></View>
                      <View style={styles.rowItem}><Button label="สุ่มภารกิจ" icon="shuffle" variant="secondary" onPress={() => openRandomQuest(quest.id)} /></View>
                    </View>
                  </>
                )}

                {friendRow && !running && (
                  <View style={styles.friendBox}>
                    {!online && <View style={styles.samplePill}><Text style={styles.sampleText}>ตัวอย่าง</Text></View>}
                    <Text style={styles.teaserTitle}>{`เพื่อนในทีม${friendRow.count === null ? '' : ` ${friendRow.count} คน`}กำลัง${friendRow.quest.title}อยู่ ไปด้วยไหม`}</Text>
                    <View style={styles.friendActions}>
                      <View style={styles.friendAction}><Button label="ไปด้วย" icon="users" onPress={() => { openQuest(friendRow.quest); startQuest(friendRow.quest); }} /></View>
                      <View style={styles.friendAction}><Button label="ไว้ก่อน" icon="x" variant="secondary" onPress={() => setDismissedFriends((current) => [...current, friendRow.key])} /></View>
                    </View>
                  </View>
                )}

                <View style={styles.usagePanel}>
                  <View style={styles.squadPanelTop}><Text style={[styles.cardLabel, styles.flexShrink]}>วันนี้เล่น{data.usageAuto && !data.usageIsSample ? 'มือถือ' : data.appName}ไป</Text><View style={styles.samplePill}><Text style={styles.sampleText}>{data.usageIsSample ? (online ? 'ยังไม่ได้กรอก' : 'ตัวเลขสมมติ') : data.usageAuto ? 'อ่านจากมือถือ' : 'คุณกรอกเอง'}</Text></View></View>
                  <View style={styles.usageTop}>
                    <View><Text style={styles.usageFigure}>{usageNow}<Text style={styles.usageUnit}> นาที</Text></Text></View>
                    <View style={[styles.statusPill, overGoal ? styles.statusOver : styles.statusOk]}>
                      <Text style={[styles.statusText, overGoal ? styles.statusOverText : styles.statusOkText]}>{overGoal ? 'เล่นเกินแล้ว' : 'ยังไม่เกิน'}</Text>
                    </View>
                  </View>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(usagePercent * 100, 3)}%`, backgroundColor: overGoal ? theme.color.accent : theme.color.accentAlt }]} /></View>
                  <View style={styles.goalRow}>
                    <Text style={[styles.goalLine, styles.flexShrink]}>ตั้งไว้ไม่เกิน {data.goal} นาที</Text>
                    <TextButton label="แก้เวลา" icon="edit-2" onPress={() => { setErrors({}); setMinutesInput(String(usageNow)); setGoalInput(String(data.goal)); setScreen('usage'); }} />
                  </View>
                </View>

                <FocusPressable accessibilityRole="button" onPress={() => setTab('squad')} style={styles.squadTeaser}>
                  <View style={styles.questMark}><Feather name="users" size={20} color={theme.color.ink} /></View>
                  <View style={styles.flexOne}><Text style={styles.teaserTitle}>{data.squadName ? 'ดูทีมของคุณ' : 'สร้างทีม'}</Text><Text style={styles.teaserBody}>ชวนเพื่อนมาทำภารกิจด้วยกัน</Text></View><Feather name="chevron-right" size={18} color={theme.color.inkSoft} />
                </FocusPressable>
              </>
            )}

            {tab === 'squad' && (
              <>
                <PageHeader title={data.squadName ? 'ทำภารกิจกับทีม' : 'สร้างทีม'} body={data.squadName ? 'ทำภารกิจด้วยกัน และชวนเพื่อนเพิ่ม' : online ? 'ตั้งชื่อทีม หรือใส่รหัสจากเพื่อน' : 'ตั้งชื่อทีม แล้วทำภารกิจกับเพื่อน'} />
                {!data.squadName && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>ชื่อทีม</Text>
                    <Field accessibilityLabel="ชื่อทีม" value={squadDraft} onChangeText={(value) => { setErrors({}); setSquadDraft(value); }} onSubmitEditing={createSquad} placeholder="ตั้งชื่อทีม" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
                    <FieldError message={errors.squad} />
                    <Button label="สร้างทีม" icon="users" onPress={createSquad} disabled={squadBusy} />
                    <Text style={styles.helper}>{online ? 'สร้างทีมแล้วจะได้รหัสไว้ชวนเพื่อน' : 'แอปนี้ยังเป็นแบบทดลอง ข้อมูลทีมเก็บไว้ในเครื่องนี้'}</Text>
                  </View>
                )}
                {online && !data.squadName && (
                  <View style={[styles.fieldGroup, styles.joinBox]}>
                    <Text style={styles.fieldLabel}>มีรหัสจากเพื่อนไหม</Text>
                    <Field accessibilityLabel="มีรหัสจากเพื่อนไหม" value={joinDraft} onChangeText={(value) => { setErrors({}); setJoinDraft(value); }} onSubmitEditing={joinSquad} placeholder="AETHER-XXXXXX" placeholderTextColor={theme.color.muted} autoCapitalize="characters" autoCorrect={false} maxLength={20} returnKeyType="done" />
                    <FieldError message={errors.join} />
                    <Button label="เข้าร่วมทีม" icon="log-in" variant="secondary" onPress={joinSquad} disabled={squadBusy} />
                  </View>
                )}
                {/* Online has no sample team: the panel shows only a real team. */}
                {(!online || Boolean(data.squadName)) && (
                <View style={styles.squadPanel}>
                  <View style={styles.squadPanelTop}><Text style={styles.cardLabel}>{data.squadName ? 'ทีมของคุณ' : 'ทีมสมมติ'}</Text><View style={styles.samplePill}><Text style={styles.sampleText}>{online ? 'ออนไลน์' : data.squadName ? 'อยู่ในเครื่องนี้' : 'ยังไม่ใช่ทีมจริง'}</Text></View></View>
                  <Text style={styles.squadName}>{data.squadName || 'แก๊งพักจอ'}</Text>
                  {online && <Text style={styles.teaserBody}>วันนี้ทีมได้ {data.squadXp} XP</Text>}
                  <View style={styles.squadRule} />
                  <Text style={styles.cardLabel}>ภารกิจของทีม</Text>
                  <Text style={styles.squadQuestTitle}>{recommended.title}</Text>
                  <Text style={styles.teaserBody}>ทำด้วยกัน แล้วเก็บ XP เข้าทีม</Text>
                  <Button label="ดูภารกิจนี้" icon="arrow-right" onPress={() => openQuest(recommended)} variant={data.squadName ? 'primary' : 'secondary'} />
                  {Boolean(data.inviteCode) && (
                    <>
                      <View style={styles.squadRule} />
                      <Text style={styles.cardLabel}>รหัสชวนเพื่อน</Text>
                      <Text selectable style={styles.squadQuestTitle}>{data.inviteCode}</Text>
                      <Text style={styles.teaserBody}>{online ? 'ส่งรหัสนี้ให้เพื่อน แล้วเพื่อนจะเข้าทีมได้' : 'แอปทดลองนี้ยังต่อกับเครื่องอื่นไม่ได้'}</Text>
                    </>
                  )}
                  <View style={styles.squadRule} />
                  <View style={styles.squadPanelTop}><Text style={styles.cardLabel}>สมาชิกในทีม</Text>{online && <Text style={styles.memberLabel}>{data.squadMembers} คน</Text>}</View>
                  {(online && members?.length ? members : [myMember]).map((member, index) => <MemberCard key={`${member.name}-${index}`} member={member} />)}
                  {online && (
                    <>
                      <Button label="ออกจากทีม" icon="log-out" variant="secondary" onPress={leaveSquad} disabled={squadBusy} />
                      <FieldError message={errors.leave} />
                    </>
                  )}
                </View>
                )}
              </>
            )}

            {tab === 'progress' && (
              <>
                <PageHeader title="ดูผลงานของคุณ" body="เก็บ XP ปลดล็อกของแต่งโปรไฟล์ และสะสมเหรียญ" />
                <ProfileSection xp={data.xp} card={data.card} earned={earned} online={online} saving={savingCard} error={errors.profile} onSave={saveCard} />
                <View style={styles.progressStats}>
                  <View style={styles.statBlock}><Text style={styles.statValue}>{data.completed.length}</Text><Text style={styles.statLabel}>ภารกิจที่ทำแล้ว</Text></View>
                  <View style={styles.statRule} />
                  <View style={styles.statBlock}><Text style={styles.statValue}>{data.squadXp}</Text><Text style={styles.statLabel}>XP ของทีมวันนี้</Text></View>
                </View>
                <Text style={styles.sectionTitle}>ทำอะไรไปแล้วบ้าง</Text>
                {data.completed.length ? [...data.completed].reverse().map((entry, index) => (
                  <View key={`${entry.title}-${index}`} style={styles.logRow}><View style={styles.logCheck}><Feather name="check" size={15} color={theme.color.ink} /></View><Text style={styles.logTitle}>{entry.title}</Text><Text style={styles.logXP}>+{entry.xp} XP</Text></View>
                )) : (
                  <View style={styles.emptyState}><View style={styles.emptyMark}><Feather name="sun" size={22} color={theme.color.ink} /></View><Text style={styles.emptyTitle}>ภารกิจแรกรอคุณอยู่</Text><Text style={styles.body}>ลองไปทำสิ่งที่ชอบสักพักดูสิ</Text><Button label="ดูภารกิจเลย" icon="arrow-right" onPress={() => { setTab('today'); openQuest(); }} compact /></View>
                )}
                <View style={styles.infoCard}>
                  <View style={styles.modeRow}>
                    <Text style={styles.fieldLabel}>ตอนนี้ใช้</Text>
                    <View style={styles.samplePill}><Text style={styles.sampleText}>{online ? 'ออนไลน์' : 'โหมดตัวอย่าง'}</Text></View>
                  </View>
                  <Text style={styles.helper}>{online ? 'ผลงานของคุณบันทึกออนไลน์ด้วย' : 'ผลงานของคุณเก็บไว้ในเครื่องนี้'}</Text>
                  <Button label={online ? 'เปลี่ยนเป็นโหมดตัวอย่าง' : 'เปลี่ยนเป็นออนไลน์'} icon={online ? 'smartphone' : 'wifi'} variant="secondary" onPress={online ? switchToDemo : switchToOnline} />
                </View>
              </>
            )}
          </ScrollView>
      )}
      </PageTransition>
      {notice && notice.page === pageKey && (
        <View accessibilityLiveRegion="polite" style={styles.noticeBar}>
          <Feather name={notice.icon} size={16} color={theme.color.ink} />
          <Text style={styles.noteBandText}>{notice.text}</Text>
        </View>
      )}
      {page === 'tabs' && (
          <View accessibilityRole="tabbar" accessibilityLabel="เมนูหลัก" style={styles.tabBar}>
            <TabButton label="วันนี้" icon="sun" selected={tab === 'today'} onPress={() => setTab('today')} />
            <TabButton label="ทีม" icon="users" selected={tab === 'squad'} onPress={() => setTab('squad')} />
            <TabButton label="ผลงาน" icon="activity" selected={tab === 'progress'} onPress={() => setTab('progress')} />
          </View>
      )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

/** Seconds left until `endsAt`, redrawn once a second by the component that calls it, not by App. */
function useSecondsLeft(endsAt: number) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const redraw = () => setTick((value) => value + 1);
    const timer = setInterval(() => {
      redraw();
      if (Date.now() >= endsAt) clearInterval(timer);
    }, 1000);
    const watcher = AppState.addEventListener('change', (state) => { if (state === 'active') redraw(); });
    return () => { clearInterval(timer); watcher.remove(); };
  }, [endsAt]);
  return Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
}

function RunningHero({ endsAt }: { endsAt: number }) {
  const secondsLeft = useSecondsLeft(endsAt);
  return <QuestHero number={clock(secondsLeft)} label={secondsLeft > 0 ? 'เวลาที่เหลือ' : 'ครบเวลาแล้ว'} />;
}

function QuestHero({ number, label }: { number: number | string; label: string }) {
  return <View style={styles.questHero}><Text style={styles.questNumber}>{number}</Text><Text style={styles.questNumberLabel}>{label}</Text></View>;
}

function RunningControls({ endsAt, finishing, onDone, onCancel }: { endsAt: number; finishing: boolean; onDone: () => void; onCancel: () => void }) {
  const secondsLeft = useSecondsLeft(endsAt);
  return (
    <>
      <Text accessibilityLiveRegion="polite" style={styles.demoNote}>{secondsLeft > 0 ? 'วางมือถือได้เลย ปิดจอหรือออกจากหน้านี้ เวลาก็ยังนับต่อ' : 'กดปุ่มข้างล่างเพื่อรับ XP'}</Text>
      <Button key="done" label="ทำเสร็จแล้ว" icon="check-circle" onPress={onDone} disabled={secondsLeft > 0 || finishing} />
      <Button key="cancel" label="เลิกก่อน" icon="x" variant="secondary" onPress={onCancel} disabled={finishing} />
    </>
  );
}

function RunningToday({ title, endsAt, onOpen }: { title: string; endsAt: number; onOpen: () => void }) {
  const secondsLeft = useSecondsLeft(endsAt);
  return (
    <View style={[styles.questCard, styles.runningCard]}>
      <View style={styles.questCardTop}><View style={styles.questMark}><Feather name="clock" size={21} color={theme.color.ink} /></View><Text style={styles.questDuration}>{secondsLeft > 0 ? `เหลือ ${clock(secondsLeft)}` : 'ครบเวลาแล้ว'}</Text></View>
      <Text style={styles.questCardTitle}>กำลังทำ: {title}</Text>
      <Button label="กลับไปที่ภารกิจ" icon="arrow-right" onPress={onOpen} />
    </View>
  );
}

function PageTransition({ from: fromProp, children }: { from: number; children: ReactNode }) {
  // Read once: later re-renders of the same page must not change the direction mid-animation.
  const [from] = useState(fromProp);
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let cancelled = false;
    const run = (reduceMotion: boolean) => {
      if (cancelled) return;
      if (reduceMotion) { progress.setValue(1); return; }
      Animated.timing(progress, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
    };
    AccessibilityInfo.isReduceMotionEnabled().then(run).catch(() => run(true));
    return () => { cancelled = true; progress.stopAnimation(); };
  }, [progress]);
  const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [from === 0 ? 10 : from * 28, 0] });
  const transform = from === 0 ? [{ translateY: shift }] : [{ translateX: shift }];
  return <Animated.View style={[styles.page, { opacity: progress, transform }]}>{children}</Animated.View>;
}

function Brand({ onHelp }: { onHelp?: () => void }) {
  const [focused, setFocused] = useState(false);
  return <View style={styles.brand}><View style={styles.brandMark}><Feather name="link-2" size={17} color={theme.color.ink} /></View><Text style={styles.brandName}>AETHER LINK</Text>{onHelp ? <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onHelp} style={({ pressed }) => [styles.helpButton, pressed && styles.pressed, focused && styles.focused]}><Feather name="help-circle" size={16} color={theme.color.ink} /><Text style={styles.helpText}>ดูวิธีใช้</Text></Pressable> : <Text style={styles.brandNote}>เวลาเป็นของคุณ</Text>}</View>;
}

function PageHeader({ title, body }: { title: string; body: string }) {
  return <View style={styles.pageHeader}><Text style={styles.screenTitle}>{title}</Text><Text style={styles.body}>{body}</Text></View>;
}

function Field(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return <TextInput {...props} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.input, focused && styles.inputFocused]} />;
}

function FocusPressable({ style, ...props }: Omit<PressableProps, 'style'> & { style: StyleProp<ViewStyle> }) {
  const [focused, setFocused] = useState(false);
  return <Pressable {...props} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={({ pressed }) => [style, pressed && styles.pressed, focused && styles.focused]} />;
}

function FieldError({ message }: { message?: string }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.fieldError}>{message}</Text> : null;
}

function TriggerPicker({ value, onChange }: { value: Trigger | ''; onChange: (value: Trigger) => void }) {
  return <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>ปกติคุณไถมือถือตอนไหน</Text><View accessibilityRole="radiogroup" accessibilityLabel="ปกติคุณไถมือถือตอนไหน" style={styles.chipWrap}>{triggers.map((item) => <ChoiceChip key={item} radio label={triggerLabels[item]} selected={value === item} onPress={() => onChange(item)} />)}</View></View>;
}

function PlanCard({ sentence, onPress }: { sentence: string; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.questCard, styles.planCard, pressed && styles.pressed, focused && styles.focused]}><Text style={styles.planCardText}>{sentence}</Text></Pressable>;
}

function ChoiceChip({ label, selected, onPress, radio = false }: { label: string; selected: boolean; onPress: () => void; radio?: boolean }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked: selected }} aria-checked={selected} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.choiceChip, selected && styles.choiceChipSelected, pressed && styles.pressed, focused && styles.focused]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>{selected && <Feather name="check" size={15} color={theme.color.white} />}</Pressable>;
}

function Button({ label, icon, onPress, compact = false, disabled = false, variant = 'primary' }: { label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; compact?: boolean; disabled?: boolean; variant?: 'primary' | 'secondary' }) {
  const [focused, setFocused] = useState(false);
  const secondary = variant === 'secondary';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} hitSlop={{ top: 2, bottom: 2 }} onPress={onPress} style={({ pressed }) => [styles.primaryButton, compact && styles.primaryButtonCompact, secondary && styles.secondaryButton, pressed && styles.buttonPressed, focused && styles.buttonFocused, disabled && styles.buttonDisabled]}><Text style={[styles.primaryText, secondary && styles.secondaryText]}>{label}</Text><Feather name={icon} size={18} color={secondary ? theme.color.ink : theme.color.white} /></Pressable>;
}

function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <TextButton label={label} icon="arrow-left" onPress={onPress} />;
}

function TextButton({ label, icon, onPress }: { label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.backButton, pressed && styles.pressed, focused && styles.focused]}><Feather name={icon} size={17} color={theme.color.ink} /><Text style={styles.backText}>{label}</Text></Pressable>;
}

function TabButton({ label, icon, selected, onPress }: { label: string; icon: keyof typeof Feather.glyphMap; selected: boolean; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.tabItem, selected && styles.tabItemSelected, pressed && styles.pressed, focused && styles.tabFocused]}><Feather name={icon} size={19} color={selected ? theme.color.ink : theme.color.muted} /><Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.paper },
  runningCard: { gap: theme.space.md },
  pageHeader: { gap: theme.space.xs },
  demoBar: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingLeft: theme.space.md, paddingRight: theme.space.xs, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt },
  // Two equal buttons side by side, stacked when a phone is too narrow for both.
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  rowItem: { flexGrow: 1, flexBasis: 150 },
  goalRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  infoCard: { padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperLift, borderWidth: 1, borderColor: theme.color.rule, gap: theme.space.md },
  infoLink: { marginLeft: -8, marginVertical: -theme.space.xs },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  page: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md, backgroundColor: theme.color.paper },
  loadingText: { color: theme.color.inkSoft, fontSize: 16, fontFamily: theme.font.body },
  screenContent: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: theme.space.lg, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.md },
  onboardingWrap: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', paddingHorizontal: theme.space.lg, paddingTop: theme.space.xl, paddingBottom: theme.space.xl, gap: theme.space.md },
  brand: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, marginBottom: theme.space.md },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: theme.color.accentAlt, alignItems: 'center', justifyContent: 'center', borderColor: theme.color.white, borderWidth: 3, shadowColor: theme.color.rule, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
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
  primaryButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.control, backgroundColor: theme.color.accentDeep, shadowColor: theme.color.rule, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
  primaryButtonCompact: { minHeight: 44, alignSelf: 'flex-start', marginTop: theme.space.md, paddingHorizontal: theme.space.md },
  primaryText: { color: theme.color.white, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  buttonPressed: { transform: [{ translateY: 2 }], shadowOffset: { width: 0, height: 2 } },
  buttonFocused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  buttonDisabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 2 },
  demoNote: { color: theme.color.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: theme.space.sm, paddingTop: theme.space.sm, fontFamily: theme.font.body },
  flexOne: { flex: 1, minWidth: 0, gap: 4 },
  samplePill: { alignSelf: 'flex-start', borderRadius: theme.radius.control, backgroundColor: theme.color.paperAlt, borderWidth: 1, borderColor: theme.color.rule, paddingHorizontal: 10, paddingVertical: 6 },
  sampleText: { color: theme.color.ink, fontSize: 12, fontFamily: theme.font.strong },
  usagePanel: { padding: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.paperLift, borderColor: theme.color.white, borderWidth: 5, shadowColor: theme.color.rule, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation, gap: theme.space.sm },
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
  sectionHeader: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm, marginTop: theme.space.sm },
  interestTag: { color: theme.color.ink, backgroundColor: theme.color.paperAlt, borderWidth: 1, borderColor: theme.color.rule, paddingHorizontal: 11, paddingVertical: 6, borderRadius: theme.radius.control, fontSize: 13, fontFamily: theme.font.strong },
  questCard: { padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: 5, borderColor: theme.color.white, backgroundColor: theme.color.accentPale, shadowColor: theme.color.rule, shadowOffset: theme.shadow.offset, shadowOpacity: theme.shadow.opacity, shadowRadius: theme.shadow.radius, elevation: theme.shadow.elevation },
  questCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  questMark: { width: 42, height: 42, borderRadius: 15, backgroundColor: theme.color.accentAlt, alignItems: 'center', justifyContent: 'center' },
  questDuration: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  questCardTitle: { color: theme.color.ink, fontSize: 23, lineHeight: 28, fontFamily: theme.font.display, textTransform: 'uppercase', marginTop: theme.space.md },
  questCardBody: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 22, marginTop: 4, fontFamily: theme.font.body },
  questCardBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: theme.space.md },
  xpText: { color: theme.color.accentDeep, fontSize: 15, fontFamily: theme.font.strong },
  squadTeaser: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.color.rule },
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
  noteBand: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt },
  noteBandText: { flex: 1, color: theme.color.inkSoft, fontSize: 14, lineHeight: 20, fontFamily: theme.font.body },
  backButton: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, borderRadius: theme.radius.field },
  backText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.strong },
  questHero: { minHeight: 150, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.card, backgroundColor: theme.color.accentAlt, borderWidth: 5, borderColor: theme.color.white },
  questNumber: { color: theme.color.ink, fontSize: 66, lineHeight: 72, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  questNumberLabel: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  questStepText: { flex: 1, color: theme.color.inkSoft, fontSize: 15, lineHeight: 22, fontFamily: theme.font.body },
  rewardValue: { color: theme.color.ink, fontSize: 18, fontFamily: theme.font.strong },
  squadPanel: { padding: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.paperLift, borderWidth: 1, borderColor: theme.color.rule, gap: theme.space.sm, marginTop: theme.space.lg },
  squadPanelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  squadName: { color: theme.color.ink, fontSize: 27, lineHeight: 32, fontFamily: theme.font.display, textTransform: 'uppercase' },
  memberLabel: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.medium, marginLeft: 4 },
  squadRule: { height: 1, backgroundColor: theme.color.ink, opacity: 0.2, marginVertical: theme.space.xs },
  squadQuestTitle: { color: theme.color.ink, fontSize: 19, lineHeight: 25, fontFamily: theme.font.strong },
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
  emptyMark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: theme.color.paperAlt },
  emptyTitle: { color: theme.color.ink, fontSize: 18, fontFamily: theme.font.strong },
  helpButton: { marginLeft: 'auto', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, borderRadius: theme.radius.field },
  helpText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  fieldError: { color: theme.color.accentDeep, fontSize: 14, lineHeight: 20, fontFamily: theme.font.medium },
  flexShrink: { flexShrink: 1 },
  secondaryButton: { minHeight: 48, paddingHorizontal: theme.space.sm, borderWidth: 1.5, borderColor: theme.color.ink, backgroundColor: theme.color.paperLift, shadowOpacity: 0, elevation: 0 },
  secondaryText: { color: theme.color.ink },
  cardAction: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: theme.space.md, borderRadius: theme.radius.control, backgroundColor: theme.color.accentDeep },
  cardActionText: { color: theme.color.white, fontSize: 14, fontFamily: theme.font.strong },
  connectRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.lg },
  joinBox: { paddingTop: theme.space.md, borderTopWidth: 1, borderTopColor: theme.color.rule },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  noticeBar: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm, backgroundColor: theme.color.paperAlt },
  planCard: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 96 },
  planCardText: { flex: 1, color: theme.color.ink, fontSize: 18, lineHeight: 27, fontFamily: theme.font.strong },
  planText: { color: theme.color.ink, fontSize: 18, lineHeight: 27, marginTop: theme.space.md, fontFamily: theme.font.strong },
  friendBox: { padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt, gap: theme.space.sm },
  // Side by side when there is room, stacked on narrow phones.
  friendActions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  friendAction: { flexGrow: 1, flexBasis: 140 },
});
