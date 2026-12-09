export type AppUsage = {
  packageName: string;
  /** The app's name, or its package name if Android won't say. */
  label: string;
  ms: number;
  /** The home screen. Left out of totalMs. */
  isHome: boolean;
};

export type Usage = {
  startMs: number;
  endMs: number;
  /** All apps except the home screen, this app and the system bars. */
  totalMs: number;
  /** Longest first. Stays on the phone: never upload this list. */
  apps: AppUsage[];
};

/** The scrolling session going on right now. packageName is null when no feed app is in front. */
export type ScrollSessionNow = {
  packageName: string | null;
  label: string;
  startedAt: number;
  ms: number;
};

export type InstalledApp = { packageName: string; label: string };

export type NudgeCounts = { today: number; total: number; lastAt: number };

export type WatchSettings = {
  thresholdMin: number;
  packages: string[];
  /** Minutes after midnight; -1 for no quiet hours. */
  quietStartMin: number;
  quietEndMin: number;
};
