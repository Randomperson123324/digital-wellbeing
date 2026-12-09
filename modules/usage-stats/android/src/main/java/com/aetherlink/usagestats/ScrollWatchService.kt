package com.aetherlink.usagestats

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Looks once a minute at how long the player has been in feed apps, and nudges when a session
 * reaches the time they chose. It reads only which app is in front and for how long (Usage access);
 * never what is on screen. It never blocks or closes anything. Android requires it to show a
 * notification while it runs; that notification carries the "ช่วยฉันหยุดไถ" button.
 */
class ScrollWatchService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val tick = object : Runnable {
    override fun run() {
      check()
      handler.postDelayed(this, CHECK_EVERY_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val prefs = NudgePrefs(this)
    if (intent?.action == ACTION_STOP || !prefs.enabled) {
      prefs.enabled = false
      stopForegroundCompat()
      stopSelf()
      return START_NOT_STICKY
    }
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    try {
      ServiceCompat.startForeground(this, Nudger.WATCH_ID, Nudger.watchNotification(this), type)
    } catch (e: Exception) {
      // Android refused (for example, started from the background): stay off rather than crash.
      stopSelf()
      return START_NOT_STICKY
    }
    handler.removeCallbacks(tick)
    handler.post(tick)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    super.onDestroy()
  }

  private fun check() {
    val prefs = NudgePrefs(this)
    val now = System.currentTimeMillis()
    if (!prefs.enabled || !UsageAccess.has(this)) return
    if (prefs.isQuietNow(now) || now < prefs.busyUntil) return
    if (prefs.nudgesToday >= NudgePrefs.MAX_PER_DAY) return
    if (now - prefs.lastNudgeAt < NudgePrefs.COOLDOWN_MS) return
    val session = try {
      ScrollSession.current(this, prefs.feedPackages, now)
    } catch (e: Exception) {
      return
    }
    val minutes = (session.ms / 60000L).toInt()
    if (session.packageName != null && minutes >= prefs.thresholdMin) {
      if (Nudger.nudge(this, minutes, prefs)) prefs.countNudge(now)
    }
  }

  private fun stopForegroundCompat() {
    try {
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    } catch (e: Exception) {
      // Not in the foreground: nothing to remove.
    }
  }

  companion object {
    const val ACTION_STOP = "com.aetherlink.usagestats.STOP_WATCH"
    private const val CHECK_EVERY_MS = 60_000L

    fun start(context: Context) {
      ContextCompat.startForegroundService(context, Intent(context, ScrollWatchService::class.java))
    }

    fun stop(context: Context) {
      context.startService(Intent(context, ScrollWatchService::class.java).setAction(ACTION_STOP))
    }
  }
}
