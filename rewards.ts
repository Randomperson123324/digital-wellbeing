// Levels, profile looks and badges: what XP is for.
// Total XP never goes down; a higher level unlocks more. Keep in step with supabase/rewards-and-timer.sql.
import type Feather from '@expo/vector-icons/Feather';
import { theme } from './theme';

export type FeatherName = keyof typeof Feather.glyphMap;

/** XP needed for level 1, 2, 3... */
export const levelXp = [0, 60, 150, 300, 500, 800];
export function levelFor(xp: number): number {
  return levelXp.filter((needed) => xp >= needed).length;
}

export type IconId = 'user' | 'sun' | 'star' | 'music' | 'zap' | 'award';
export type ColorId = 'paper' | 'lime' | 'pink' | 'ink' | 'gold';
export type FrameId = 'none' | 'white' | 'lime' | 'pink' | 'gold';

export const icons: { id: IconId; level: number; label: string; icon: FeatherName }[] = [
  { id: 'user', level: 1, label: 'คน', icon: 'user' },
  { id: 'sun', level: 1, label: 'พระอาทิตย์', icon: 'sun' },
  { id: 'star', level: 2, label: 'ดาว', icon: 'star' },
  { id: 'music', level: 3, label: 'เพลง', icon: 'music' },
  { id: 'zap', level: 4, label: 'สายฟ้า', icon: 'zap' },
  { id: 'award', level: 5, label: 'ริบบิ้น', icon: 'award' },
];

/** Card colours: background and the text colour that reads on it. */
export const colors: { id: ColorId; level: number; label: string; background: string; text: string }[] = [
  { id: 'paper', level: 1, label: 'ครีม', background: theme.color.paperLift, text: theme.color.ink },
  { id: 'lime', level: 1, label: 'เขียว', background: theme.color.accentAlt, text: theme.color.ink },
  { id: 'pink', level: 2, label: 'ชมพู', background: theme.color.accentDeep, text: theme.color.white },
  { id: 'ink', level: 4, label: 'ดำ', background: theme.color.ink, text: theme.color.white },
  { id: 'gold', level: 6, label: 'ทอง', background: theme.color.gold, text: theme.color.ink },
];

/** Ring around the avatar; `ring: null` means no frame. */
export const frames: { id: FrameId; level: number; label: string; ring: string | null }[] = [
  { id: 'none', level: 1, label: 'ไม่มีกรอบ', ring: null },
  { id: 'white', level: 2, label: 'กรอบขาว', ring: theme.color.white },
  { id: 'lime', level: 3, label: 'กรอบเขียว', ring: theme.color.accentAlt },
  { id: 'pink', level: 4, label: 'กรอบชมพู', ring: theme.color.accent },
  { id: 'gold', level: 5, label: 'กรอบทอง', ring: theme.color.gold },
];

export type BadgeId = 'first_quest' | 'ten_quests' | 'three_kinds' | 'team_five' | 'streak_three' | 'seven_days';

export const badges: { id: BadgeId; label: string; how: string; icon: FeatherName }[] = [
  { id: 'first_quest', label: 'ก้าวแรก', how: 'ทำภารกิจแรก', icon: 'flag' },
  { id: 'ten_quests', label: 'ขาประจำ', how: 'ทำครบ 10 ภารกิจ', icon: 'check-circle' },
  { id: 'three_kinds', label: 'ลองหลายแบบ', how: 'ทำภารกิจ 3 แบบ', icon: 'grid' },
  { id: 'team_five', label: 'เพื่อนซี้', how: 'ทำกับทีม 5 ครั้ง', icon: 'users' },
  { id: 'streak_three', label: 'ติดกัน 3 วัน', how: 'ทำ 3 วันติดกัน', icon: 'zap' },
  { id: 'seven_days', label: 'ครบ 7 วัน', how: 'ทำครบ 7 วัน', icon: 'calendar' },
];

/** Lifetime counters, kept on the phone for demo mode (online mode asks the server). */
export type Stats = {
  quests: number;
  teamQuests: number;
  kinds: string[];
  days: number;
  streak: number;
  bestStreak: number;
  lastDay: string;
};
export const emptyStats: Stats = { quests: 0, teamQuests: 0, kinds: [], days: 0, streak: 0, bestStreak: 0, lastDay: '' };

const dayNumber = (dateKey: string) => Math.round(Date.parse(`${dateKey}T00:00:00Z`) / 86_400_000);

export function addToStats(stats: Stats, interest: string, withTeam: boolean, dateKey: string): Stats {
  const sameDay = stats.lastDay === dateKey;
  const streak = sameDay ? stats.streak : stats.lastDay && dayNumber(dateKey) - dayNumber(stats.lastDay) === 1 ? stats.streak + 1 : 1;
  return {
    quests: stats.quests + 1,
    teamQuests: stats.teamQuests + (withTeam ? 1 : 0),
    kinds: stats.kinds.includes(interest) ? stats.kinds : [...stats.kinds, interest],
    days: stats.days + (sameDay ? 0 : 1),
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    lastDay: dateKey,
  };
}

export function earnedBadges(stats: Stats): BadgeId[] {
  const rules: Record<BadgeId, boolean> = {
    first_quest: stats.quests >= 1,
    ten_quests: stats.quests >= 10,
    three_kinds: stats.kinds.length >= 3,
    team_five: stats.teamQuests >= 5,
    streak_three: stats.bestStreak >= 3,
    seven_days: stats.days >= 7,
  };
  return badges.filter((badge) => rules[badge.id]).map((badge) => badge.id);
}

export type Look = { icon: IconId; color: ColorId; frame: FrameId };
export type PlayerCard = { name: string; look: Look; shownBadges: BadgeId[] };
export type Member = PlayerCard & { level: number; isMe: boolean };
export const defaultCard: PlayerCard = { name: 'เพื่อน', look: { icon: 'user', color: 'paper', frame: 'none' }, shownBadges: [] };

// Saved or remote values are used only when this version of the app knows them.
export const isBadgeId = (value: unknown): value is BadgeId => badges.some((badge) => badge.id === value);
const known = <T extends string>(list: { id: T }[], value: unknown, fallback: T): T => list.find((item) => item.id === value)?.id ?? fallback;
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

export function cardFrom(value: unknown): PlayerCard {
  const card = (value ?? {}) as { name?: unknown; look?: { icon?: unknown; color?: unknown; frame?: unknown }; shownBadges?: unknown };
  const name = typeof card.name === 'string' ? card.name.trim().slice(0, 20) : '';
  return {
    name: name || defaultCard.name,
    look: {
      icon: known(icons, card.look?.icon, 'user'),
      color: known(colors, card.look?.color, 'paper'),
      frame: known(frames, card.look?.frame, 'none'),
    },
    shownBadges: Array.isArray(card.shownBadges) ? card.shownBadges.filter(isBadgeId).slice(0, 3) : [],
  };
}

export function statsFrom(value: unknown): Stats {
  const stats = (value ?? {}) as Partial<Record<keyof Stats, unknown>>;
  return {
    quests: count(stats.quests),
    teamQuests: count(stats.teamQuests),
    kinds: Array.isArray(stats.kinds) ? stats.kinds.filter((kind): kind is string => typeof kind === 'string') : [],
    days: count(stats.days),
    streak: count(stats.streak),
    bestStreak: count(stats.bestStreak),
    lastDay: typeof stats.lastDay === 'string' ? stats.lastDay : '',
  };
}

/** The first thing still locked, for "N more XP unlocks ...". Null at the top level. */
export function nextUnlock(xp: number): { level: number; xpNeeded: number; labels: string[] } | null {
  const level = levelFor(xp) + 1;
  if (level > levelXp.length) return null;
  const labels = [
    ...icons.filter((item) => item.level === level).map((item) => `ไอคอน${item.label}`),
    ...frames.filter((item) => item.level === level).map((item) => item.label),
    ...colors.filter((item) => item.level === level).map((item) => `สี${item.label}`),
  ];
  return { level, xpNeeded: levelXp[level - 1] - xp, labels };
}
