package com.hetvi.iconaura

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

class ShortcutPinnedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val shortcutId = intent.getStringExtra("shortcutId") ?: return
    val prefs = context.getSharedPreferences("IconAuraProPrefs", Context.MODE_PRIVATE)
    val pending = JSONObject(prefs.getString("pending_pro_shortcuts", "{}") ?: "{}")
    val metadata = pending.optJSONObject(shortcutId)

    if (metadata?.optBoolean("isPro", false) == true) {
      val ids = (prefs.getStringSet("pro_shortcut_ids", emptySet()) ?: emptySet()).toMutableSet()
      ids.add(shortcutId)
      val labels = JSONObject(prefs.getString("pro_shortcut_labels", "{}") ?: "{}")
      val label = metadata.optString("label")
      labels.put(
        shortcutId,
        label.ifBlank { metadata.optString("appPackageName", "Pro shortcut") }
      )
      prefs.edit()
        .putStringSet("pro_shortcut_ids", ids)
        .putString("pro_shortcut_labels", labels.toString())
        .apply()
    }

    pending.remove(shortcutId)
    prefs.edit().putString("pending_pro_shortcuts", pending.toString()).apply()
  }
}
