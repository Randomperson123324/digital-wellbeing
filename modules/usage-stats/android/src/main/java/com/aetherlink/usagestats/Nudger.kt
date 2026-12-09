package com.aetherlink.usagestats

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** The two notifications of the scroll helper: the quiet one that stays, and the nudge. */
internal object Nudger {
  const val WATCH_CHANNEL = "aether_watch"
  const val NUDGE_CHANNEL = "aether_nudge"
  const val WATCH_ID = 7301
  const val NUDGE_ID = 7302

  // Never judging: the time, then a gentle question. They take turns.
  private val LINES = listOf(
    "เผลอไถมา %d นาทีแล้ว พักสักหน่อยไหม?",
    "%d นาทีแล้วนะ ลองวางมือถือ หายใจสัก 20 วินาทีไหม?",
    "ไถมาเพลินเลย %d นาที ไปทำอะไรที่ชอบกันไหม?",
    "%d นาทีผ่านไปแล้ว ถ้าอยากหยุด กดตรงนี้ได้เลย"
  )

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.createNotificationChannel(
      NotificationChannel(WATCH_CHANNEL, "ตัวช่วยหยุดไถ (อยู่ข้าง ๆ)", NotificationManager.IMPORTANCE_MIN).apply {
        description = "แจ้งเตือนเงียบ ๆ ที่บอกว่าตัวช่วยหยุดไถเปิดอยู่ มีปุ่มช่วยฉันหยุดไถ"
        setShowBadge(false)
      }
    )
    manager.createNotificationChannel(
      NotificationChannel(NUDGE_CHANNEL, "สะกิดตอนเผลอไถ", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "สะกิดเบา ๆ เมื่อไถแอปฟีดติดกันนานเกินที่ตั้งไว้"
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 120, 80, 120)
        setShowBadge(false)
      }
    )
  }

  /** Opens the 20-second pause. `from` says which way in, for the stop counts. */
  fun pauseIntent(context: Context, from: String, requestCode: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("aetherlink://pause?from=$from"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  /** The quiet notification Android requires while the watcher runs; it doubles as the way in. */
  fun watchNotification(context: Context): Notification {
    ensureChannels(context)
    val stop = PendingIntent.getService(
      context, 2,
      Intent(context, ScrollWatchService::class.java).setAction(ScrollWatchService.ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    return NotificationCompat.Builder(context, WATCH_CHANNEL)
      .setSmallIcon(R.drawable.aether_nudge_icon)
      .setContentTitle("AETHER LINK อยู่ข้าง ๆ")
      .setContentText("เผลอไถเมื่อไหร่ กดช่วยฉันหยุดไถได้เลย")
      .setContentIntent(pauseIntent(context, "bar", 1))
      .addAction(0, "ช่วยฉันหยุดไถ", pauseIntent(context, "bar", 1))
      .addAction(0, "ปิดตัวช่วย", stop)
      .setOngoing(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .build()
  }

  /** Posts a nudge. False when notifications are off for the app. */
  fun nudge(context: Context, minutes: Int, prefs: NudgePrefs): Boolean {
    ensureChannels(context)
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return false
    val line = LINES[Math.floorMod(prefs.nextLine, LINES.size)].format(minutes)
    prefs.nextLine = prefs.nextLine + 1
    val notification = NotificationCompat.Builder(context, NUDGE_CHANNEL)
      .setSmallIcon(R.drawable.aether_nudge_icon)
      .setContentTitle("AETHER LINK")
      .setContentText(line)
      .setStyle(NotificationCompat.BigTextStyle().bigText(line))
      .setContentIntent(pauseIntent(context, "nudge", 3))
      .addAction(0, "ช่วยฉันหยุดไถ", pauseIntent(context, "nudge", 3))
      .setAutoCancel(true)
      .setVibrate(longArrayOf(0, 120, 80, 120))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .build()
    return try {
      manager.notify(NUDGE_ID, notification)
      true
    } catch (e: SecurityException) {
      false
    }
  }
}
