package app

import android.app.ActivityManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android screen pinning for the screen break. The file name must match the class name.
// getState: "none", "pinned" (the player can leave with Back + Recents) or "locked" (set by a device-management app).
class ScreenLock : Module() {
  override fun definition() = ModuleDefinition {
    Function("getState") { ->
      val manager = appContext.reactContext?.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      when (manager?.lockTaskModeState) {
        ActivityManager.LOCK_TASK_MODE_PINNED -> "pinned"
        ActivityManager.LOCK_TASK_MODE_LOCKED -> "locked"
        else -> "none"
      }
    }

    // Asks Android to pin the app. The phone may show its own confirmation, so check getState afterwards.
    Function("start") { ->
      val activity = appContext.currentActivity
      if (activity == null) {
        false
      } else {
        activity.runOnUiThread {
          try {
            activity.startLockTask()
          } catch (e: Exception) {
            // The phone refused; getState stays "none".
          }
        }
        true
      }
    }

    Function("stop") { ->
      val activity = appContext.currentActivity
      if (activity == null) {
        false
      } else {
        activity.runOnUiThread {
          try {
            activity.stopLockTask()
          } catch (e: Exception) {
            // Not pinned: nothing to stop.
          }
        }
        true
      }
    }
  }
}
