package expo.modules.screentime

/**
 * Turns a time-ordered stream of "activity came to the front / left the front" events into
 * foreground milliseconds per app, counting only the part inside [windowStart, windowEnd].
 *
 * One app is in front at a time. Events may start before the window (so an app that was already open
 * at midnight is known); only the overlap with the window is counted. It has no Android classes in it
 * so the rules stay easy to read.
 */
internal class ForegroundTracker(private val windowStart: Long, private val windowEnd: Long) {
  private val totals = HashMap<String, Long>()

  private var current: String? = null
  private var currentSince = 0L
  // Activity classes of `current` that are on screen. An app switching between its own screens
  // is one session, not several.
  private val openClasses = HashSet<String>()

  fun onResumed(packageName: String, className: String, time: Long) {
    if (current != null && current != packageName) {
      // Normally the old app was paused first. If that event was lost, the new app taking over ends it.
      close(time)
    }
    if (current == null) {
      current = packageName
      currentSince = time
    }
    openClasses.add(className)
  }

  fun onLeft(packageName: String, className: String, time: Long) {
    if (current != packageName) return
    openClasses.remove(className)
    if (openClasses.isEmpty()) close(time)
  }

  /** The device shut down or restarted: nothing was on screen after this. */
  fun onStop(time: Long) {
    if (current != null) close(time)
  }

  /** Ends the stream. An app still in front counts up to `windowEnd`. */
  fun finish(): Map<String, Long> {
    if (current != null) close(windowEnd)
    return totals
  }

  private fun close(time: Long) {
    val pkg = current ?: return
    val from = maxOf(currentSince, windowStart)
    val to = minOf(time, windowEnd)
    if (to > from) totals[pkg] = (totals[pkg] ?: 0L) + (to - from)
    current = null
    openClasses.clear()
  }
}
