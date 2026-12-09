// Android screen time, read on the phone through Usage access.
// iPhone, Expo Go and the website have no native module: there `isSupported` is false
// and the player types minutes by hand. Per-app data stays on the phone.
import { requireOptionalNativeModule } from 'expo';

import type { Usage } from './types';

export type { AppUsage, Usage } from './types';

type UsageStatsNative = {
  hasAccess(): boolean;
  openAccessSettings(): void;
  getUsage(startMs: number, endMs: number): Promise<Usage>;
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
