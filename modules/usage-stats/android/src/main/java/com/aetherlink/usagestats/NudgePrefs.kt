package com.aetherlink.usagestats

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * The scroll helper's settings and counters, kept on the phone only (SharedPreferences), so the
 * watcher service can read them while the app itself is closed. Nothing here is ever uploaded.
 */
internal class NudgePrefs(context: Context) {
  private val prefs = context.applicationContext.getSharedPreferences("aether_scroll_nudge", Context.MODE_PRIVATE)

  var enabled: Boolean
    get() = prefs.getBoolean("enabled", false)
    set(value) = prefs.edit().putBoolean("enabled", value).apply()

  var thresholdMin: Int
    get() = prefs.getInt("thresholdMin", 20)
    set(value) = prefs.edit().putInt("thresholdMin", value.coerceIn(1, 120)).apply()

  var feedPackages: Set<String>
    get() = prefs.getStringSet("feedPackages", null)?.toSet() ?: DEFAULT_FEEDS
    set(value) = prefs.edit().putStringSet("feedPackages", value).apply()

  /** Quiet hours as minutes after midnight; -1 means none. The window may cross midnight. */
  var quietStartMin: Int
    get() = prefs.getInt("quietStartMin", -1)
    set(value) = prefs.edit().putInt("quietStartMin", value).apply()

  var quietEndMin: Int
    get() = prefs.getInt("quietEndMin", -1)
    set(value) = prefs.edit().putInt("quietEndMin", value).apply()

  /** While a quest or a long break runs, the player is already off the feed: no nudges until then. */
  var busyUntil: Long
    get() = prefs.getLong("busyUntil", 0L)
    set(value) = prefs.edit().putLong("busyUntil", value).apply()

  var lastNudgeAt: Long
    get() = prefs.getLong("lastNudgeAt", 0L)
    set(value) = prefs.edit().putLong("lastNudgeAt", value).apply()

  /** Which of the nudge lines comes next, so they take turns. */
  var nextLine: Int
    get() = prefs.getInt("nextLine", 0)
    set(value) = prefs.edit().putInt("nextLine", value).apply()

  val nudgesToday: Int
    get() = if (prefs.getString("nudgeDay", "") == today()) prefs.getInt("nudgesToday", 0) else 0

  val nudgesTotal: Int
    get() = prefs.getInt("nudgesTotal", 0)

  fun countNudge(at: Long) {
    prefs.edit()
      .putString("nudgeDay", today())
      .putInt("nudgesToday", nudgesToday + 1)
      .putInt("nudgesTotal", nudgesTotal + 1)
      .putLong("lastNudgeAt", at)
      .apply()
  }

  fun isQuietNow(now: Long = System.currentTimeMillis()): Boolean {
    val start = quietStartMin
    val end = quietEndMin
    if (start < 0 || end < 0 || start == end) return false
    val cal = Calendar.getInstance().apply { timeInMillis = now }
    val minute = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    return if (start < end) minute in start until end else minute >= start || minute < end
  }

  private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  companion object {
    const val MAX_PER_DAY = 3
    const val COOLDOWN_MS = 30L * 60 * 1000

    /** TikTok (two package names), Instagram, Facebook, YouTube, X. */
    val DEFAULT_FEEDS = setOf(
      "com.zhiliaoapp.musically",
      "com.ss.android.ugc.trill",
      "com.instagram.android",
      "com.facebook.katana",
      "com.google.android.youtube",
      "com.twitter.android"
    )
  }
}
