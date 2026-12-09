package com.aetherlink.usagestats

/**
 * Turns a time-ordered stream of "activity came to the front / left the front" events into
 * foreground milliseconds per app, counting only the part inside [windowStart, windowEnd].
 *
 * Events may start before the window (the reader looks back a few hours), so an app that was
 * already open when the window began is known and counts from [windowStart]. Tracking per package
 * keeps split-screen use right, and an app switching between its own screens is one session.
 * It has no Android classes in it, so the rules stay easy to read.
 */
internal class ForegroundTracker(private val windowStart: Long, private val windowEnd: Long) {
  private val totals = HashMap<String, Long>()
  private val openActivities = HashMap<String, MutableSet<String>>()
  private val frontSince = HashMap<String, Long>()

  fun onResumed(packageName: String, className: String, at: Long) {
    val open = openActivities.getOrPut(packageName) { HashSet() }
    if (open.isEmpty()) frontSince[packageName] = at
    open.add(className)
  }

  fun onLeft(packageName: String, className: String, at: Long) {
    val open = openActivities[packageName] ?: return
    if (!open.remove(className)) return
    if (open.isEmpty()) {
      frontSince.remove(packageName)?.let { add(packageName, it, at) }
      openActivities.remove(packageName)
    }
  }

  /** The screen turned off or the device shut down: nothing stays in front after this. */
  fun onScreenOff(at: Long) {
    for ((packageName, since) in frontSince) add(packageName, since, at)
    frontSince.clear()
    openActivities.clear()
  }

  /** Ends the stream. An app still in front counts up to [windowEnd]. */
  fun finish(): Map<String, Long> {
    for ((packageName, since) in frontSince) add(packageName, since, windowEnd)
    frontSince.clear()
    openActivities.clear()
    return totals
  }

  private fun add(packageName: String, from: Long, to: Long) {
    val start = maxOf(from, windowStart)
    val end = minOf(to, windowEnd)
    if (end > start) totals[packageName] = (totals[packageName] ?: 0L) + (end - start)
  }
}
