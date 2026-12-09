import { requireOptionalNativeModule } from 'expo';

// Android screen pinning (app/ScreenLock.kt). The website uses screenLock.web.ts instead.
// "unsupported" means this build has no native lock, for example Expo Go.
export type LockState = 'none' | 'pinned' | 'locked' | 'unsupported';

type Native = { getState(): string; start(): boolean; stop(): boolean };
const native = requireOptionalNativeModule<Native>('ScreenLock');

export function lockState(): LockState {
  if (!native) return 'unsupported';
  try {
    const state = native.getState();
    return state === 'pinned' || state === 'locked' ? state : 'none';
  } catch {
    return 'unsupported';
  }
}

export function startLock(): boolean {
  try {
    return native ? native.start() : false;
  } catch {
    return false;
  }
}

export function stopLock(): boolean {
  try {
    return native ? native.stop() : false;
  } catch {
    return false;
  }
}
