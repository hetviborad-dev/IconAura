package com.hetvi.iconaura.widgets

import android.content.Context
import android.content.SharedPreferences
import com.google.gson.Gson
import java.util.UUID

data class WidgetConfig(
    val packageName: String,
    val iconBase64: String,
    val label: String,
    val showLabel: Boolean,
    val labelColor: String,
    val isPro: Boolean = false
)

class WidgetConfigManager(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("IconAuraWidgetPrefs", Context.MODE_PRIVATE)
    private val gson = Gson()

    companion object {
        private const val KEY_CONFIG_PREFIX = "widget_config_"
        private const val KEY_REQUEST_PREFIX = "widget_request_"
        private const val REQUEST_TTL_MS = 24 * 60 * 60 * 1000L
    }

    fun saveConfig(widgetId: Int, config: WidgetConfig) {
        val json = gson.toJson(config)
        prefs.edit().putString("${KEY_CONFIG_PREFIX}$widgetId", json).apply()
    }

    fun getConfig(widgetId: Int): WidgetConfig? {
        val json = prefs.getString("${KEY_CONFIG_PREFIX}$widgetId", null) ?: return null
        return gson.fromJson(json, WidgetConfig::class.java)
    }

    fun savePinRequest(config: WidgetConfig): String {
        val now = System.currentTimeMillis()
        val requestId = "${now}_${UUID.randomUUID()}"
        val editor = prefs.edit().remove("pending_widget_queue")
        for (key in prefs.all.keys) {
            if (!key.startsWith(KEY_REQUEST_PREFIX)) continue
            val createdAt = key.removePrefix(KEY_REQUEST_PREFIX).substringBefore('_').toLongOrNull()
            if (createdAt == null || now - createdAt > REQUEST_TTL_MS) editor.remove(key)
        }
        editor.putString("$KEY_REQUEST_PREFIX$requestId", gson.toJson(config)).apply()
        return requestId
    }

    fun confirmPinRequest(requestId: String, widgetId: Int): Boolean {
        val requestKey = "$KEY_REQUEST_PREFIX$requestId"
        val json = prefs.getString(requestKey, null) ?: return false
        prefs.edit().remove(requestKey).putString("$KEY_CONFIG_PREFIX$widgetId", json).apply()
        return true
    }

    fun discardPinRequest(requestId: String) {
        prefs.edit().remove("$KEY_REQUEST_PREFIX$requestId").apply()
    }

    fun removeConfig(widgetId: Int) {
        prefs.edit().remove("${KEY_CONFIG_PREFIX}$widgetId").apply()
    }
}
