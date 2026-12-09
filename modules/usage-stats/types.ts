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
  /** All apps except the home screen. */
  totalMs: number;
  /** Longest first. Stays on the phone: never upload this list. */
  apps: AppUsage[];
};
