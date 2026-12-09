// The website has no time's-up alert yet. Same functions as alerts.ts, doing nothing.
export function scheduleTimeUpAlert(_questTitle: string, _endsAt: number): Promise<boolean> {
  return Promise.resolve(true);
}

export function cancelTimeUpAlert(): Promise<void> {
  return Promise.resolve();
}

export function scheduleBreakAlert(_endsAt: number): Promise<boolean> {
  return Promise.resolve(true);
}

export function cancelBreakAlert(): Promise<void> {
  return Promise.resolve();
}

export function askNotificationPermission(): Promise<boolean> {
  return Promise.resolve(false);
}
