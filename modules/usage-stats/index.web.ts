// The website can't see phone usage: everything here says "not supported".
import type { InstalledApp, NudgeCounts, ScrollSessionNow, Usage, WatchSettings } from './types';

export type { AppUsage, InstalledApp, NudgeCounts, ScrollSessionNow, Usage, WatchSettings } from './types';

export const isSupported = false;

export function hasAccess(): boolean {
  return false;
}

export function openAccessSettings(): void {}

export function getUsage(_startMs: number, _endMs: number): Promise<Usage> {
  return Promise.reject(new Error('usage_not_supported'));
}

export function startOfDay(at: Date = new Date()): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
}

export function getTodayUsage(): Promise<Usage> {
  return Promise.reject(new Error('usage_not_supported'));
}

export const DEFAULT_FEEDS: string[] = [];
export function getCurrentSession(_packages: string[]): Promise<ScrollSessionNow> { return Promise.reject(new Error('usage_not_supported')); }
export function getFeedMs(_packages: string[], _startMs: number, _endMs: number): Promise<number> { return Promise.reject(new Error('usage_not_supported')); }
export function installedApps(_packages: string[]): InstalledApp[] { return []; }
export function configureWatch(_settings: WatchSettings): void {}
export function startWatch(): void {}
export function stopWatch(): void {}
export function isWatching(): boolean { return false; }
export function setBusyUntil(_untilMs: number): void {}
export function getNudgeCounts(): NudgeCounts { return { today: 0, total: 0, lastAt: 0 }; }
export function notificationsEnabled(): boolean { return false; }
export function simulateNudge(_seconds = 10): void {}
export function openBatterySettings(): boolean { return false; }
