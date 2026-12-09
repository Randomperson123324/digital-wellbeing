import AsyncStorage from '@react-native-async-storage/async-storage';
import Feather from '@expo/vector-icons/Feather';
import { useFonts } from 'expo-font';
import { NotoSansThai_400Regular } from '@expo-google-fonts/noto-sans-thai/400Regular';
import { NotoSansThai_600SemiBold } from '@expo-google-fonts/noto-sans-thai/600SemiBold';
import { NotoSansThai_700Bold } from '@expo-google-fonts/noto-sans-thai/700Bold';
import { NotoSansThai_800ExtraBold } from '@expo-google-fonts/noto-sans-thai/800ExtraBold';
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
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { interests, interestLabels, theme, type Interest } from './theme';
import { planOptions, quests, recommendQuest, triggerLabels, triggers, triggerWhen, type Quest, type Trigger } from './quests';
import * as sync from './lib/sync';
import { cancelBreakAlert, cancelTimeUpAlert, scheduleBreakAlert, scheduleTimeUpAlert } from './lib/alerts';
import { MemberCard, ProfileSection } from './components/Profile';
import { ZenScreen, ZEN_MINUTES, type ZenMinutes } from './components/Zen';
import { PauseScreen } from './components/Pause';
import { applyNudge, DEFAULT_NUDGE, feedsOf, NudgeSettingsScreen, nudgeFrom, type NudgeSettings } from './components/NudgeSettings';
import * as usageStats from './modules/usage-stats';
import { UsageTestScreen } from './components/UsageTest';
import { LockTest, lockTestOn } from './components/LockTest';
import { addToStats, badges, cardFrom, defaultCard, earnedBadges, emptyStats, isBadgeId, levelFor, statsFrom, type BadgeId, type Member, type PlayerCard, type Stats } from './rewards';

type Tab = 'today' | 'squad' | 'progress';
/** Builds from a branch other than main (set by the GitHub build) and local development. */
const TEST_BUILD = __DEV__ || process.env.EXPO_PUBLIC_TEST_BUILD === '1';
type Mode = 'demo' | 'online';
/** The quest being timed. `endsAt` is on this phone's clock; `mode` keeps a demo timer out of online mode. */
type Running = { questId: string; endsAt: number; mode: Mode };
/** A screen break (พักจอ). Separate from `running`: a break never touches a quest or XP. */
type Zen = { endsAt: number; minutes: ZenMinutes; mode: Mode };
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
  /** Old installs have none. */
  zen: Zen | null;
  /** Finished "ช่วยฉันหยุดไถ" pauses: today's resets each day, the total never does. Old installs have none. */
  stopsToday: number;
  stopsTotal: number;
  /** Wave sound on the pause screen. Off by default. */
  pauseSound: boolean;
  /** The scroll helper's settings (Android). The watcher itself keeps a copy on the phone. */
  nudge: NudgeSettings;
  /** Today's finished pauses that began from a nudge, and when each pause today finished (for time won back). */
  nudgeStopsToday: number;
  stopTimesToday: number[];
  /** Lifetime counters for badges (demo mode; online asks the server). */
  stats: Stats;
  card: PlayerCard;
};

const STORE_KEY = 'aether-link-local-state-v1';
const getDateKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
/** Whole minutes from a millisecond reading. */
const minutesFromMs = (ms: number) => Math.max(0, Math.round(ms / 60000));
/** Whole minutes from a native usage reading. */
const usageMinutes = (usage: usageStats.Usage) => minutesFromMs(usage.totalMs);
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
  zen: null,
  stopsToday: 0,
  stopsTotal: 0,
  pauseSound: false,
  nudge: DEFAULT_NUDGE,
  nudgeStopsToday: 0,
  stopTimesToday: [],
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
/** HH:MM on this phone's clock. Done by hand because Thai time formatting is missing on some Android builds. */
const clockTime = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};
const zenFrom = (value: unknown): Zen | null => {
  const saved = value as Zen | null | undefined;
  return saved && Number.isFinite(saved.endsAt) && (ZEN_MINUTES as readonly unknown[]).includes(saved.minutes) && (saved.mode === 'demo' || saved.mode === 'online') ? saved : null;
};
const isPauseLink = (url: string) => /^aetherlink:\/\/+pause(?![a-z])/i.test(url);
const countFrom = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const badgeNote = (ids: BadgeId[]) => ids.map((id) => `ได้เหรียญใหม่: ${badges.find((badge) => badge.id === id)!.label}`);
const FRIENDS_REFRESH_MS = 30000;
const PAUSE_XP = 5;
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
    'Noto Sans Thai Bold': NotoSansThai_700Bold,
    'Noto Sans Thai ExtraBold': NotoSansThai_800ExtraBold,
    'Noto Sans Thai': NotoSansThai_400Regular,
    'Noto Sans Thai SemiBold': NotoSansThai_600SemiBold,
  });
  const [data, setData] = useState<StoredState>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [linkTick, setLinkTick] = useState(0);
  const pauseFrom = useRef('app');
  const [tab, setTab] = useState<Tab>('today');
  const [screen, setScreen] = useState<'tabs' | 'tutorial' | 'onboarding' | 'plan' | 'usage' | 'quest' | 'zen' | 'pause' | 'nudgeSettings' | 'usageTest' | 'connect'>('tutorial');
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
  const [, setTick] = useState(0);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [serverBadges, setServerBadges] = useState<BadgeId[] | null>(null);
  const serverBadgesRef = useRef(serverBadges);
  serverBadgesRef.current = serverBadges;
  const [savingCard, setSavingCard] = useState(false);
  const progressSeq = useRef(0);
  const [friendsNow, setFriendsNow] = useState<sync.SquadNow[]>([]);
  const [friendsZen, setFriendsZen] = useState<sync.SquadZen[]>([]);
  // Zen calls run one after another, so a stop never overtakes its start.
  const zenQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [dismissedFriends, setDismissedFriends] = useState<string[]>([]);
  const [minutesInput, setMinutesInput] = useState(String(DEFAULTS.usage));
  // Android screen time, read through the usage-stats module. Off where the module is missing.
  const [phoneAllowed, setPhoneAllowed] = useState(false);
  const [phoneUsage, setPhoneUsage] = useState<usageStats.Usage | null>(null);
  const [phoneNote, setPhoneNote] = useState('');
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [goalInput, setGoalInput] = useState(String(DEFAULTS.goal));
  const [appInput, setAppInput] = useState('โซเชียล');
  const [focusedField, setFocusedField] = useState<string | null>(null);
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
  const phoneRead = useRef(0);
  const phoneUpload = useRef({ dateKey: '', minutes: -1, at: 0 });
  const lastPhoneTotal = useRef<number | null>(null);
  const usageEdited = useRef(false);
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
        setData({ ...DEFAULTS, ...saved, mode, trigger, planQuestId, dateKey: getDateKey(), usage: currentDay ? saved.usage : 0, usageAuto: currentDay && saved.usageAuto === true, completed: currentDay ? saved.completed : [], squadXp: currentDay ? saved.squadXp : 0, running: runningFrom(saved.running), zen: zenFrom(saved.zen), stopsToday: currentDay ? countFrom(saved.stopsToday) : 0, stopsTotal: countFrom(saved.stopsTotal), pauseSound: saved.pauseSound === true, nudge: nudgeFrom(saved.nudge), nudgeStopsToday: currentDay ? countFrom(saved.nudgeStopsToday) : 0, stopTimesToday: currentDay && Array.isArray(saved.stopTimesToday) ? saved.stopTimesToday.filter((at) => typeof at === 'number' && Number.isFinite(at)) : [], stats: statsFrom(saved.stats), card: cardFrom(saved.card) });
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

  // aetherlink://pause opens the 20-second pause from anywhere: the nudge, the status-bar button and the
  // Quick Settings tile all use it. A link that arrives before saved data has loaded waits for it.
  const pendingLink = useRef<string | null>(null);
  useEffect(() => {
    Linking.getInitialURL().then((url) => { if (url) pendingLink.current = url; }).catch(() => undefined);
    const listener = Linking.addEventListener('url', ({ url }) => { pendingLink.current = url; setLinkTick((value) => value + 1); });
    return () => listener.remove();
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
  const isDeep = (key: string) => key === 'usage' || key === 'quest' || key === 'plan' || key === 'zen' || key === 'pause' || key === 'nudgeSettings' || key === 'usageTest';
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

  // Teammates on a break, asked when the Team tab appears and then every 30 seconds. Errors are ignored:
  // before supabase/zen-mode.sql has been run this simply shows nobody.
  const watchZen = pageKey === 'tabs-squad' && online && Boolean(data.squadName);
  useEffect(() => {
    if (!watchZen) return;
    let active = true;
    const refresh = () => {
      if (AppState.currentState === 'background') return;
      runOnline(() => sync.getSquadZen())
        .then((rows) => { if (active) setFriendsZen(rows); })
        .catch(() => { if (active) setFriendsZen([]); });
    };
    refresh();
    const timer = setInterval(refresh, FRIENDS_REFRESH_MS);
    return () => { active = false; clearInterval(timer); setFriendsZen([]); };
  }, [watchZen]);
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
  const secondsLeft = running ? Math.max(0, Math.ceil((running.endsAt - Date.now()) / 1000)) : 0;
  // A break is kept per mode, like a quest timer. Once its time is up it no longer blocks a quest.
  const zen = data.zen && data.zen.mode === data.mode ? data.zen : null;
  const zenActive = Boolean(zen && Date.now() < zen.endsAt);
  useEffect(() => {
    if (!running) return;
    const redraw = () => setTick((value) => value + 1);
    const timer = setInterval(redraw, 1000);
    const watcher = AppState.addEventListener('change', (state) => { if (state === 'active') redraw(); });
    return () => { clearInterval(timer); watcher.remove(); };
  }, [running?.endsAt]);
  // The alert follows the timer, however it changes: start, cancel, finish or mode switch.
  // Waiting for `ready` keeps a reopened app from cancelling the alert before the saved timer loads.
  useEffect(() => {
    if (!ready) return;
    const update = running && runningQuest ? scheduleTimeUpAlert(runningQuest.title, running.endsAt) : cancelTimeUpAlert();
    update.catch(() => undefined);
  }, [ready, running?.questId, running?.endsAt]);
  // The same for a screen break: one alert when it ends, gone if the break stops early.
  useEffect(() => {
    if (!ready) return;
    const update = zen && zen.endsAt > Date.now() ? scheduleBreakAlert(zen.endsAt) : cancelBreakAlert();
    update.catch(() => undefined);
  }, [ready, zen?.endsAt]);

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
  const [wonBackFeed, setWonBackFeed] = useState<number | null>(null);
  const [nudgeCount, setNudgeCount] = useState(0);
  const questMinutes = data.completed.reduce((sum, entry) => sum + (quests.find((item) => item.title === entry.title)?.duration ?? 0), 0);
  useEffect(() => {
    if (!onProgress) return;
    setNudgeCount(usageStats.getNudgeCounts().today);
    if (!usageStats.isSupported || !usageStats.hasAccess() || data.stopTimesToday.length === 0) { setWonBackFeed(null); return; }
    let active = true;
    const now = Date.now();
    // Each stop opens a 30-minute window; windows that overlap are joined, so no minute counts twice.
    const windows: [number, number][] = [];
    for (const at of [...data.stopTimesToday].sort((a, b) => a - b)) {
      const end = Math.min(at + 30 * 60000, now);
      const last = windows[windows.length - 1];
      if (last && at <= last[1]) last[1] = Math.max(last[1], end); else windows.push([at, end]);
    }
    const feeds = feedsOf(data.nudge);
    Promise.all(windows.map(([from, to]) => usageStats.getFeedMs(feeds, from, to).then((feedMs) => Math.max(0, to - from - feedMs))))
      .then((parts) => { if (active) setWonBackFeed(Math.round(parts.reduce((a, b) => a + b, 0) / 60000)); })
      .catch(() => { if (active) setWonBackFeed(null); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onProgress, data.stopTimesToday.length]);
  const wonBack = wonBackFeed === null
    ? { minutes: questMinutes, note: usageStats.isSupported ? 'นับจากภารกิจที่ทำ เปิดตัวช่วยหยุดไถเพื่อนับเวลาหลังหยุดไถด้วย' : 'นับจากภารกิจที่ทำ' }
    : { minutes: wonBackFeed + questMinutes, note: 'นับจากเวลาที่ไม่ได้กลับไปไถ 30 นาทีหลังหยุด รวมกับภารกิจที่ทำ' };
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
    const fromPhone = phoneAllowed && phoneUsage !== null && usageMinutes(phoneUsage) === minutes;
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

  // Android screen time. Online only: today's minutes follow the phone; demo keeps its sample numbers.
  const applyPhoneUsage = (usage: usageStats.Usage) => {
    const current = dataRef.current;
    if (current.mode !== 'online' || !current.interests.length || currentPage.current === 'connect') return;
    const minutes = Math.min(usageMinutes(usage), 1440);
    const dateKey = getDateKey();
    // The phone's number replaces today's when the day is still a sample, when the value already came
    // from the phone, or when the phone moved after this session's first read. A number the player
    // typed earlier today is left alone until the phone changes.
    const previous = lastPhoneTotal.current;
    const phoneMoved = previous !== null && previous !== minutes;
    lastPhoneTotal.current = minutes;
    const typedToday = !current.usageIsSample && current.usageAuto !== true;
    const shouldApply = current.usageIsSample || (current.usageAuto === true && current.usage !== minutes) || (phoneMoved && !typedToday);
    if (shouldApply) {
      setData((latest) => ({ ...latest, dateKey, usageIsSample: false, usageAuto: true, usage: minutes }));
    }
    const showingPhone = shouldApply || (current.usageAuto === true && current.usage === minutes);
    // At most one upload every 5 minutes. A change that has to wait goes up on a later check.
    const last = phoneUpload.current;
    if (showingPhone && (last.dateKey !== dateKey || last.minutes !== minutes) && Date.now() - last.at >= PHONE_UPLOAD_MS) {
      phoneUpload.current = { ...last, at: Date.now() };
      const appName = current.appName;
      runOnline(() => sync.saveUsage(dateKey, appName, minutes))
        .then(() => { phoneUpload.current = { dateKey, minutes, at: Date.now() }; })
        .catch(() => showNotice(SAVE_FAILED));
    }
  };

  const syncPhoneUsage = () => {
    if (!usageStats.isSupported) return;
    const allowed = usageStats.hasAccess();
    setPhoneAllowed(allowed);
    const read = ++phoneRead.current;
    if (!allowed) {
      setPhoneUsage(null);
      setPhoneNote('');
      return;
    }
    usageStats.getTodayUsage()
      .then((usage) => {
        if (read !== phoneRead.current) return;
        setPhoneUsage(usage);
        setPhoneNote('');
        applyPhoneUsage(usage);
      })
      .catch(() => {
        if (read !== phoneRead.current) return;
        setPhoneUsage(null);
        setPhoneNote('อ่านเวลาเล่นจากมือถือไม่ได้ ลองอ่านใหม่ หรือกรอกเอง');
      });
  };
  const syncPhoneUsageRef = useRef(syncPhoneUsage);
  syncPhoneUsageRef.current = syncPhoneUsage;

  // Coming back from Settings (or from another app) checks the permission and reads again.
  useEffect(() => {
    if (!usageStats.isSupported) return;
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
    if (screen === 'usage') {
      usageEdited.current = false;
      setSettingsFailed(false);
    }
  }, [screen]);
  useEffect(() => {
    if (screen !== 'usage' || !phoneUsage || usageEdited.current) return;
    setMinutesInput(String(usageMinutes(phoneUsage)));
    const top = phoneUsage.apps[0];
    if (top) setAppInput(top.label.slice(0, 32));
  }, [screen, phoneUsage]);

  const openPhoneSettings = () => {
    setSettingsFailed(false);
    try {
      usageStats.openAccessSettings();
    } catch {
      setSettingsFailed(true);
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
    const breakNow = dataRef.current.zen;
    if (running || startingRef.current || (breakNow && breakNow.mode === data.mode && Date.now() < breakNow.endsAt)) return;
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

  const openPause = (from = 'app') => {
    pauseFrom.current = from;
    setErrors({});
    setScreen('pause');
  };

  // Someone who opened the pause from a link before setting up goes back to setup, not to empty tabs.
  const leavePause = () => {
    setTab('today');
    setScreen(data.interests.length ? 'tabs' : data.tutorialSeen ? 'onboarding' : 'tutorial');
  };

  // A finished pause is a stop worth counting. Demo mode adds 5 XP on the phone;
  // online XP comes only from the server, which has no rule for pauses yet.
  const finishPause = () => {
    setData((current) => ({
      ...current,
      stopsToday: current.stopsToday + 1,
      stopsTotal: current.stopsTotal + 1,
      nudgeStopsToday: pauseFrom.current === 'nudge' ? current.nudgeStopsToday + 1 : current.nudgeStopsToday,
      stopTimesToday: [...current.stopTimesToday, Date.now()].slice(-50),
      xp: current.mode === 'demo' ? current.xp + PAUSE_XP : current.xp,
    }));
  };

  useEffect(() => {
    const url = pendingLink.current;
    if (!ready || !url) return;
    pendingLink.current = null;
    if (isPauseLink(url)) openPause(/[?&]from=([a-z]+)/i.exec(url)?.[1] ?? 'link');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, linkTick]);

  const changeNudge = (next: NudgeSettings) => setData((current) => ({ ...current, nudge: next }));

  // After a restart of the phone or the app, the watcher comes back if it was on.
  useEffect(() => {
    if (ready && data.nudge.enabled && usageStats.isSupported && !applyNudge(data.nudge)) changeNudge({ ...data.nudge, enabled: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    usageStats.setBusyUntil(Math.max(running?.endsAt ?? 0, zen?.endsAt ?? 0));
  }, [ready, running?.endsAt, zen?.endsAt]);

  const openZen = () => {
    setErrors({});
    setScreen('zen');
  };

  // Online the server is told too, so teammates can see the break. The phone's clock stays the truth for
  // this phone, and a failed call is ignored: a break is never blocked by the network or a missing SQL file.
  const syncZen = (task: () => Promise<unknown>) => {
    const result = zenQueue.current.then(() => runOnline(task));
    zenQueue.current = result.catch(() => undefined);
  };

  // A quest cannot be running at the same time.
  const startZen = (minutes: ZenMinutes) => {
    if (running) return;
    setData((current) => ({ ...current, zen: { endsAt: Date.now() + minutes * 60000, minutes, mode: current.mode } }));
    if (online) syncZen(() => sync.startZen(minutes));
  };

  const stopZen = () => {
    setData((current) => ({ ...current, zen: null }));
    if (online) syncZen(() => sync.stopZen());
  };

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
    return <View style={styles.loading}><ActivityIndicator color={theme.color.ink} /><Text style={styles.loadingText}>รอแป๊บนึงนะ…</Text></View>;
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
          <View style={styles.stepList}>
            <Step n={1} title="เลือกสิ่งที่ชอบ" body="เราจะหาภารกิจที่เข้ากับคุณ" />
            <Step n={2} title="กรอกเวลาเล่นมือถือ" body={usageStats.isSupported ? 'ให้สิทธิ์ครั้งเดียว แอปจะอ่านเวลาเล่นมือถือให้เอง หรือจะกรอกเองก็ได้' : 'ดูในมือถือว่าวันนี้เล่นไปกี่นาที แล้วมากรอกทุกวัน'} />
            <Step n={3} title="ทำภารกิจ รับ XP" body="ภารกิจคือเรื่องสั้น ๆ ที่ทำนอกจอ ครบเวลาแล้วได้ XP เอาไปปลดล็อกของแต่งโปรไฟล์" />
          </View>
          <Button label={data.interests.length ? 'กลับไปใช้แอป' : 'เริ่มเลย'} icon="arrow-right" onPress={data.interests.length ? skipTutorial : startOnline} />
          {!data.interests.length && <Button label="ลองโหมดตัวอย่าง" icon="smartphone" variant="secondary" onPress={() => chooseDemoMode()} />}
          <Text style={styles.demoNote}>{usageStats.isSupported ? 'ให้สิทธิ์อ่านเวลาเล่นได้ที่หน้ากรอกเวลา' : 'แอปนี้ยังดูเวลาเล่นมือถือให้เองไม่ได้ ต้องกรอกเอง'}</Text>
        </ScrollView>
      ) : screen === 'connect' ? (
        <ScrollView contentContainerStyle={styles.onboardingWrap}>
          <Brand />
          {connect.status === 'loading' ? (
            <>
              <View accessibilityLiveRegion="polite" style={styles.connectRow}>
                <ActivityIndicator color={theme.color.ink} />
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
          <Text style={styles.demoNote}>{online ? 'กรอกเวลาเล่นเองได้ที่หน้าวันนี้' : usageStats.isSupported ? 'ตอนเริ่ม เวลาเล่นจะเป็นตัวเลขสมมติ อ่านจากมือถือได้ที่หน้ากรอกเวลา' : 'ตอนเริ่ม เวลาเล่นจะเป็นตัวเลขสมมติ แอปยังไม่ได้ต่อกับข้อมูลในมือถือคุณ'}</Text>
        </ScrollView>
      ) : screen === 'plan' ? (
        <ScrollView contentContainerStyle={styles.screenContent}>
          <BackButton label="กลับหน้าเดิม" onPress={() => setScreen(planFrom === 'onboarding' ? 'onboarding' : 'tabs')} />
          <Text style={styles.screenTitle}>เลือกแผนของคุณ</Text>
          <Text style={styles.body}>แตะเลือกได้ 1 อย่าง</Text>
          {planFrom === 'today' && <TriggerPicker value={selectedTrigger} onChange={setSelectedTrigger} />}
          {selectedTrigger !== '' && planOptions(selectedTrigger, data.interests).map((option, index) => (
            <PlanCard key={option.id} first={index === 0} sentence={planSentence(selectedTrigger, option)} onPress={() => choosePlan(selectedTrigger, option.id)} />
          ))}
        </ScrollView>
      ) : screen === 'usage' ? (
        <ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
          <BackButton label="กลับหน้าเดิม" onPress={() => setScreen('tabs')} />
          <Text style={styles.screenTitle}>กรอกเวลาเล่นวันนี้</Text>
          <Text style={styles.body}>{!usageStats.isSupported ? 'ดูเวลาในมือถือแล้วมากรอกเอง แอปยังดูเวลาเล่นโซเชียลให้เองไม่ได้' : phoneAllowed ? 'แอปอ่านเวลาจากมือถือให้แล้ว กดบันทึกได้เลย หรือแก้เลขเองก็ได้' : 'ให้สิทธิ์ข้างล่างเพื่อให้แอปอ่านให้เอง หรือดูในมือถือแล้วมากรอกเอง'}</Text>
          {usageStats.isSupported && !phoneAllowed && (
            <>
              <View style={styles.noteBand}>
                <Feather name="smartphone" size={19} color={theme.color.ink} />
                <View style={styles.flexOne}>
                  <Text style={styles.fieldLabel}>ให้แอปอ่านเวลาเล่นมือถือให้อัตโนมัติ</Text>
                  <Text style={styles.noteBandText}>กดปุ่มข้างล่างเพื่อเปิดตั้งค่า ไปที่ สิทธิ์การเข้าถึงการใช้งาน หา AETHER LINK แล้วเปิดไว้ ครั้งเดียวก็พอ</Text>
                </View>
              </View>
              <Button label="เปิดหน้าตั้งค่า" icon="smartphone" variant="secondary" onPress={openPhoneSettings} />
              {settingsFailed && <Text style={styles.demoNote}>เปิดหน้าตั้งค่าให้ไม่ได้ ลองไปที่ ตั้งค่า แล้วค้นหา สิทธิ์การเข้าถึงการใช้งาน เอง หรือกรอกเวลาข้างล่างแทน</Text>}
            </>
          )}
          {usageStats.isSupported && phoneAllowed && phoneUsage && (
            <View style={styles.noteBand}>
              <Feather name="smartphone" size={19} color={theme.color.ink} />
              <View style={styles.flexOne}>
                <Text style={styles.fieldLabel}>จากมือถือ วันนี้เล่นไป {usageMinutes(phoneUsage)} นาที</Text>
                {phoneUsage.apps.slice(0, 3).map((app) => <Text key={app.packageName} style={styles.noteBandText}>{app.label} {minutesFromMs(app.ms)} นาที</Text>)}
                {phoneUsage.apps.length === 0 && <Text style={styles.noteBandText}>ยังไม่มีข้อมูลวันนี้</Text>}
              </View>
            </View>
          )}
          {phoneNote !== '' && (
            <>
              <View style={styles.noteBand}>
                <Feather name="alert-circle" size={19} color={theme.color.ink} />
                <Text accessibilityLiveRegion="polite" style={styles.noteBandText}>{phoneNote}</Text>
              </View>
              <TextButton label="ลองอ่านใหม่" icon="refresh-cw" onPress={syncPhoneUsage} />
            </>
          )}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>วันนี้เล่นไปกี่นาที</Text>
            <TextInput accessibilityLabel="วันนี้เล่นไปกี่นาที" value={minutesInput} onChangeText={(value) => { usageEdited.current = true; setErrors({}); setMinutesInput(value); }} style={[styles.input, focusedField === 'minutes' && styles.inputFocused]} onFocus={() => setFocusedField('minutes')} onBlur={() => setFocusedField(null)} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
            <FieldError message={errors.minutes} />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>ตั้งไว้วันละไม่เกินกี่นาที</Text>
            <TextInput accessibilityLabel="ตั้งไว้วันละไม่เกินกี่นาที" value={goalInput} onChangeText={(value) => { setErrors({}); setGoalInput(value); }} style={[styles.input, focusedField === 'goal' && styles.inputFocused]} onFocus={() => setFocusedField('goal')} onBlur={() => setFocusedField(null)} keyboardType="number-pad" maxLength={4} selectTextOnFocus returnKeyType="done" />
            <FieldError message={errors.goal} />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>เล่นแอปอะไร</Text>
            <TextInput accessibilityLabel="เล่นแอปอะไร" value={appInput} onChangeText={(value) => { usageEdited.current = true; setAppInput(value); }} style={[styles.input, focusedField === 'app' && styles.inputFocused]} onFocus={() => setFocusedField('app')} onBlur={() => setFocusedField(null)} placeholder="โซเชียล" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
          </View>
          <View style={styles.noteBand}>
            <Feather name="info" size={17} color={theme.color.ink} />
            <Text style={styles.noteBandText}>{online ? 'เก็บไว้ในเครื่องนี้ และบันทึกออนไลน์ด้วย' : 'แอปนี้ยังเป็นแบบทดลอง ข้อมูลเก็บไว้ในเครื่องนี้'}</Text>
          </View>
          <Button label="บันทึกเวลา" icon="check" onPress={saveUsage} />
        </ScrollView>
      ) : screen === 'usageTest' ? (
        <UsageTestScreen onBack={() => setScreen('tabs')} />
      ) : screen === 'nudgeSettings' ? (
        <NudgeSettingsScreen settings={data.nudge} onChange={changeNudge} onBack={() => setScreen('tabs')} />
      ) : screen === 'pause' ? (
        <PauseScreen
          onFinished={finishPause}
          onQuest={() => openQuest()}
          onLeave={leavePause}
          reward={online ? undefined : `+${PAUSE_XP} XP`}
          soundOn={data.pauseSound}
          onToggleSound={() => setData((current) => ({ ...current, pauseSound: !current.pauseSound }))}
        />
      ) : screen === 'zen' ? (
        <ZenScreen
          endsAt={zen ? zen.endsAt : null}
          blocked={running && runningQuest ? `กำลังทำ${runningQuest.title}อยู่ ทำได้ทีละอย่างนะ` : undefined}
          sharedNote={online && data.squadName ? 'เพื่อนในทีมเห็นชื่อคุณและเวลาที่พักจบ' : undefined}
          onStart={startZen}
          onStop={stopZen}
          onBack={() => setScreen('tabs')}
        />
      ) : screen === 'quest' && viewedQuest ? (
        <ScrollView contentContainerStyle={styles.screenContent}>
          <BackButton label="กลับหน้าเดิม" onPress={leaveQuest} />
          <Text style={styles.screenTitle}>{viewedQuest.title}</Text>
          <Text style={styles.body}>{viewedQuest.description}</Text>
          <View style={[styles.questHero, running?.questId === viewedQuest.id && styles.questHeroRunning]}>
            <Text style={[styles.questNumber, running?.questId === viewedQuest.id && styles.questNumberRunning]}>{running?.questId === viewedQuest.id ? clock(secondsLeft) : viewedQuest.duration}</Text>
            <Text style={styles.questNumberLabel}>{running?.questId !== viewedQuest.id ? 'นาทีพักจอ' : secondsLeft > 0 ? 'เวลาที่เหลือ' : 'ครบเวลาแล้ว'}</Text>
          </View>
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
            <>
              <Text accessibilityLiveRegion="polite" style={styles.demoNote}>{secondsLeft > 0 ? 'วางมือถือได้เลย ปิดจอหรือออกจากหน้านี้ เวลาก็ยังนับต่อ' : 'กดปุ่มข้างล่างเพื่อรับ XP'}</Text>
              <Button key="done" label="ทำเสร็จแล้ว" icon="check-circle" onPress={completeQuest} disabled={secondsLeft > 0 || finishing} />
              <Button key="cancel" label="เลิกก่อน" icon="x" variant="secondary" onPress={cancelQuest} disabled={finishing} />
            </>
          ) : running && runningQuest ? (
            <>
              <View style={styles.noteBand}>
                <Feather name="clock" size={19} color={theme.color.ink} />
                <View style={styles.flexOne}><Text style={styles.fieldLabel}>กำลังทำภารกิจอื่นอยู่</Text><Text style={styles.noteBandText}>{runningQuest.title} ทำได้ทีละอย่างนะ</Text></View>
              </View>
              <Button label="กลับไปที่ภารกิจ" icon="arrow-right" onPress={() => openQuest(runningQuest)} />
            </>
          ) : zenActive ? (
            <>
              <View style={styles.noteBand}>
                <Feather name="clock" size={19} color={theme.color.ink} />
                <View style={styles.flexOne}><Text style={styles.fieldLabel}>กำลังพักจออยู่</Text><Text style={styles.noteBandText}>พักให้จบก่อน แล้วค่อยเริ่มภารกิจนะ</Text></View>
              </View>
              <Button label="กลับไปที่พักจอ" icon="arrow-right" onPress={openZen} />
            </>
          ) : (
            <>
              <Button key="start" label="เริ่มภารกิจ" icon="play" onPress={() => startQuest(viewedQuest)} disabled={starting} />
              {fromRandom && <Button label="สุ่มใหม่" icon="shuffle" variant="secondary" onPress={() => openRandomQuest(viewedQuest.id)} disabled={starting} />}
              <View style={styles.linkRow}>
                {!fromRandom && <TextButton label="สุ่มภารกิจ" icon="shuffle" onPress={() => openRandomQuest(viewedQuest.id)} />}
                <TextButton label={todayPlan ? 'เปลี่ยนแผน' : 'ตั้งแผนพักจอ'} icon={todayPlan ? 'repeat' : 'flag'} onPress={openPlan} />
              </View>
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
                <PageHeader title="เผลอไถอยู่หรือเปล่า?" body="ถ้าไถเพลินทั้งที่ไม่ได้ตั้งใจ หยุดตรงนี้ได้เลย" />
                {!online && (
                  // Demo says so where people look first, with a one-tap way to go online.
                  <View style={styles.demoBar}>
                    <Text style={[styles.helper, styles.flexShrink]}>โหมดตัวอย่าง</Text>
                    <TextButton label="ใช้ออนไลน์" icon="wifi" onPress={switchToOnline} />
                  </View>
                )}

                <View style={styles.rescue}>
                  <Text style={styles.rescueLabel}>{running && runningQuest ? 'ภารกิจกำลังเดินอยู่' : 'ไม่ต้องรอให้เกินเวลา'}</Text>
                  <Text style={styles.rescueTitle}>{running && runningQuest ? runningQuest.title : zenActive ? 'กำลังพักจออยู่' : 'อยากหยุดไถตอนนี้ไหม?'}</Text>
                  <Text style={styles.rescueBody}>{running && runningQuest ? 'กลับไปดูเวลาที่เหลือได้' : zenActive ? 'กลับไปดูเวลาที่เหลือได้' : 'หายใจช้า ๆ 20 วินาที แล้วเลือกว่าจะทำอะไรต่อ'}</Text>
                  {running && runningQuest
                    ? <Button label="กลับไปที่ภารกิจ" icon="arrow-right" onPress={() => openQuest(runningQuest)} />
                    : zenActive
                      ? <Button label="กลับไปที่พักจอ" icon="moon" onPress={openZen} />
                      : (
                        <>
                          <Button label="ช่วยฉันหยุดไถ" icon="pause" onPress={() => openPause()} />
                          <View style={styles.rescueLink}><TextButton label="หรือพักจอยาว 15–60 นาที" icon="moon" onPress={openZen} /></View>
                        </>
                      )}
                </View>

                {usageStats.isSupported && (
                  <Pressable accessibilityRole="button" onFocus={() => setFocusedField('nudge')} onBlur={() => setFocusedField(null)} onPress={() => setScreen('nudgeSettings')} style={({ pressed }) => [styles.nudgeRow, pressed && styles.pressed, focusedField === 'nudge' && styles.focused]}>
                    <View style={styles.teaserBadge}><Feather name="bell" size={18} color={theme.color.ink} /></View>
                    <View style={styles.flexOne}><Text style={styles.teaserTitle}>ตัวช่วยหยุดไถ: {data.nudge.enabled ? 'เปิดอยู่' : 'ปิดอยู่'}</Text><Text style={styles.teaserBody}>{data.nudge.enabled ? `สะกิดเมื่อไถติดกัน ${data.nudge.thresholdMin} นาที` : 'ให้แอปสะกิดตอนเผลอไถ'}</Text></View>
                    <Feather name="chevron-right" size={18} color={theme.color.inkSoft} />
                  </Pressable>
                )}

                <View style={styles.ledger}>
                  <View style={styles.ledgerTop}>
                    <Text style={[styles.cardLabel, styles.flexShrink]}>วันนี้เล่น{data.usageAuto && !data.usageIsSample ? 'มือถือ' : data.appName}ไป</Text>
                    <Text style={styles.cardLabel}>{data.usageIsSample ? (online ? 'ยังไม่ได้กรอก' : 'ตัวเลขสมมติ') : data.usageAuto ? 'อ่านจากมือถือ' : 'คุณกรอกเอง'}</Text>
                  </View>
                  <View style={styles.usageTop}>
                    <Text style={styles.usageFigure}>{usageNow}<Text style={styles.usageUnit}> นาที</Text></Text>
                    <Text style={[styles.statusText, overGoal && styles.statusOverText]}>{overGoal ? 'เล่นเกินแล้ว' : 'ยังไม่เกิน'}</Text>
                  </View>
                  <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.max(usagePercent * 100, 3)}%`, backgroundColor: overGoal ? theme.color.accent : theme.color.ink }]} /></View>
                  <View style={styles.goalRow}>
                    <Text style={[styles.goalLine, styles.flexShrink]}>ตั้งไว้ไม่เกิน {data.goal} นาที</Text>
                    <TextButton label="แก้เวลา" icon="edit-2" onPress={() => { setErrors({}); setMinutesInput(String(usageNow)); setGoalInput(String(data.goal)); setScreen('usage'); }} />
                  </View>
                </View>
                <View style={styles.questTile}>
                  {running && runningQuest ? (
                    <View style={styles.questRow}>
                      <View style={styles.flexOne}>
                        <Text style={styles.cardLabel}>{secondsLeft > 0 ? `เหลือ ${clock(secondsLeft)}` : 'ครบเวลาแล้ว'}</Text>
                        <Text style={styles.questRowTitle}>กำลังทำ: {runningQuest.title}</Text>
                      </View>
                      <Feather name="clock" size={20} color={theme.color.ink} />
                    </View>
                  ) : (
                    <Pressable accessibilityRole="button" accessibilityLabel={todayPlan ? `ดูภารกิจ ${quest.title} ${todayPlan}` : `ดูภารกิจ ${quest.title}`} onFocus={() => setFocusedField('quest')} onBlur={() => setFocusedField(null)} onPress={() => openQuest()} style={({ pressed }) => [styles.questRow, pressed && styles.pressed, focusedField === 'quest' && styles.focused]}>
                      <View style={styles.pinkSticker}><Feather name="star" size={18} color={theme.color.white} /></View>
                      <View style={styles.flexOne}>
                        <Text style={styles.cardLabel}>{overGoal ? 'ถึงเวลาพักแล้ว' : 'ภารกิจสำหรับคุณ'}</Text>
                        <Text style={styles.questRowTitle}>{todayPlan !== '' ? todayPlan : quest.title}</Text>
                        <Text style={styles.teaserBody}>{quest.description}</Text>
                        <View style={styles.questMeta}>
                          <Text style={styles.questMetaText}>{quest.duration} นาที</Text>
                          <Text style={styles.questMetaText}>{interestLabels[quest.interest]}</Text>
                          <Text style={styles.xpText}>+{quest.xp + squadBonus} XP</Text>
                          <View style={styles.rowAction}><Text style={styles.rowActionText}>ดูภารกิจ</Text><Feather name="chevron-right" size={18} color={theme.color.ink} /></View>
                        </View>
                      </View>
                    </Pressable>
                  )}
                </View>

                {friendRow && !running && (
                  <View style={styles.friendBox}>
                    {!online && <Text style={styles.cardLabel}>ตัวอย่าง</Text>}
                    <Text style={styles.teaserTitle}>{`เพื่อนในทีม${friendRow.count === null ? '' : ` ${friendRow.count} คน`}กำลัง${friendRow.quest.title}อยู่ ไปด้วยไหม`}</Text>
                    <View style={styles.friendActions}>
                      <View style={styles.friendAction}><Button label="ไปด้วย" icon="users" variant="secondary" onPress={() => { openQuest(friendRow.quest); startQuest(friendRow.quest); }} /></View>
                      <View style={styles.friendAction}><Button label="ไว้ก่อน" icon="x" variant="secondary" onPress={() => setDismissedFriends((current) => [...current, friendRow.key])} /></View>
                    </View>
                  </View>
                )}

                <Pressable accessibilityRole="button" onFocus={() => setFocusedField('teaser')} onBlur={() => setFocusedField(null)} onPress={() => setTab('squad')} style={({ pressed }) => [styles.squadTeaser, pressed && styles.pressed, focusedField === 'teaser' && styles.focused]}>
                  <View style={styles.teaserBadge}><Feather name="users" size={18} color={theme.color.ink} /></View>
                  <View style={styles.flexOne}><Text style={styles.teaserTitle}>{data.squadName ? 'ดูทีมของคุณ' : 'สร้างทีม'}</Text><Text style={styles.teaserBody}>ชวนเพื่อนมาทำภารกิจด้วยกัน</Text></View><Feather name="chevron-right" size={18} color={theme.color.inkSoft} />
                </Pressable>
              </>
            )}

            {tab === 'squad' && (
              <>
                <PageHeader title={data.squadName ? 'ทำภารกิจกับทีม' : 'สร้างทีม'} body={data.squadName ? 'ทำภารกิจด้วยกัน และชวนเพื่อนเพิ่ม' : online ? 'ตั้งชื่อทีม หรือใส่รหัสจากเพื่อน' : 'ตั้งชื่อทีม แล้วทำภารกิจกับเพื่อน'} />
                {!data.squadName && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>ชื่อทีม</Text>
                    <TextInput accessibilityLabel="ชื่อทีม" style={[styles.input, focusedField === 'squad' && styles.inputFocused]} onFocus={() => setFocusedField('squad')} onBlur={() => setFocusedField(null)} value={squadDraft} onChangeText={(value) => { setErrors({}); setSquadDraft(value); }} onSubmitEditing={createSquad} placeholder="ตั้งชื่อทีม" placeholderTextColor={theme.color.muted} maxLength={32} returnKeyType="done" />
                    <FieldError message={errors.squad} />
                    <Button label="สร้างทีม" icon="users" onPress={createSquad} disabled={squadBusy} />
                    <Text style={styles.helper}>{online ? 'สร้างทีมแล้วจะได้รหัสไว้ชวนเพื่อน' : 'แอปนี้ยังเป็นแบบทดลอง ข้อมูลทีมเก็บไว้ในเครื่องนี้'}</Text>
                  </View>
                )}
                {online && !data.squadName && (
                  <View style={[styles.fieldGroup, styles.joinBox]}>
                    <Text style={styles.fieldLabel}>มีรหัสจากเพื่อนไหม</Text>
                    <TextInput accessibilityLabel="มีรหัสจากเพื่อนไหม" style={[styles.input, focusedField === 'join' && styles.inputFocused]} onFocus={() => setFocusedField('join')} onBlur={() => setFocusedField(null)} value={joinDraft} onChangeText={(value) => { setErrors({}); setJoinDraft(value); }} onSubmitEditing={joinSquad} placeholder="AETHER-XXXXXX" placeholderTextColor={theme.color.muted} autoCapitalize="characters" autoCorrect={false} maxLength={20} returnKeyType="done" />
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
                  <Button label="ดูภารกิจนี้" icon="arrow-right" onPress={() => openQuest(recommended)}variant={data.squadName ? 'primary' : 'secondary'} />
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
                  {(online ? friendsZen.length > 0 : true) && (
                    <>
                      <View style={styles.squadRule} />
                      <View style={styles.squadPanelTop}><Text style={styles.cardLabel}>กำลังพักจอ</Text>{!online && <Text style={styles.cardLabel}>ตัวอย่าง</Text>}</View>
                      {online
                        ? friendsZen.map((friend, index) => <Text key={`${friend.name}-${index}`} style={styles.teaserBody}>{`${friend.name} พักจอถึง ${clockTime(friend.endsAt)}`}</Text>)
                        : <Text style={styles.teaserBody}>เพื่อนสมมติกำลังพักจออยู่ เพื่อนในทีมจริงจะเห็นแบบนี้</Text>}
                    </>
                  )}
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
                  <View style={styles.statBlock}><Text style={styles.statValue}>{data.stopsToday}</Text><Text style={styles.statLabel}>หยุดไถได้วันนี้</Text></View>
                  <View style={[styles.statBlock, styles.statBlockRight]}><Text style={styles.statValue}>{data.completed.length}</Text><Text style={styles.statLabel}>ภารกิจที่ทำแล้ว</Text></View>
                  <View style={[styles.statBlock, styles.statBlockRight]}><Text style={styles.statValue}>{data.squadXp}</Text><Text style={styles.statLabel}>XP ของทีมวันนี้</Text></View>
                </View>
                <View style={styles.stopRecord}>
                  <Text style={styles.stopRecordTitle}>วันนี้ได้เวลาคืนมา {wonBack.minutes} นาที</Text>
                  <Text style={styles.helper}>{wonBack.note}</Text>
                  {usageStats.isSupported && data.nudge.enabled && <Text style={styles.teaserBody}>หยุดไถได้ {data.nudgeStopsToday} จาก {nudgeCount} ครั้งที่แอปสะกิด</Text>}
                </View>
                <Text style={styles.sectionTitle}>ทำอะไรไปแล้วบ้าง</Text>
                {data.completed.length ? [...data.completed].reverse().map((entry, index) => (
                  <View key={`${entry.title}-${index}`} style={styles.logRow}><View style={styles.logCheck}><Feather name="check" size={16} color={theme.color.ink} /></View><Text style={styles.logTitle}>{entry.title}</Text><Text style={styles.logXP}>+{entry.xp} XP</Text></View>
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
                {TEST_BUILD && Platform.OS === 'android' && <TextButton label="ทดสอบเวลาเล่น (เฉพาะแอปทดสอบ)" icon="tool" onPress={() => setScreen('usageTest')} />}
                {lockTestOn && <LockTest />}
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
  return <View style={styles.brand}><View style={styles.brandMark}><Feather name="arrow-up-right" size={16} color={theme.color.ink} /></View><Text style={styles.brandName}>AETHER LINK</Text>{onHelp ? <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onHelp} style={({ pressed }) => [styles.helpButton, pressed && styles.pressed, focused && styles.focused]}><Feather name="help-circle" size={16} color={theme.color.ink} /><Text style={styles.helpText}>ดูวิธีใช้</Text></Pressable> : <Text style={styles.brandNote}>เวลาเป็นของคุณ</Text>}</View>;
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return <View style={styles.step}><View style={styles.stepBadge}><Text style={styles.stepNumber}>{n}</Text></View><View style={styles.flexOne}><Text style={styles.stepTitle}>{title}</Text><Text style={styles.teaserBody}>{body}</Text></View></View>;
}

function PageHeader({ title, body }: { title: string; body: string }) {
  return <View style={styles.pageHeader}><Text style={styles.screenTitle}>{title}</Text><Text style={styles.body}>{body}</Text></View>;
}

function FieldError({ message }: { message?: string }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.fieldError}>{message}</Text> : null;
}

function TriggerPicker({ value, onChange }: { value: Trigger | ''; onChange: (value: Trigger) => void }) {
  return <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>ปกติคุณไถมือถือตอนไหน</Text><View accessibilityRole="radiogroup" accessibilityLabel="ปกติคุณไถมือถือตอนไหน" style={styles.chipWrap}>{triggers.map((item) => <ChoiceChip key={item} radio label={triggerLabels[item]} selected={value === item} onPress={() => onChange(item)} />)}</View></View>;
}

function PlanCard({ first, sentence, onPress }: { first: boolean; sentence: string; onPress: () => void }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.questCard, styles.planCard, first && styles.planCardFirst, pressed && styles.pressed, focused && styles.focused]}><Text style={styles.planCardText}>{sentence}</Text></Pressable>;
}

function ChoiceChip({ label, selected, onPress, radio = false }: { label: string; selected: boolean; onPress: () => void; radio?: boolean }) {
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked: selected }} aria-checked={selected} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.choiceChip, selected && styles.choiceChipSelected, pressed && styles.pressed, focused && styles.focused]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>{selected && <Feather name="check" size={15} color={theme.color.ink} />}</Pressable>;
}

function Button({ label, icon, onPress, compact = false, disabled = false, variant = 'primary' }: { label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; compact?: boolean; disabled?: boolean; variant?: 'primary' | 'secondary' }) {
  const [focused, setFocused] = useState(false);
  const secondary = variant === 'secondary';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} hitSlop={{ top: 2, bottom: 2 }} onPress={onPress} style={({ pressed }) => [styles.primaryButton, compact && styles.primaryButtonCompact, secondary && styles.secondaryButton, pressed && (secondary ? styles.pressed : styles.buttonPressed), focused && styles.buttonFocused, disabled && styles.buttonDisabled]}><Text style={[styles.primaryText, secondary && styles.secondaryText]}>{label}</Text><Feather name={icon} size={18} color={secondary ? theme.color.ink : theme.color.white} /></Pressable>;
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
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} style={({ pressed }) => [styles.tabItem, selected && styles.tabItemSelected, pressed && styles.pressed, focused && styles.tabFocused]}><Feather name={icon} size={19} color={selected ? theme.color.accentText : theme.color.muted} /><Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{label}</Text></Pressable>;
}

// Sticker: lime cards with a white edge and a hard ink shadow for the one thing that matters,
// sand cards for quiet things, pink pills for the main action, dashed rules between rows.
const sticker = {
  borderRadius: theme.radius.card,
  borderWidth: 5,
  borderColor: theme.color.paperLift,
  boxShadow: theme.shadow.card,
} as const;

const sand = {
  borderRadius: theme.radius.field,
  backgroundColor: theme.color.paperAlt,
} as const;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.paper },
  page: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md, backgroundColor: theme.color.paper },
  loadingText: { color: theme.color.inkSoft, fontSize: 16, fontFamily: theme.font.body },
  screenContent: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.md },
  onboardingWrap: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: theme.space.xl, paddingBottom: theme.space.xl, gap: theme.space.md },

  // Chrome
  brand: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  brandMark: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: theme.color.paperLift, backgroundColor: theme.sticker.lime, boxShadow: theme.shadow.small },
  brandName: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.display },
  brandNote: { marginLeft: 'auto', color: theme.color.muted, fontSize: 13, fontFamily: theme.font.body },
  helpButton: { marginLeft: 'auto', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: theme.radius.round, borderWidth: 1.5, borderColor: theme.color.rule },
  helpText: { color: theme.color.ink, fontSize: 14, fontFamily: theme.font.medium },
  noticeBar: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, paddingVertical: theme.space.sm, backgroundColor: theme.color.paperAlt },
  tabBar: { width: '100%', maxWidth: 520, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-around', backgroundColor: theme.color.paper, paddingTop: 6, paddingBottom: 6, paddingHorizontal: theme.space.sm, borderTopWidth: 1, borderTopColor: theme.color.rule },
  // The current tab turns pink and bold.
  tabItem: { minWidth: 88, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: theme.radius.round, paddingHorizontal: theme.space.md },
  tabItemSelected: {},
  tabLabel: { color: theme.color.muted, fontSize: 12, fontFamily: theme.font.body },
  tabLabelSelected: { color: theme.color.accentText, fontFamily: theme.font.display },
  tabFocused: { outlineColor: theme.color.focus, outlineWidth: 3 },

  // Type
  onboardingCopy: { paddingTop: theme.space.lg, paddingBottom: theme.space.sm, gap: theme.space.sm },
  onboardingTitle: { color: theme.color.ink, fontSize: 34, lineHeight: 48, fontFamily: theme.font.display, letterSpacing: -0.5 },
  pageHeader: { gap: 2 },
  screenTitle: { color: theme.color.ink, fontSize: 30, lineHeight: 42, fontFamily: theme.font.display, letterSpacing: -0.5 },
  sectionTitle: { color: theme.color.ink, fontSize: 20, lineHeight: 30, fontFamily: theme.font.display, marginTop: theme.space.sm },
  body: { color: theme.color.inkSoft, fontSize: 15, lineHeight: 24, fontFamily: theme.font.body },
  helper: { color: theme.color.muted, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  cardLabel: { color: theme.color.muted, fontSize: 13, lineHeight: 20, fontFamily: theme.font.strong },
  demoNote: { color: theme.color.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', paddingHorizontal: theme.space.sm, paddingTop: theme.space.xs, fontFamily: theme.font.body },
  teaserTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  teaserBody: { color: theme.color.muted, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  fieldError: { color: theme.color.warning, fontSize: 14, lineHeight: 21, fontFamily: theme.font.medium },
  flexOne: { flex: 1, minWidth: 0, gap: 2 },
  flexShrink: { flexShrink: 1 },

  // Tutorial steps: lime number dots on a dashed list.
  stepList: { marginTop: theme.space.xs },
  ruledList: { marginTop: theme.space.xs },
  step: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: theme.color.rule },
  stepBadge: { width: 32, height: 32, borderRadius: theme.radius.round, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.sticker.lime },
  stepNumber: { color: theme.color.ink, fontSize: 15, lineHeight: 22, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  stepTitle: { color: theme.color.ink, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },

  // Controls: the pink pill sits on a white ring and a hard ink shadow, and sinks when pressed.
  primaryButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, marginRight: 4, marginBottom: 5, borderRadius: theme.radius.control, backgroundColor: theme.color.accent, boxShadow: theme.shadow.button },
  primaryButtonCompact: { minHeight: 46, alignSelf: 'flex-start', marginTop: theme.space.sm, paddingHorizontal: theme.space.md },
  primaryText: { color: theme.color.white, fontSize: 16, lineHeight: 24, fontFamily: theme.font.strong },
  secondaryButton: { minHeight: 48, paddingHorizontal: theme.space.md, marginRight: 0, marginBottom: 0, borderWidth: 1.5, borderColor: theme.color.ink, backgroundColor: 'transparent', boxShadow: 'none' },
  secondaryText: { color: theme.color.ink },
  buttonPressed: { transform: [{ translateX: 3 }, { translateY: 4 }], boxShadow: theme.shadow.pressed },
  buttonFocused: { outlineColor: theme.color.focus, outlineWidth: 3, outlineOffset: 3 },
  buttonDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.75 },
  focused: { outlineColor: theme.color.focus, outlineWidth: 3 },
  backButton: { minHeight: 44, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: 8, marginLeft: -8, borderRadius: theme.radius.round },
  backText: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.strong },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: theme.space.lg },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.xs, paddingVertical: theme.space.xs },
  choiceChip: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: 2, borderColor: theme.color.rule, backgroundColor: 'transparent' },
  choiceChipSelected: { borderColor: theme.color.ink, backgroundColor: theme.color.paperAlt },
  choiceText: { color: theme.color.inkSoft, fontSize: 15, fontFamily: theme.font.body },
  choiceTextSelected: { color: theme.color.ink, fontFamily: theme.font.strong },
  fieldGroup: { gap: theme.space.xs, marginTop: theme.space.sm },
  fieldLabel: { color: theme.color.ink, fontSize: 15, fontFamily: theme.font.strong },
  input: { minHeight: 56, paddingHorizontal: theme.space.md, borderWidth: 2, borderColor: theme.color.ink, borderRadius: theme.radius.field, backgroundColor: 'transparent', color: theme.color.ink, fontSize: 22, fontFamily: theme.font.display },
  inputFocused: { outlineColor: theme.color.focus, outlineWidth: 3 },
  samplePill: { alignSelf: 'flex-start', borderRadius: theme.radius.round, backgroundColor: theme.color.paperLift, paddingHorizontal: 10, paddingVertical: 2 },
  sampleText: { color: theme.color.ink, fontSize: 12, lineHeight: 18, fontFamily: theme.font.medium },
  noteBand: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, padding: theme.space.md, ...sand },
  noteBandText: { flex: 1, color: theme.color.ink, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body },
  demoBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm, marginTop: -theme.space.xs },
  connectRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.lg },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },

  // Today: the lime rescue card, then screen time and the quest on sand.
  rescue: { ...sticker, backgroundColor: theme.sticker.lime, padding: theme.space.md, paddingBottom: theme.space.md + 4, gap: 4, marginRight: 4, marginBottom: 5 },
  rescueLabel: { color: theme.color.inkSoft, fontSize: 13, lineHeight: 20, fontFamily: theme.font.strong },
  rescueTitle: { color: theme.color.ink, fontSize: 22, lineHeight: 32, fontFamily: theme.font.display },
  nudgeRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.xs, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: theme.color.rule },
  stopRecord: { gap: 4, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.paperAlt },
  stopRecordTitle: { color: theme.color.ink, fontSize: 19, lineHeight: 28, fontFamily: theme.font.display },
  rescueLink: { alignItems: 'center', marginTop: 4 },
  rescueBody: { color: theme.color.inkSoft, fontSize: 14, lineHeight: 21, fontFamily: theme.font.body, marginBottom: theme.space.sm },
  ledger: { ...sand, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, gap: 4 },
  ledgerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  usageTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.space.sm },
  usageFigure: { color: theme.color.ink, fontSize: 44, lineHeight: 58, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  usageUnit: { color: theme.color.muted, fontSize: 16, fontFamily: theme.font.strong },
  statusText: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.strong },
  statusOverText: { color: theme.color.accentText },
  progressTrack: { height: 8, borderRadius: theme.radius.round, backgroundColor: theme.color.paperLift, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: theme.radius.round },
  goalRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  goalLine: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.body },
  ledgerRule: { height: 1, backgroundColor: theme.color.rule, marginVertical: 4 },
  questTile: { ...sand, paddingHorizontal: theme.space.sm, paddingVertical: 4 },
  questRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.xs, borderRadius: theme.radius.field },
  pinkSticker: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: theme.color.paperLift, backgroundColor: theme.sticker.pink, boxShadow: theme.shadow.small },
  questRowTitle: { color: theme.color.ink, fontSize: 17, lineHeight: 26, fontFamily: theme.font.display },
  questMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.xs, marginTop: 4 },
  questMetaText: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.medium },
  xpText: { color: theme.color.accentText, fontSize: 13, fontFamily: theme.font.display },
  rowAction: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 2 },
  rowActionText: { color: theme.color.ink, fontSize: 13, fontFamily: theme.font.strong },
  friendBox: { ...sand, padding: theme.space.md, gap: theme.space.sm },
  // Side by side when there is room, stacked on narrow phones.
  friendActions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  friendAction: { flexGrow: 1, flexBasis: 140 },
  squadTeaser: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.sm, borderTopWidth: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: theme.color.rule },
  teaserBadge: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: theme.color.paperLift, backgroundColor: theme.sticker.lime, boxShadow: theme.shadow.small },

  // Quest
  questHero: { ...sticker, backgroundColor: theme.sticker.lime, minHeight: 160, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.space.lg, marginRight: 4, marginBottom: 5 },
  questHeroRunning: { minHeight: 230 },
  questNumber: { color: theme.color.ink, fontSize: 68, lineHeight: 88, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  questNumberRunning: { fontSize: 80, lineHeight: 104 },
  questNumberLabel: { color: theme.color.inkSoft, fontSize: 13, fontFamily: theme.font.strong },
  infoCard: { gap: 0 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: theme.color.rule },
  infoLink: { paddingVertical: 4 },
  questStepText: { flex: 1, color: theme.color.inkSoft, fontSize: 15, lineHeight: 23, fontFamily: theme.font.body },
  rewardValue: { color: theme.color.accentText, fontSize: 18, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  questCard: { ...sand, padding: theme.space.md },
  planCard: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: 80 },
  planCardFirst: { ...sticker, backgroundColor: theme.sticker.lime, marginRight: 4, marginBottom: 5 },
  planCardText: { flex: 1, color: theme.color.ink, fontSize: 17, lineHeight: 27, fontFamily: theme.font.strong },

  // Team
  joinBox: { paddingTop: theme.space.sm, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: theme.color.rule },
  squadPanel: { ...sticker, backgroundColor: theme.sticker.lime, padding: theme.space.md, gap: theme.space.sm, marginTop: theme.space.md, marginRight: 4, marginBottom: 5 },
  squadPanelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.xs },
  squadName: { color: theme.color.ink, fontSize: 26, lineHeight: 38, fontFamily: theme.font.display },
  memberLabel: { color: theme.color.inkSoft, fontSize: 14, fontFamily: theme.font.body, marginLeft: 4 },
  squadRule: { height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: theme.color.inkSoft, marginVertical: theme.space.xs },
  squadQuestTitle: { color: theme.color.ink, fontSize: 19, lineHeight: 28, fontFamily: theme.font.display },

  // Progress
  progressStats: { flexDirection: 'row', alignItems: 'stretch' },
  statBlock: { flex: 1, alignItems: 'flex-start', gap: 0, paddingHorizontal: theme.space.sm, paddingVertical: theme.space.sm, borderBottomWidth: 1, borderBottomColor: theme.color.rule },
  statBlockRight: { borderLeftWidth: 1, borderLeftColor: theme.color.rule },
  statValue: { color: theme.color.ink, fontSize: 28, lineHeight: 40, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  statLabel: { color: theme.color.muted, fontSize: 13, fontFamily: theme.font.body },
  statRule: { height: 44, width: 1, backgroundColor: theme.color.rule },
  logRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, borderBottomWidth: 1, borderStyle: 'dashed', borderBottomColor: theme.color.rule },
  logCheck: { width: 28, height: 28, borderRadius: theme.radius.round, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.sticker.lime },
  logTitle: { flex: 1, color: theme.color.ink, fontSize: 16, fontFamily: theme.font.body },
  logXP: { color: theme.color.accentText, fontSize: 14, fontFamily: theme.font.display, fontVariant: ['tabular-nums'] },
  emptyState: { alignItems: 'flex-start', gap: theme.space.xs, paddingVertical: theme.space.md },
  emptyMark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 4, borderColor: theme.color.paperLift, backgroundColor: theme.sticker.lime, boxShadow: theme.shadow.small },
  emptyTitle: { color: theme.color.ink, fontSize: 19, lineHeight: 28, fontFamily: theme.font.display },
});
