package com.aetherlink.usagestats

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

// UsageEvents.Event types, written as numbers so the module builds on any SDK level.
internal const val ACTIVITY_RESUMED = 1        // MOVE_TO_FOREGROUND before Android 10
internal const val ACTIVITY_PAUSED = 2         // MOVE_TO_BACKGROUND before Android 10
internal const val SCREEN_NON_INTERACTIVE = 16 // Android 9+
internal const val ACTIVITY_STOPPED = 23       // Android 10+
internal const val DEVICE_SHUTDOWN = 26        // Android 10+

/**
 * The scrolling session going on right now: time in feed apps, counted as one session while the
 * player keeps coming back within [gapMs] (a quick look at a chat, the screen off for a minute).
 * Switching from one feed app to another (TikTok to Instagram) is the same session.
 */
internal data class ScrollSessionNow(
  /** The feed app in front now, or null when no feed app is in front. */
  val packageName: String?,
  val startedAt: Long,
  /** Time in feed apps during this session, gaps left out. 0 when no feed app is in front. */
  val ms: Long
)

internal object ScrollSession {
  private const val LOOK_BACK_MS = 3L * 60 * 60 * 1000

  fun current(context: Context, feedPackages: Set<String>, now: Long = System.currentTimeMillis(), gapMs: Long = 2L * 60 * 1000): ScrollSessionNow {
    val none = ScrollSessionNow(null, 0L, 0L)
    if (feedPackages.isEmpty()) return none
    val intervals = feedIntervals(context, feedPackages, now - LOOK_BACK_MS, now)
    val last = intervals.lastOrNull() ?: return none
    // Only a feed app in front right now makes a session to talk about.
    if (last.end < now || last.pkg == null) return none

    var startedAt = last.start
    var ms = last.end - last.start
    var nextStart = last.start
    for (i in intervals.size - 2 downTo 0) {
      val item = intervals[i]
      if (nextStart - item.end > gapMs) break
      ms += item.end - item.start
      startedAt = item.start
      nextStart = item.start
    }
    return ScrollSessionNow(last.pkg, startedAt, ms)
  }

  /** Time in feed apps between two moments, for "time won back" after a stop. */
  fun feedMs(context: Context, feedPackages: Set<String>, startMs: Long, endMs: Long): Long =
    feedIntervals(context, feedPackages, startMs, minOf(endMs, System.currentTimeMillis())).sumOf { it.end - it.start }

  private class Interval(val pkg: String?, val start: Long, val end: Long)

  // Feed-app stretches in front of the player, in time order. The one still open ends at `end`.
  private fun feedIntervals(context: Context, feedPackages: Set<String>, start: Long, end: Long): List<Interval> {
    if (end <= start) return emptyList()
    val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val out = ArrayList<Interval>()
    val openActivities = HashMap<String, MutableSet<String>>()
    val frontSince = HashMap<String, Long>()
    val seen = HashSet<String>()

    fun close(pkg: String, from: Long, to: Long) {
      if (to > from && feedPackages.contains(pkg)) out.add(Interval(pkg, from, to))
    }
    fun closeAll(at: Long) {
      for ((pkg, since) in frontSince) close(pkg, since, at)
      frontSince.clear()
      openActivities.clear()
    }

    val events = manager.queryEvents(start, end)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val at = event.timeStamp
      when (event.eventType) {
        SCREEN_NON_INTERACTIVE, DEVICE_SHUTDOWN -> closeAll(at)
        ACTIVITY_RESUMED -> {
          val pkg = event.packageName ?: continue
          val activity = event.className ?: pkg
          val open = openActivities.getOrPut(pkg) { HashSet() }
          if (open.isEmpty()) frontSince[pkg] = at
          open.add(activity)
          seen.add(pkg)
        }
        ACTIVITY_PAUSED, ACTIVITY_STOPPED -> {
          val pkg = event.packageName ?: continue
          val activity = event.className ?: pkg
          val open = openActivities[pkg]
          if (open != null && open.remove(activity)) {
            if (open.isEmpty()) {
              frontSince.remove(pkg)?.let { close(pkg, it, at) }
              openActivities.remove(pkg)
            }
          } else if (seen.add(pkg)) {
            close(pkg, start, at)
          }
        }
      }
    }
    // Still in front at the end: an open stretch up to `end`.
    for ((pkg, since) in frontSince) close(pkg, since, end)
    out.sortBy { it.end }
    return out
  }
}
