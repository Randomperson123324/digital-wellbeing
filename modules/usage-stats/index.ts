// Android screen time, read on the phone through Usage access.
// iPhone, Expo Go and the website have no native module: there `isSupported` is false
// and the player types minutes by hand. Per-app data stays on the phone.
import { requireOptionalNativeModule } from 'expo';

import type { InstalledApp, NudgeCounts, ScrollSessionNow, Usage, WatchSettings } from './types';

export type { AppUsage, InstalledApp, NudgeCounts, ScrollSessionNow, Usage, WatchSettings } from './types';

type UsageStatsNative = {
  hasAccess(): boolean;
  openAccessSettings(): void;
  getUsage(startMs: number, endMs: number): Promise<Usage>;
  getCurrentSession(packages: string[]): Promise<ScrollSessionNow>;
  getFeedMs(packages: string[], startMs: number, endMs: number): Promise<number>;
  installedApps(packages: string[]): InstalledApp[];
  configureWatch(thresholdMin: number, packages: string[], quietStartMin: number, quietEndMin: number): void;
  startWatch(): void;
  stopWatch(): void;
  isWatching(): boolean;
  setBusyUntil(untilMs: number): void;
  getNudgeCounts(): NudgeCounts;
  notificationsEnabled(): boolean;
  simulateNudge(seconds: number): void;
  openBatterySettings(): boolean;
};

const native = requireOptionalNativeModule<UsageStatsNative>('UsageStats');

export const isSupported = native !== null;

/** True once the player has turned on Usage access for this app in Settings. */
export function hasAccess(): boolean {
  return native?.hasAccess() ?? false;
}

/** Opens the Usage access page in Settings. The player must turn the switch on themselves. */
export function openAccessSettings(): void {
  native?.openAccessSettings();
}

/** Time each app was in front between two moments (ms since 1970). Rejects if access is off. */
export function getUsage(startMs: number, endMs: number): Promise<Usage> {
  if (!native) return Promise.reject(new Error('usage_not_supported'));
  return native.getUsage(startMs, endMs);
}

export function startOfDay(at: Date = new Date()): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
}

/** Today's usage, from local midnight until now. */
export function getTodayUsage(): Promise<Usage> {
  const now = new Date();
  return getUsage(startOfDay(now), now.getTime());
}

// ── The scroll helper (Android only). Every call is safe where the module is missing. ──

/** TikTok (two package names), Instagram, Facebook, YouTube, X: the feeds counted by default. */
export const DEFAULT_FEEDS = [
  'com.zhiliaoapp.musically',
  'com.ss.android.ugc.trill',
  'com.instagram.android',
  'com.facebook.katana',
  'com.google.android.youtube',
  'com.twitter.android',
];

/** The feed app in front now and how long this session has run. Rejects if access is off. */
export function getCurrentSession(packages: string[]): Promise<ScrollSessionNow> {
  if (!native) return Promise.reject(new Error('usage_not_supported'));
  return native.getCurrentSession(packages);
}

/** Time in these apps between two moments. Rejects if access is off. */
export function getFeedMs(packages: string[], startMs: number, endMs: number): Promise<number> {
  if (!native) return Promise.reject(new Error('usage_not_supported'));
  return native.getFeedMs(packages, startMs, endMs);
}

export function installedApps(packages: string[]): InstalledApp[] {
  try { return native?.installedApps(packages) ?? []; } catch { return []; }
}

/** Saves the settings on the phone, where the watcher reads them. */
export function configureWatch(settings: WatchSettings): void {
  try { native?.configureWatch(settings.thresholdMin, settings.packages, settings.quietStartMin, settings.quietEndMin); } catch { /* not supported */ }
}

/** Starts the watcher. Throws if Usage access is off. */
export function startWatch(): void {
  native?.startWatch();
}

export function stopWatch(): void {
  try { native?.stopWatch(); } catch { /* already off */ }
}

export function isWatching(): boolean {
  try { return native?.isWatching() ?? false; } catch { return false; }
}

/** No nudges until this moment (a quest or long break running). 0 clears it. */
export function setBusyUntil(untilMs: number): void {
  try { native?.setBusyUntil(untilMs); } catch { /* not supported */ }
}

export function getNudgeCounts(): NudgeCounts {
  try { return native?.getNudgeCounts() ?? { today: 0, total: 0, lastAt: 0 }; } catch { return { today: 0, total: 0, lastAt: 0 }; }
}

export function notificationsEnabled(): boolean {
  try { return native?.notificationsEnabled() ?? false; } catch { return false; }
}

/** Test builds only: a nudge after a few seconds, for demos. */
export function simulateNudge(seconds = 10): void {
  try { native?.simulateNudge(seconds); } catch { /* not supported */ }
}

export function openBatterySettings(): boolean {
  try { return native?.openBatterySettings() ?? false; } catch { return false; }
}
