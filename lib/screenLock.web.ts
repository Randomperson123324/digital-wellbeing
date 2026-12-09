// The website cannot lock a phone. Same functions as screenLock.ts, doing nothing.
export type LockState = 'none' | 'pinned' | 'locked' | 'unsupported';

export function lockState(): LockState {
  return 'unsupported';
}

export function startLock(): boolean {
  return false;
}

export function stopLock(): boolean {
  return false;
}
