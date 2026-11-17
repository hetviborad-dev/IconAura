package com.hetvi.iconaura

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Log
import android.appwidget.AppWidgetManager
import com.hetvi.iconaura.widgets.WidgetConfig
import com.hetvi.iconaura.widgets.WidgetConfigManager
import com.hetvi.iconaura.widgets.SquareIconWidgetProvider
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.bridge.WritableNativeMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import org.json.JSONObject


class ShortcutModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val packageManager: PackageManager = reactContext.packageManager
  private val context: Context = reactContext

  companion object {
    private const val TAG = "IconAura.Shortcut"
    private const val ACTION_SHORTCUT_ADDED = "com.hetvi.iconaura.SHORTCUT_ADDED"
    private const val PRO_PREFS = "IconAuraProPrefs"
    private const val KEY_PENDING_SHORTCUTS = "pending_pro_shortcuts"
    private const val KEY_PRO_SHORTCUT_IDS = "pro_shortcut_ids"
    private const val KEY_PRO_SHORTCUT_LABELS = "pro_shortcut_labels"
    private const val KEY_DISABLED_PRO_SHORTCUT_IDS = "disabled_pro_shortcut_ids"
  }

  init {
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        if (intent?.action == ACTION_SHORTCUT_ADDED) {
          val shortcutId = intent.getStringExtra("shortcutId")
          Log.i(TAG, "Shortcut successfully pinned: $shortcutId")

          if (shortcutId != null) {
            val prefs = this@ShortcutModule.context.getSharedPreferences(PRO_PREFS, Context.MODE_PRIVATE)
            val pending = JSONObject(prefs.getString(KEY_PENDING_SHORTCUTS, "{}") ?: "{}")
            val metadata = pending.optJSONObject(shortcutId)
            if (metadata?.optBoolean("isPro", false) == true) {
              val ids = (prefs.getStringSet(KEY_PRO_SHORTCUT_IDS, emptySet()) ?: emptySet()).toMutableSet()
              ids.add(shortcutId)
              val labels = JSONObject(prefs.getString(KEY_PRO_SHORTCUT_LABELS, "{}") ?: "{}")
              val label = metadata.optString("label")
              labels.put(shortcutId, label.ifBlank { metadata.optString("appPackageName", "Pro shortcut") })
              prefs.edit()
                .putStringSet(KEY_PRO_SHORTCUT_IDS, ids)
                .putString(KEY_PRO_SHORTCUT_LABELS, labels.toString())
                .apply()
            }
            pending.remove(shortcutId)
            prefs.edit().putString(KEY_PENDING_SHORTCUTS, pending.toString()).apply()
          }

          if (shortcutId != null && reactContext.hasActiveCatalystInstance()) {
            val params = Arguments.createMap()
            params.putString("shortcutId", shortcutId)
            params.putString("status", "success")

            reactContext
              .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
              .emit("ShortcutPinned", params)
          }
        }
      }
    }

    
    val filter = IntentFilter(ACTION_SHORTCUT_ADDED)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      reactContext.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
    } else {
      reactContext.registerReceiver(receiver, filter)
    }
  }

  override fun getName(): String = "HomeShortcut"

  @ReactMethod
  fun setProAccess(isPremium: Boolean, promise: Promise) {
    try {
      val prefs = context.getSharedPreferences(PRO_PREFS, Context.MODE_PRIVATE)
      prefs.edit().putBoolean("pro_access_active", isPremium).apply()

      val widgetManager = AppWidgetManager.getInstance(context)
      val widgetIds = widgetManager.getAppWidgetIds(
        ComponentName(context, SquareIconWidgetProvider::class.java)
      )
      val widgetConfigManager = WidgetConfigManager(context)
      val proWidgetLabels = mutableListOf<String>()
      for (widgetId in widgetIds) {
        val widgetConfig = widgetConfigManager.getConfig(widgetId)
        if (widgetConfig?.isPro == true) {
          proWidgetLabels.add(widgetConfig.label.ifBlank { widgetConfig.packageName })
        }
      }

      SquareIconWidgetProvider.refreshAll(context)

      val proIds = prefs.getStringSet(KEY_PRO_SHORTCUT_IDS, emptySet()) ?: emptySet()
      val labelMap = JSONObject(prefs.getString(KEY_PRO_SHORTCUT_LABELS, "{}") ?: "{}")
      val shortcutManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
        context.getSystemService(ShortcutManager::class.java)
      } else {
        null
      }
      val pinnedIds = shortcutManager?.pinnedShortcuts?.map { it.id }?.toSet() ?: emptySet()
      val disabledIds = (prefs.getStringSet(KEY_DISABLED_PRO_SHORTCUT_IDS, emptySet()) ?: emptySet())
        .toMutableSet()
      val manualLabels = mutableListOf<String>()

      if (isPremium) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
          val idsToEnable = disabledIds.filter { it in pinnedIds }
          if (idsToEnable.isNotEmpty()) {
            shortcutManager?.enableShortcuts(idsToEnable)
          }
        }
        prefs.edit().remove(KEY_DISABLED_PRO_SHORTCUT_IDS).apply()
      } else {
        val pinnedProIds = proIds.filter { it in pinnedIds }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1) {
          if (pinnedProIds.isNotEmpty()) {
            shortcutManager?.disableShortcuts(
              pinnedProIds,
              "IconAura Pro is inactive. Renew Pro to re-enable this shortcut."
            )
            disabledIds.addAll(pinnedProIds)
            prefs.edit().putStringSet(KEY_DISABLED_PRO_SHORTCUT_IDS, disabledIds).apply()
          }
        }
        pinnedProIds.forEach { id ->
          manualLabels.add(labelMap.optString(id).ifBlank { "Pro shortcut" })
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) {
          proIds.forEach { id ->
            manualLabels.add(labelMap.optString(id).ifBlank { "Pro shortcut" })
          }
        }
        manualLabels.addAll(proWidgetLabels)
      }

      val result = Arguments.createMap()
      val labels = Arguments.createArray()
      manualLabels.distinct().forEach { labels.pushString(it) }
      result.putArray("manualRemovalLabels", labels)
      result.putBoolean(
        "shortcutsDisabled",
        isPremium || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1 && shortcutManager != null)
      )
      promise.resolve(result)
    } catch (e: Exception) {
      Log.e(TAG, "Failed to update Pro asset access", e)
      promise.reject("PRO_ASSET_SYNC_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun renderIconToPng(config: ReadableMap, promise: Promise) {
    try {
      val appId = config.getString("appId") ?: throw IllegalArgumentException("appId required")
      val iconColor = config.getString("iconColor") ?: throw IllegalArgumentException("iconColor required")
      val backgroundColor = config.getString("backgroundColor") ?: throw IllegalArgumentException("backgroundColor required")
      val patternType = config.getString("pattern") 

      Log.i(TAG, "Rendering icon: appId=$appId, colors=($iconColor, $backgroundColor), pattern=$patternType")

      
      val bitmap = android.graphics.Bitmap.createBitmap(1024, 1024, android.graphics.Bitmap.Config.ARGB_8888)
      val canvas = android.graphics.Canvas(bitmap)

      
      when (patternType) {
        "leopard" -> renderLeopardIcon(canvas, appId, iconColor, backgroundColor)
        "crimson-bloom" -> renderCrimsonBloomIcon(canvas, appId, iconColor)
        else -> renderSimpleIcon(canvas, appId, iconColor, backgroundColor)
      }

      
      val baos = java.io.ByteArrayOutputStream()
      bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, baos)
      val base64 = android.util.Base64.encodeToString(baos.toByteArray(), android.util.Base64.NO_WRAP)

      val result = WritableNativeMap()
      result.putString("base64", base64)
      promise.resolve(result)
    } catch (e: Exception) {
      Log.e(TAG, "Icon rendering failed", e)
      promise.reject("RENDER_ERROR", e.message, e)
    }
  }

  private fun renderSimpleIcon(canvas: android.graphics.Canvas, appId: String, iconColor: String, backgroundColor: String) {
    
    canvas.drawColor(android.graphics.Color.parseColor(backgroundColor))

    
    val paint = android.graphics.Paint().apply {
      color = android.graphics.Color.parseColor(iconColor)
      isAntiAlias = true
    }

    
    canvas.drawCircle(512f, 512f, 400f, paint)
  }

  private fun renderLeopardIcon(canvas: android.graphics.Canvas, appId: String, iconColor: String, backgroundColor: String) {
    
    canvas.drawColor(android.graphics.Color.parseColor(backgroundColor))

    
    
    renderSimpleIcon(canvas, appId, iconColor, backgroundColor)
  }

  private fun renderCrimsonBloomIcon(canvas: android.graphics.Canvas, appId: String, iconColor: String) {
    
    canvas.drawColor(android.graphics.Color.TRANSPARENT, android.graphics.PorterDuff.Mode.CLEAR)

    
    val paint = android.graphics.Paint().apply {
      color = android.graphics.Color.parseColor(iconColor)
      isAntiAlias = true
    }
    canvas.drawCircle(512f, 512f, 360f, paint)
  }

  
  @ReactMethod
  fun getCurrentAppIcon(config: ReadableMap, promise: Promise) {
    try {
      val packageName = config.getString("packageName") ?: throw IllegalArgumentException("packageName required")
      Log.i(TAG, "Fetching current icon for: $packageName")

      val appInfo = packageManager.getApplicationInfo(packageName, 0)
      val icon = packageManager.getApplicationIcon(appInfo)

      val bitmap = if (icon is android.graphics.drawable.BitmapDrawable) {
        icon.bitmap
      } else {
        val b = android.graphics.Bitmap.createBitmap(
          icon.intrinsicWidth.coerceAtLeast(1),
          icon.intrinsicHeight.coerceAtLeast(1),
          android.graphics.Bitmap.Config.ARGB_8888
        )
        val canvas = android.graphics.Canvas(b)
        icon.setBounds(0, 0, b.width, b.height)
        icon.draw(canvas)
        b
      }

      val baos = java.io.ByteArrayOutputStream()
      bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, baos)
      val base64 = android.util.Base64.encodeToString(baos.toByteArray(), android.util.Base64.NO_WRAP)

      val result = WritableNativeMap()
      result.putString("base64", base64)
      promise.resolve(result)
    } catch (e: Exception) {
      Log.e(TAG, "Failed to get current app icon", e)
      promise.reject("ICON_FETCH_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun createShortcut(config: ReadableMap, promise: Promise) {
    try {
      
      val appPackageName = config.getString("appPackageName")
        ?: throw IllegalArgumentException("appPackageName is required")
      val shortcutId = config.getString("shortcutId")
        ?: throw IllegalArgumentException("shortcutId is required")
      val rawLabel = config.getString("label")
        ?: throw IllegalArgumentException("label is required")

      // A completely empty label causes many launchers to fall back to the app name,
      // so use a blank (invisible) character for "no name" shortcuts.
      val label = if (rawLabel.isBlank()) "⠀" else rawLabel

      val labelColor = config.getString("labelColor")
      val displayLabel: CharSequence = if (!labelColor.isNullOrEmpty() && label.trim().isNotEmpty()) {
        val spannable = android.text.SpannableString(label)
        val colorValue = when (labelColor.lowercase()) {
          "white" -> android.graphics.Color.WHITE
          "black" -> android.graphics.Color.BLACK
          else -> try { android.graphics.Color.parseColor(labelColor) } catch (_: Exception) { android.graphics.Color.WHITE }
        }
        spannable.setSpan(
          android.text.style.ForegroundColorSpan(colorValue),
          0,
          spannable.length,
          android.text.Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
        )
        spannable
      } else {
        label
      }
      val iconColor = config.getString("iconColor")
        ?: throw IllegalArgumentException("iconColor is required")
      val backgroundColor = config.getString("backgroundColor")
        ?: throw IllegalArgumentException("backgroundColor is required")
      val iconPngBase64 = config.getString("iconPngBase64")
        ?: throw IllegalArgumentException("Rendered icon image is required")
      val themeId = config.getString("themeId") ?: "unknown"
      val isPro = config.hasKey("isPro") && config.getBoolean("isPro")

      Log.i(TAG, "Creating shortcut: id=$shortcutId, app=$appPackageName, label=$label, theme=$themeId, colors=($iconColor, $backgroundColor)")

      
      val launchIntent = getLaunchIntentForApp(appPackageName)
        ?: throw IllegalStateException("Target app ($appPackageName) is not installed or does not have a launch activity")

      
      val iconCompat = createIconFromBase64(iconPngBase64, label)

      
      val shortcutInfo = ShortcutInfoCompat.Builder(context, shortcutId)
        .setShortLabel(displayLabel)
        .setLongLabel(displayLabel)
        .setIcon(iconCompat)
        .setIntent(launchIntent)
        .build()

      
      val callbackIntent = Intent(ACTION_SHORTCUT_ADDED).apply {
  setPackage(context.packageName)
  putExtra("shortcutId", shortcutId)
}

val successCallback = PendingIntent.getBroadcast(
  context,
  shortcutId.hashCode(),
  callbackIntent,
  PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
)

      val prefs = context.getSharedPreferences(PRO_PREFS, Context.MODE_PRIVATE)
      val pending = JSONObject(prefs.getString(KEY_PENDING_SHORTCUTS, "{}") ?: "{}")
      pending.put(
        shortcutId,
        JSONObject()
          .put("isPro", isPro)
          .put("label", rawLabel)
          .put("appPackageName", appPackageName)
      )
      prefs.edit().putString(KEY_PENDING_SHORTCUTS, pending.toString()).apply()

      val success = ShortcutManagerCompat.requestPinShortcut(context, shortcutInfo, successCallback.intentSender)

      if (success) {
        Log.i(TAG, "Shortcut creation initiated successfully: $shortcutId")
        val result = WritableNativeMap()
        result.putString("shortcutId", shortcutId)
        result.putString("appPackageName", appPackageName)
        result.putString("label", label)
        result.putBoolean("success", true)
        result.putString("message", "Shortcut creation initiated. User confirmation required.")
        promise.resolve(result)
      } else {
        pending.remove(shortcutId)
        prefs.edit().putString(KEY_PENDING_SHORTCUTS, pending.toString()).apply()
        Log.w(TAG, "Launcher does not support pinning: $shortcutId")
        val result = WritableNativeMap()
        result.putString("shortcutId", shortcutId)
        result.putString("appPackageName", appPackageName)
        result.putBoolean("success", false)
        result.putString("error", "LAUNCHER_NO_SUPPORT")
        result.putString("message", "Launcher does not support pinning shortcuts")
        promise.resolve(result)
      }
    } catch (e: Exception) {
      Log.e(TAG, "Shortcut creation failed", e)
      promise.reject("SHORTCUT_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun createSquareWidget(config: ReadableMap, promise: Promise) {
    try {
      val appPackageName = config.getString("appPackageName") ?: throw IllegalArgumentException("appPackageName required")
      val iconPngBase64 = config.getString("iconPngBase64") ?: throw IllegalArgumentException("iconPngBase64 required")
      val label = config.getString("label") ?: throw IllegalArgumentException("label required")

      Log.i(TAG, "Requesting Square widget for: $appPackageName")

      val showLabel = config.getBoolean("showLabel")
      val labelColor = config.getString("labelColor") ?: "#FFFFFF"
      val isPro = config.hasKey("isPro") && config.getBoolean("isPro")

      val widgetConfig = WidgetConfig(appPackageName, iconPngBase64, label, showLabel, labelColor, isPro)
      val configManager = WidgetConfigManager(context)
      configManager.savePendingConfig(widgetConfig)

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val appWidgetManager = AppWidgetManager.getInstance(context)
        val provider = ComponentName(context, SquareIconWidgetProvider::class.java)

        val callbackIntent = Intent("com.hetvi.iconaura.WIDGET_ADDED").apply {
          setPackage(context.packageName)
          putExtra("widgetCreated", true)
        }
        val successCallback = PendingIntent.getBroadcast(
          context,
          0,
          callbackIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        
        
        
        
        val layoutId = if (showLabel) R.layout.square_icon_widget_with_name else R.layout.square_icon_widget_without_name
        val previewViews = android.widget.RemoteViews(context.packageName, layoutId)
        try {
          val decodedBytes = android.util.Base64.decode(iconPngBase64, android.util.Base64.DEFAULT)
          val bitmap = android.graphics.BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
          if (bitmap != null) {
            previewViews.setImageViewBitmap(R.id.widget_icon, bitmap)
          }
        } catch (e: Exception) {
          Log.e(TAG, "Failed to set preview bitmap", e)
        }

        val extras = android.os.Bundle().apply {
          putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, previewViews)
        }
        var pinned = false

        
        try {
          val m1 = appWidgetManager.javaClass.getMethod("requestPinAppWidget", ComponentName::class.java, PendingIntent::class.java)
          m1.invoke(appWidgetManager, provider, successCallback)
          pinned = true
        } catch (e1: Exception) {
          Log.d(TAG, "Reflection Sig 1 failed: ${e1.message}")
        }

        if (!pinned) {
          
          try {
            val m2 = appWidgetManager.javaClass.getMethod("requestPinAppWidget", ComponentName::class.java, PendingIntent::class.java, android.os.Bundle::class.java)
            m2.invoke(appWidgetManager, provider, successCallback, extras)
            pinned = true
          } catch (e2: Exception) {
            Log.d(TAG, "Reflection Sig 2 failed: ${e2.message}")
          }
        }

        if (!pinned) {
          
          try {
            val m3 = appWidgetManager.javaClass.getMethod("requestPinAppWidget", ComponentName::class.java, android.os.Bundle::class.java, PendingIntent::class.java)
            m3.invoke(appWidgetManager, provider, extras, successCallback)
            pinned = true
          } catch (e3: Exception) {
            Log.d(TAG, "Reflection Sig 3 failed: ${e3.message}")
          }
        }

        if (!pinned) {
          Log.e(TAG, "All widget pinning attempts failed.")
          promise.reject("WIDGET_PIN_ERROR", "Could not find a valid requestPinAppWidget method on this device.")
          return
        }

        val result = WritableNativeMap()
        result.putBoolean("success", true)
        result.putString("message", "Widget pinning requested. User confirmation required.")
        promise.resolve(result)
      } else {
        promise.reject("SDK_TOO_LOW", "App widgets pinning requires Android 8.0+")
      }
    } catch (e: Exception) {
      Log.e(TAG, "Square widget creation failed", e)
      promise.reject("WIDGET_ERROR", e.message, e)
    }
  }

  
  private fun getLaunchIntentForApp(packageName: String): Intent? {
    return try {
      
      packageManager.getPackageInfo(packageName, 0)

      
      val intent = packageManager.getLaunchIntentForPackage(packageName)
      if (intent != null) {
        
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
        Log.i(TAG, "Launch intent resolved for $packageName")
        intent
      } else {
        Log.w(TAG, "No launch intent found for $packageName")
        null
      }
    } catch (e: PackageManager.NameNotFoundException) {
      Log.w(TAG, "Package not found: $packageName")
      null
    } catch (e: Exception) {
      Log.e(TAG, "Error getting launch intent for $packageName", e)
      null
    }
  }

  
  private fun createIconFromBase64(iconPngBase64: String, appName: String): IconCompat {
    val decodedBytes = android.util.Base64.decode(iconPngBase64, android.util.Base64.DEFAULT)
    val bitmap = android.graphics.BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
      ?: throw IllegalStateException("Could not decode captured SVG icon for $appName")

    Log.i(TAG, "Captured SVG icon created: ${bitmap.width}x${bitmap.height}px for $appName")

    // Baseline behavior (preserved for Samsung and any non-Google launcher): create a
    // legacy bitmap icon so the launcher displays the captured PNG exactly as before.
    // Samsung's launcher path is intentionally untouched to avoid regressions.
    //
    // Google Pixel Launcher applies an adaptive-icon safe-zone scale to legacy bitmap
    // icons, which shrinks the artwork and adds visible padding. For the Google
    // launcher we publish the bitmap as an adaptive bitmap instead, so it is treated
    // as a full 108dp adaptive icon and masked/clipped without the extra safe-zone
    // downscale.
    return if (shouldUseAdaptiveBitmapIcon()) {
      // Pixel treats a whole 100% edge-to-edge adaptive bitmap as too tight.
      // Add a modest adaptive safe-zone margin around the *same* captured artwork
      // before publishing it as an adaptive bitmap. This keeps the visual size
      // between the original Samsung legacy rendering and an edge-to-edge crop.
      val adaptiveBitmap = createPaddedAdaptiveBitmap(bitmap, 0.15f)
      Log.i(TAG, "Using padded createWithAdaptiveBitmap for Google/Pixel launcher compatibility")
      IconCompat.createWithAdaptiveBitmap(adaptiveBitmap)
    } else {
      Log.i(TAG, "Using createWithBitmap legacy path (Samsung/default behavior preserved)")
      IconCompat.createWithBitmap(bitmap)
    }
  }

  /**
   * Best-effort detection of the user's default home/launcher application.
   *
   * We key off the launcher package name rather than the device manufacturer, but
   * we only switch behavior for launchers known to apply adaptive-icon safe-zone
   * scaling to legacy shortcut bitmaps (Google Pixel Launcher / AOSP launcher3).
   * Every other launcher keeps the original legacy bitmap path.
   */
  private fun shouldUseAdaptiveBitmapIcon(): Boolean {
    return try {
      val homeIntent = Intent(Intent.ACTION_MAIN).apply {
        addCategory(Intent.CATEGORY_HOME)
      }
      val resolveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY or PackageManager.MATCH_ALL)
      } else {
        @Suppress("DEPRECATION")
        packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
      }
      val launcherPackage = resolveInfo?.activityInfo?.packageName
      Log.i(TAG, "Default launcher package: $launcherPackage")

      launcherPackage in setOf(
        "com.google.android.apps.nexuslauncher",       // Pixel Launcher
        "com.google.android.googlequicksearchbox",     // Google app launcher surface
        "com.android.launcher3",                      // AOSP Launcher3 (Pixel emulators/other Google builds)
        "com.android.launcher",                        // Legacy AOSP launcher
      )
    } catch (e: Exception) {
      Log.w(TAG, "Could not resolve default launcher, falling back to legacy bitmap icon", e)
      false
    }
  }

  private fun createPaddedAdaptiveBitmap(original: android.graphics.Bitmap, paddingFraction: Float): android.graphics.Bitmap {
    val size = maxOf(original.width, original.height)
    val out = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
    val canvas = android.graphics.Canvas(out)
    val contentSize = (size * (1f - (2f * paddingFraction))).toInt().coerceAtLeast(1)
    val scaled = if (original.width == contentSize && original.height == contentSize) {
      original
    } else {
      android.graphics.Bitmap.createScaledBitmap(original, contentSize, contentSize, true)
    }
    val offset = (size - contentSize) / 2f
    canvas.drawBitmap(scaled, offset, offset, android.graphics.Paint().apply { isAntiAlias = true })
    if (scaled !== original) scaled.recycle()
    return out
  }

  
  private fun getAppNameFromPackage(packageName: String): String {
    return try {
      val appInfo = packageManager.getApplicationInfo(packageName, 0)
      val label = packageManager.getApplicationLabel(appInfo)
      label.toString()
    } catch (e: Exception) {
      Log.w(TAG, "Could not get app name for $packageName, using package name")
      packageName
    }
  }
}
