// Online sync for AETHER LINK. App.tsx talks to Supabase only through this file.
// Contract: the database side is supabase/schema.sql (tables + RPCs). Dates are the phone's local
// day as 'YYYY-MM-DD' (App.tsx getDateKey()), never the server clock.
import { isSupabaseConfigured, supabase } from './supabase';

export type RemoteSquad = {
  id: string;
  name: string;
  inviteCode: string;
  xp: number;
  todayXp: number;
  memberCount: number;
  isOwner: boolean;
};

export type RemoteState = {
  userId: string;
  interests: string[];
  goal: number;
  appName: string;
  xp: number;
  /** Minutes logged for dateKey, or null when nothing was logged that day. */
  usageToday: number | null;
  /** That day's completions, oldest first. */
  completedToday: { title: string; xp: number }[];
  squad: RemoteSquad | null;
  /** The player's plan; null until they make one. */
  trigger: string | null;
  planQuestId: string | null;
};

/** Teammates (never the caller) doing one quest right now. */
export type SquadNow = { questId: string; friendCount: number; latestStarted: string };

/** A teammate (never the caller) on a screen break. `endsAt` is an ISO time. */
export type SquadZen = { name: string; endsAt: string };

export type CompleteResult = { xpEarned: number; totalXp: number; squadBonus: number; squadXp: number | null };

export type SyncErrorCode =
  | 'not_configured' // no URL/key in .env
  | 'anonymous_disabled' // anonymous sign-ins are switched off in the Supabase dashboard
  | 'offline' // network failure
  | 'not_signed_in'
  | 'already_in_squad'
  | 'squad_not_found'
  | 'invalid_name'
  | 'quest_not_found'
  | 'invalid_date'
  | 'daily_limit'
  | 'too_early' // quest time has not passed
  | 'no_session' // quest was never started
  | 'locked_item' // look or badge not unlocked yet
  | 'unknown';

export class SyncError extends Error {
  code: SyncErrorCode;
  constructor(code: SyncErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

/** True when .env has a URL and publishable key. */
export const onlineAvailable = isSupabaseConfigured;

// Internals -----------------------------------------------------------------------------------------

const TIMEOUT_MS = 10_000;

const SERVER_CODES: SyncErrorCode[] = [
  'not_signed_in',
  'already_in_squad',
  'squad_not_found',
  'invalid_name',
  'quest_not_found',
  'invalid_date',
  'daily_limit',
  'too_early',
  'no_session',
  'locked_item',
];

const NETWORK_HINTS = ['Failed to fetch', 'Network request failed', 'fetch failed', 'NetworkError', 'Load failed'];

/** Turns anything thrown or returned by Supabase (or fetch) into a SyncError. */
function toSyncError(err: unknown): SyncError {
  if (err instanceof SyncError) return err;
  const e = (err ?? {}) as { message?: unknown; code?: unknown; name?: unknown };
  const message = typeof e.message === 'string' ? e.message : String(err ?? '');
  const code = typeof e.code === 'string' ? e.code : '';
  const name = typeof e.name === 'string' ? e.name : '';

  if (code === 'anonymous_provider_disabled' || message.includes('Anonymous sign-ins are disabled')) {
    return new SyncError('anonymous_disabled', message);
  }
  if (name === 'AuthRetryableFetchError' || NETWORK_HINTS.some((hint) => message.includes(hint))) {
    return new SyncError('offline', message);
  }
  for (const serverCode of SERVER_CODES) {
    if (message.includes(serverCode)) return new SyncError(serverCode, message);
  }
  return new SyncError('unknown', message || 'unknown');
}

/** Rejects with an `offline` SyncError when the call takes longer than TIMEOUT_MS. */
function withTimeout<T>(work: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SyncError('offline', 'timeout')), TIMEOUT_MS);
  });
  return Promise.race([Promise.resolve(work), timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/** Runs a Supabase call ({ data, error }) with a timeout; throws SyncError on any failure. */
async function run<R extends { data: unknown; error: unknown }>(work: PromiseLike<R>): Promise<R['data']> {
  let result: R;
  try {
    result = await withTimeout(work);
  } catch (err) {
    throw toSyncError(err);
  }
  if (result.error) throw toSyncError(result.error);
  return result.data;
}

function client() {
  if (!supabase) throw new SyncError('not_configured');
  return supabase;
}

/** The signed-in user's id from the saved session. Throws `not_signed_in` when there is none. */
async function requireUserId(): Promise<string> {
  const db = client();
  const { session } = await run(db.auth.getSession());
  if (!session) throw new SyncError('not_signed_in');
  return session.user.id;
}

type SquadRow = {
  id: string;
  name: string;
  invite_code: string;
  xp: number;
  today_xp: number;
  member_count: number;
  is_owner: boolean;
};

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T | undefined) ?? null;
  return (data as T | null) ?? null;
}

function toSquad(row: SquadRow): RemoteSquad {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    xp: row.xp ?? 0,
    todayXp: row.today_xp ?? 0,
    memberCount: row.member_count ?? 0,
    isOwner: Boolean(row.is_owner),
  };
}

function requireSquad(data: unknown): RemoteSquad {
  const row = firstRow<SquadRow>(data);
  if (!row) throw new SyncError('unknown', 'no squad returned');
  return toSquad(row);
}

// Public API ----------------------------------------------------------------------------------------

/** Reuses a saved session or signs in anonymously. Resolves with the user id. Throws SyncError. */
export async function signIn(): Promise<string> {
  const db = client();
  let session: { user: { id: string } } | null = null;
  try {
    ({ session } = await run(db.auth.getSession()));
  } catch (err) {
    // A rejected stored refresh token clears the session; fall through to a fresh anonymous sign-in.
    if (toSyncError(err).code === 'offline') throw err;
  }
  if (session) return session.user.id;
  const { user } = await run(db.auth.signInAnonymously());
  if (!user) throw new SyncError('unknown', 'no user returned');
  return user.id;
}

/** Everything the app needs for one day. Throws SyncError. */
export async function loadRemote(dateKey: string): Promise<RemoteState> {
  const db = client();
  const userId = await requireUserId();

  const [profile, usage, completions, squadRows, planRow] = await Promise.all([
    run(
      db
        .from('profiles')
        .select('interests, daily_goal_minutes, app_name, xp')
        .eq('id', userId)
        .maybeSingle(),
    ),
    run(
      db
        .from('usage_logs')
        .select('minutes')
        .eq('user_id', userId)
        .eq('log_date', dateKey)
        .maybeSingle(),
    ),
    run(
      db
        .from('quest_completions')
        .select('title, xp_earned')
        .eq('user_id', userId)
        .eq('completed_on', dateKey)
        .order('completed_at', { ascending: true }),
    ),
    run(db.rpc('get_my_squad', { on_date: dateKey })),
    // Separate and forgiving: these columns only exist once plan-and-friends.sql has been run.
    run(db.from('profiles').select('scroll_trigger, plan_quest_id').eq('id', userId).maybeSingle()).catch(() => null),
  ]);

  const p = profile as { interests: string[] | null; daily_goal_minutes: number; app_name: string; xp: number } | null;
  const u = usage as { minutes: number } | null;
  const c = (completions ?? []) as { title: string; xp_earned: number }[];
  const squadRow = firstRow<SquadRow>(squadRows);
  const plan = planRow as { scroll_trigger: string | null; plan_quest_id: string | null } | null;

  return {
    userId,
    // Defaults match the column defaults in schema.sql, in case the sign-up trigger has not run yet.
    interests: p?.interests ?? [],
    goal: p?.daily_goal_minutes ?? 60,
    appName: p?.app_name ?? 'โซเชียล',
    xp: p?.xp ?? 0,
    usageToday: u ? u.minutes : null,
    completedToday: c.map((row) => ({ title: row.title, xp: row.xp_earned })),
    squad: squadRow ? toSquad(squadRow) : null,
    trigger: plan?.scroll_trigger ?? null,
    planQuestId: plan?.plan_quest_id ?? null,
  };
}

/** Saves interests, daily goal and app name. Never XP. Throws SyncError. */
export async function saveProfile(profile: { interests: string[]; goal: number; appName: string }): Promise<void> {
  const db = client();
  const userId = await requireUserId();
  await run(
    db
      .from('profiles')
      .update({ interests: profile.interests, daily_goal_minutes: profile.goal, app_name: profile.appName })
      .eq('id', userId),
  );
}

/** Upserts the day's minutes. Never call it with sample (demo) usage. Throws SyncError. */
export async function saveUsage(dateKey: string, appName: string, minutes: number): Promise<void> {
  const db = client();
  const userId = await requireUserId();
  await run(
    db.from('usage_logs').upsert(
      {
        user_id: userId,
        log_date: dateKey,
        app_name: appName,
        minutes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,log_date' },
    ),
  );
}

/** The server decides the XP (quest reward + 10 when in a squad). Throws SyncError. */
export async function completeQuest(questId: string, dateKey: string): Promise<CompleteResult> {
  const db = client();
  await requireUserId();
  const data = await run(db.rpc('complete_quest', { quest_id: questId, on_date: dateKey }));
  const row = firstRow<{ xp_earned: number; total_xp: number; squad_bonus: number; squad_xp: number | null }>(data);
  if (!row) throw new SyncError('unknown', 'no result returned');
  return {
    xpEarned: row.xp_earned,
    totalXp: row.total_xp,
    squadBonus: row.squad_bonus,
    squadXp: row.squad_xp ?? null,
  };
}

export async function createSquad(name: string, dateKey: string): Promise<RemoteSquad> {
  const db = client();
  await requireUserId();
  return requireSquad(await run(db.rpc('create_squad', { squad_name: name, on_date: dateKey })));
}

export async function joinSquad(code: string, dateKey: string): Promise<RemoteSquad> {
  const db = client();
  await requireUserId();
  return requireSquad(await run(db.rpc('join_squad_by_code', { code, on_date: dateKey })));
}

export async function leaveSquad(): Promise<void> {
  const db = client();
  await requireUserId();
  await run(db.rpc('leave_squad'));
}

/** Ends the anonymous session (used when switching to demo mode is not enough, e.g. a reset). */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  await run(supabase.auth.signOut().then(({ error }) => ({ data: null, error })));
}

// Plan and friends-now (database side: supabase/plan-and-friends.sql). Until that file has been run,
// these must fail on their own without breaking sign-in, loadRemote or the other saves.

/** Saves the player's plan to profiles.scroll_trigger / plan_quest_id. Throws SyncError. */
export async function savePlan(trigger: string, planQuestId: string): Promise<void> {
  const db = client();
  const userId = await requireUserId();
  await run(db.from('profiles').update({ scroll_trigger: trigger, plan_quest_id: planQuestId }).eq('id', userId));
}

/**
 * Starts the quest timer on the server (and shows the caller as doing it). Resolves with the finish time
 * and the server clock, so the phone can correct its own. Throws SyncError.
 */
export async function startQuestSession(questId: string): Promise<{ endsAt: string; serverNow: string }> {
  const db = client();
  await requireUserId();
  const row = firstRow<{ ends_at: string; server_now: string }>(await run(db.rpc('start_quest_session', { quest_id: questId })));
  if (!row) throw new SyncError('unknown', 'no session returned');
  return { endsAt: row.ends_at, serverNow: row.server_now };
}

export async function stopQuestSession(): Promise<void> {
  const db = client();
  await requireUserId();
  await run(db.rpc('stop_quest_session'));
}

/** Newest first. Empty when no teammate is doing anything, or the caller has no team. Throws SyncError. */
export async function getSquadNow(): Promise<SquadNow[]> {
  const db = client();
  await requireUserId();
  const data = await run(db.rpc('get_squad_now'));
  const rows = (data ?? []) as { quest_id: string; friend_count: number; latest_started: string }[];
  return rows.map((row) => ({ questId: row.quest_id, friendCount: row.friend_count, latestStarted: row.latest_started }));
}

// Screen breaks (database side: supabase/zen-mode.sql). A break gives no XP. Every call throws SyncError,
// and fails the same way until that file has been run, so callers must treat it as optional.

export async function startZen(minutes: number): Promise<void> {
  const db = client();
  await requireUserId();
  await run(db.rpc('start_zen', { minutes }));
}

export async function stopZen(): Promise<void> {
  const db = client();
  await requireUserId();
  await run(db.rpc('stop_zen'));
}

/** Teammates on a break right now, soonest to finish first. Empty when nobody is, or the caller has no team. */
export async function getSquadZen(): Promise<SquadZen[]> {
  const db = client();
  await requireUserId();
  const data = await run(db.rpc('get_squad_zen'));
  const rows = (data ?? []) as { display_name: string; ends_at: string }[];
  return rows.map((row) => ({ name: row.display_name, endsAt: row.ends_at }));
}

// Levels, badges and looks (database side: supabase/rewards-and-timer.sql).

export type RemoteProgress = {
  xp: number;
  level: number;
  badges: string[];
  name: string;
  look: { icon: string; color: string; frame: string };
  shownBadges: string[];
};
export type RemoteMember = { name: string; level: number; look: { icon: string; color: string; frame: string }; shownBadges: string[]; isMe: boolean };

type LookRow = { display_name: string; level: number; look_icon: string; look_color: string; look_frame: string; shown_badges: string[] | null };
const toLook = (row: LookRow) => ({ icon: row.look_icon, color: row.look_color, frame: row.look_frame });

export async function getMyProgress(): Promise<RemoteProgress> {
  const db = client();
  await requireUserId();
  const row = firstRow<LookRow & { xp: number; badges: string[] | null }>(await run(db.rpc('get_my_progress')));
  if (!row) throw new SyncError('unknown', 'no profile returned');
  return { xp: row.xp, level: row.level, badges: row.badges ?? [], name: row.display_name, look: toLook(row), shownBadges: row.shown_badges ?? [] };
}

/** The server rejects locked items and unearned badges with `locked_item`. */
export async function saveLook(name: string, look: { icon: string; color: string; frame: string }, shownBadges: string[]): Promise<void> {
  const db = client();
  await requireUserId();
  await run(db.rpc('save_look', { new_name: name, new_icon: look.icon, new_color: look.color, new_frame: look.frame, new_badges: shownBadges }));
}

/** Cards of the caller's team, oldest member first; empty without a team. */
export async function getSquadMembers(): Promise<RemoteMember[]> {
  const db = client();
  await requireUserId();
  const rows = ((await run(db.rpc('get_squad_members'))) ?? []) as (LookRow & { is_me: boolean })[];
  return rows.map((row) => ({ name: row.display_name, level: row.level, look: toLook(row), shownBadges: row.shown_badges ?? [], isMe: row.is_me }));
}
