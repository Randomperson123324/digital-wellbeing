package com.aetherlink.usagestats

import android.Manifest
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private class NoUsageAccessException :
  CodedException("ERR_NO_USAGE_ACCESS", "Usage access is off for this app", null)

private class OpenSettingsException(cause: Throwable?) :
  CodedException("ERR_OPEN_SETTINGS", "Could not open the Usage access settings", cause)

/** Usage access, shared by the module and the watcher service. */
internal object UsageAccess {
  fun has(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    if (mode == AppOpsManager.MODE_DEFAULT) {
      return context.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }
}

class UsageStatsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("UsageStats")

    Function("hasAccess") { hasAccess() }

    Function("openAccessSettings") { openAccessSettings() }

    AsyncFunction("getUsage") { startMs: Double, endMs: Double ->
      getUsage(startMs.toLong(), endMs.toLong())
    }

    // The scrolling session going on right now, in the chosen feed apps.
    AsyncFunction("getCurrentSession") { packages: List<String> ->
      if (!hasAccess()) throw NoUsageAccessException()
      val session = ScrollSession.current(context, packages.toSet())
      mapOf(
        "packageName" to session.packageName,
        "label" to (session.packageName?.let { labelOf(context.packageManager, it) } ?: ""),
        "startedAt" to session.startedAt.toDouble(),
        "ms" to session.ms.toDouble()
      )
    }

    // Time in the chosen feed apps between two moments, for "time won back".
    AsyncFunction("getFeedMs") { packages: List<String>, startMs: Double, endMs: Double ->
      if (!hasAccess()) throw NoUsageAccessException()
      ScrollSession.feedMs(context, packages.toSet(), startMs.toLong(), endMs.toLong()).toDouble()
    }

    // Which of these apps are on the phone, with their names, for the settings list.
    Function("installedApps") { packages: List<String> ->
      val pm = context.packageManager
      packages.mapNotNull { pkg ->
        try {
          pm.getApplicationInfo(pkg, 0)
          mapOf("packageName" to pkg, "label" to labelOf(pm, pkg))
        } catch (e: Exception) {
          null
        }
      }
    }

    // The watcher. Settings live on the phone so the service can read them while the app is closed.
    Function("configureWatch") { thresholdMin: Int, packages: List<String>, quietStartMin: Int, quietEndMin: Int ->
      val prefs = NudgePrefs(context)
      prefs.thresholdMin = thresholdMin
      prefs.feedPackages = packages.toSet()
      prefs.quietStartMin = quietStartMin
      prefs.quietEndMin = quietEndMin
    }

    Function("startWatch") {
      if (!hasAccess()) throw NoUsageAccessException()
      NudgePrefs(context).enabled = true
      ScrollWatchService.start(context)
    }

    Function("stopWatch") {
      NudgePrefs(context).enabled = false
      ScrollWatchService.stop(context)
    }

    Function("isWatching") { NudgePrefs(context).enabled }

    // While a quest or a long break runs there are no nudges. 0 clears it.
    Function("setBusyUntil") { untilMs: Double ->
      NudgePrefs(context).busyUntil = untilMs.toLong()
    }

    Function("getNudgeCounts") {
      val prefs = NudgePrefs(context)
      mapOf("today" to prefs.nudgesToday, "total" to prefs.nudgesTotal, "lastAt" to prefs.lastNudgeAt.toDouble())
    }

    Function("notificationsEnabled") {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    // For demos (test builds only): a nudge after a few seconds, so nobody has to scroll for 20 minutes.
    // It counts like a real one, so the stop counts can be shown too.
    Function("simulateNudge") { seconds: Int ->
      val appContext = context.applicationContext
      Handler(Looper.getMainLooper()).postDelayed({
        val prefs = NudgePrefs(appContext)
        if (Nudger.nudge(appContext, prefs.thresholdMin, prefs)) prefs.countNudge(System.currentTimeMillis())
      }, seconds.coerceIn(1, 120) * 1000L)
    }

    // Battery savers on some phones stop the watcher; this opens the page to let it run.
    Function("openBatterySettings") {
      val activity = appContext.currentActivity
      val starter: Context = activity ?: context
      val intents = listOf(
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
      )
      for (intent in intents) {
        if (activity == null) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
          starter.startActivity(intent)
          return@Function true
        } catch (e: Exception) {
          // Try the next page.
        }
      }
      false
    }
  }

  private fun hasAccess(): Boolean = UsageAccess.has(context)

  // Opens this app's own Usage access page where the phone supports it, else the list of apps.
  private fun openAccessSettings() {
    val activity = appContext.currentActivity
    val starter: Context = activity ?: context
    val intents = listOf(
      Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.parse("package:${context.packageName}")),
      Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
    )
    var lastError: Throwable? = null
    for (intent in intents) {
      if (activity == null) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        starter.startActivity(intent)
        return
      } catch (e: Exception) {
        lastError = e
      }
    }
    throw OpenSettingsException(lastError)
  }

  // Time each app was in front between startMs and endMs, counted from the event list.
  // An app counts from its first activity coming to the front until its last one leaves,
  // or until the screen turns off. An app already open at startMs counts from startMs.
  private fun getUsage(startMs: Long, endMs: Long): Map<String, Any> {
    if (!hasAccess()) throw NoUsageAccessException()
    val end = minOf(endMs, System.currentTimeMillis())
    val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager

    val totals = HashMap<String, Long>()
    val openActivities = HashMap<String, MutableSet<String>>()
    val frontSince = HashMap<String, Long>()
    val seen = HashSet<String>()

    fun add(pkg: String, from: Long, to: Long) {
      if (to > from) totals[pkg] = (totals[pkg] ?: 0L) + (to - from)
    }

    fun closeAll(at: Long) {
      for ((pkg, since) in frontSince) add(pkg, since, at)
      frontSince.clear()
      openActivities.clear()
    }

    if (end > startMs) {
      val events = manager.queryEvents(startMs, end)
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
                frontSince.remove(pkg)?.let { add(pkg, it, at) }
                openActivities.remove(pkg)
              }
            } else if (seen.add(pkg)) {
              add(pkg, startMs, at)
            }
          }
        }
      }
      closeAll(end)
    }

    val pm = context.packageManager
    val homeApps = homePackages(pm)
    val apps = totals.entries
      .sortedByDescending { it.value }
      .map { (pkg, ms) ->
        mapOf(
          "packageName" to pkg,
          "label" to labelOf(pm, pkg),
          "ms" to ms.toDouble(),
          "isHome" to homeApps.contains(pkg)
        )
      }
    val totalMs = totals.filterKeys { !homeApps.contains(it) }.values.sum()

    return mapOf(
      "startMs" to startMs.toDouble(),
      "endMs" to end.toDouble(),
      "totalMs" to totalMs.toDouble(),
      "apps" to apps
    )
  }

  private fun homePackages(pm: PackageManager): Set<String> {
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    return try {
      pm.queryIntentActivities(intent, 0).mapNotNull { it.activityInfo?.packageName }.toSet()
    } catch (e: Exception) {
      emptySet()
    }
  }

  private fun labelOf(pm: PackageManager, pkg: String): String =
    try {
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
      pkg
    }
}
