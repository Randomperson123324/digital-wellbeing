package com.aetherlink.usagestats

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * "ช่วยฉันหยุดไถ" in Quick Settings: swipe down from any app, tap, and the 20-second pause opens.
 * Works whether or not the watcher is on. The player adds the tile themselves (pencil icon in
 * Quick Settings).
 */
class PauseTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    qsTile?.apply {
      state = Tile.STATE_INACTIVE
      label = "ช่วยฉันหยุดไถ"
      updateTile()
    }
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  override fun onClick() {
    super.onClick()
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(Nudger.pauseIntent(this, "tile", 4))
    } else {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("aetherlink://pause?from=tile"))
        .setPackage(packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
