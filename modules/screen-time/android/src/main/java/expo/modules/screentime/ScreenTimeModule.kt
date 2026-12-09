package expo.modules.screentime

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar

class ScreenTimeModule : Module() {
  private val context: Context
    get() = appContext.reactContext
      ?: throw CodedException("ERR_NO_CONTEXT", "React context is not available", null)

  override fun definition() = ModuleDefinition {
    Name("ScreenTime")

    Function("hasPermission") {
      hasUsagePermission()
    }

    Function("openSettings") {
      openUsageAccessSettings()
    }

    AsyncFunction("getTodayUsage") {
      readTodayUsage()
    }
  }

  private fun hasUsagePermission(): Boolean {
    return try {
      val ctx = context
      val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      @Suppress("DEPRECATION")
      val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      } else {
        appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
      }
      if (mode == AppOpsManager.MODE_DEFAULT) {
        // Some phones answer "default" even when the switch is on: fall back to the permission itself.
        ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) ==
          PackageManager.PERMISSION_GRANTED
      } else {
        mode == AppOpsManager.MODE_ALLOWED
      }
    } catch (e: Exception) {
      false
    }
  }

  /** Opens the usage access page. Returns false when no settings page could be opened. */
  private fun openUsageAccessSettings(): Boolean {
    val ctx = context
    val packageUri = Uri.parse("package:${ctx.packageName}")
    // The page for this app first, then the plain list (some Xiaomi/OPPO/Vivo ROMs reject the
    // package form), then this app's own details page.
    val attempts = listOf(
      Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, packageUri),
      Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS),
      Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri)
    )
    for (intent in attempts) {
      try {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
        return true
      } catch (e: Exception) {
        // Try the next one.
      }
    }
    return false
  }

  private fun readTodayUsage(): Map<String, Any> {
    if (!hasUsagePermission()) {
      throw CodedException("ERR_NO_PERMISSION", "Usage access is not allowed", null)
    }
    val ctx = context
    val manager = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    val now = System.currentTimeMillis()
    val midnight = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    // Start a little before midnight so an app that was already open at midnight is seen. Only the
    // time inside today is counted.
    val tracker = ForegroundTracker(midnight, now)
    val events = manager.queryEvents(midnight - LOOKBACK_MS, now)
    val event = UsageEvents.Event()
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val pkg = event.packageName ?: continue
      val cls = event.className ?: ""
      when (event.eventType) {
        // ACTIVITY_RESUMED / ACTIVITY_PAUSED (Android 10+) have the same numbers as
        // MOVE_TO_FOREGROUND / MOVE_TO_BACKGROUND (Android 7-9), so one reader covers both.
        EVENT_RESUMED -> tracker.onResumed(pkg, cls, event.timeStamp)
        EVENT_PAUSED -> tracker.onLeft(pkg, cls, event.timeStamp)
        EVENT_STOPPED -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tracker.onLeft(pkg, cls, event.timeStamp)
        EVENT_DEVICE_SHUTDOWN -> tracker.onStop(event.timeStamp)
      }
    }
    val millisByApp = tracker.finish()

    // This app, the home screen and the system bar are not "using the phone".
    val skip = HashSet<String>().apply {
      add(ctx.packageName)
      add("com.android.systemui")
      addAll(launcherPackages(ctx))
    }

    var totalMillis = 0L
    val rows = ArrayList<Pair<String, Long>>()
    for ((pkg, millis) in millisByApp) {
      if (pkg in skip) continue
      totalMillis += millis
      rows.add(pkg to millis)
    }
    rows.sortByDescending { it.second }

    val apps = rows
      .map { it.first to Math.round(it.second / 60000.0) }
      .filter { it.second > 0 }
      .take(5)
      .map { (pkg, minutes) ->
        mapOf<String, Any>(
          "packageName" to pkg,
          "label" to labelFor(ctx, pkg),
          "minutes" to minutes.toInt()
        )
      }

    return mapOf(
      "totalMinutes" to Math.round(totalMillis / 60000.0).toInt(),
      "apps" to apps
    )
  }

  private fun launcherPackages(ctx: Context): Set<String> {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val found = HashSet<String>()
    try {
      val pm = ctx.packageManager
      pm.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName?.let { found.add(it) }
      @Suppress("DEPRECATION")
      for (info in pm.queryIntentActivities(home, 0)) {
        info.activityInfo?.packageName?.let { found.add(it) }
      }
    } catch (e: Exception) {
      // Keep whatever was found.
    }
    // "android" is the chooser that stands in for "no default home app".
    found.remove("android")
    return found
  }

  private fun labelFor(ctx: Context, packageName: String): String {
    return try {
      val pm = ctx.packageManager
      val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getApplicationInfo(packageName, PackageManager.ApplicationInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getApplicationInfo(packageName, 0)
      }
      pm.getApplicationLabel(info).toString().ifBlank { packageName }
    } catch (e: Exception) {
      packageName
    }
  }

  private companion object {
    // How far before midnight to read events.
    const val LOOKBACK_MS = 12L * 60 * 60 * 1000

    const val EVENT_RESUMED = 1
    const val EVENT_PAUSED = 2
    const val EVENT_STOPPED = 23
    const val EVENT_DEVICE_SHUTDOWN = 26
  }
}
