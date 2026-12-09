import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type AppUsage = { packageName: string; label: string; minutes: number };
export type TodayUsage = { totalMinutes: number; apps: AppUsage[] };

type NativeScreenTime = {
  hasPermission(): boolean;
  openSettings(): boolean;
  getTodayUsage(): Promise<TodayUsage>;
};

// Only the Android build that includes this module has it. iOS, web and Expo Go get null.
const native = Platform.OS === 'android' ? requireOptionalNativeModule<NativeScreenTime>('ScreenTime') : null;

/** True only in an Android build that includes the native module. */
export const screenTimeSupported = native !== null;

export function hasPermission(): boolean {
  try {
    return native?.hasPermission() === true;
  } catch {
    return false;
  }
}

/** Opens the phone's usage access page. Returns false when nothing could be opened. */
export function openSettings(): boolean {
  try {
    return native?.openSettings() === true;
  } catch {
    return false;
  }
}

/** Today's phone use from local midnight until now. Rejects when permission is missing or the read fails. */
export async function getTodayUsage(): Promise<TodayUsage> {
  if (!native) throw new Error('Screen time is not available here');
  const raw = await native.getTodayUsage();
  const total = Number(raw?.totalMinutes);
  return {
    totalMinutes: Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0,
    apps: Array.isArray(raw?.apps) ? raw.apps.map((app) => ({ packageName: String(app.packageName), label: String(app.label), minutes: Math.max(0, Math.round(Number(app.minutes) || 0)) })) : [],
  };
}
