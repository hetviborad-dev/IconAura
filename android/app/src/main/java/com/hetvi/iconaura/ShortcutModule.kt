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
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Log
import android.appwidget.AppWidgetManager
import com.hetvi.iconaura.widgets.WidgetConfig
import com.hetvi.iconaura.widgets.WidgetConfigManager
import com.hetvi.iconaura.widgets.SquareIconWidgetProvider
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.PathParser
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
    private const val SAMSUNG_LAUNCHER = "com.sec.android.app.launcher"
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
  fun usesTransparentShortcutBadge(promise: Promise) {
    promise.resolve(usesTransparentShortcutBadge(getDefaultLauncherPackage()))
  }

  private fun usesTransparentShortcutBadge(launcherPackage: String?): Boolean {
    return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && launcherPackage == SAMSUNG_LAUNCHER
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

      
      val launcherPackage = getDefaultLauncherPackage()
      val iconCompat = createIconFromBase64(iconPngBase64, label, launcherPackage)
      val shortcutInfo = ShortcutInfoCompat.Builder(context, shortcutId)
        .setShortLabel(displayLabel)
        .setLongLabel(displayLabel)
        .setIcon(iconCompat)
        .setIntent(launchIntent)
        .apply {
          if (usesTransparentShortcutBadge(launcherPackage)) {
            // Samsung uses the associated activity's icon as the badge.
            setActivity(ComponentName(context, ShortcutBadgeActivity::class.java))
          }
        }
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
      val sourceIcon = config.getString("iconPngBase64") ?: throw IllegalArgumentException("iconPngBase64 required")
      val shape = if (config.hasKey("widgetShape")) config.getString("widgetShape") else null
      val iconPngBase64 = when (shape) {
        "circle", "roundedDiamond" -> maskWidgetIcon(sourceIcon, shape)
        else -> sourceIcon
      }
      val label = config.getString("label") ?: throw IllegalArgumentException("label required")

      Log.i(TAG, "Requesting Square widget for: $appPackageName")

      val showLabel = config.getBoolean("showLabel")
      val labelColor = config.getString("labelColor") ?: "#FFFFFF"
      val isPro = config.hasKey("isPro") && config.getBoolean("isPro")

      val appWidgetManager = AppWidgetManager.getInstance(context)
      if (!appWidgetManager.isRequestPinAppWidgetSupported) {
        promise.reject("WIDGET_PIN_UNSUPPORTED", "This launcher does not support adding widgets from IconAura.")
        return
      }

      val widgetConfig = WidgetConfig(appPackageName, iconPngBase64, label, showLabel, labelColor, isPro)
      val previewLayout = if (showLabel) R.layout.square_icon_widget_with_name else R.layout.square_icon_widget_without_name
      val previewViews = android.widget.RemoteViews(context.packageName, previewLayout)
      val bytes = android.util.Base64.decode(iconPngBase64, android.util.Base64.DEFAULT)
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bitmap ->
        previewViews.setImageViewBitmap(R.id.widget_icon, Bitmap.createScaledBitmap(bitmap, 256, 256, true))
      }
      if (showLabel) {
        previewViews.setViewVisibility(R.id.widget_label, android.view.View.VISIBLE)
        previewViews.setTextViewText(R.id.widget_label, label)
        previewViews.setTextColor(R.id.widget_label, android.graphics.Color.parseColor(labelColor))
      }
      val extras = android.os.Bundle().apply {
        putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW, previewViews)
      }

      val configManager = WidgetConfigManager(context)
      val requestId = configManager.savePinRequest(widgetConfig)
      val provider = ComponentName(context, SquareIconWidgetProvider::class.java)
      val callbackIntent = Intent(SquareIconWidgetProvider.ACTION_PIN_CONFIRMED).apply {
        component = provider
        data = android.net.Uri.parse("iconaura://widget-pin/$requestId")
      }
      val successCallback = PendingIntent.getBroadcast(
        context, 0, callbackIntent, PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_MUTABLE
      )
      val pinned = try {
        appWidgetManager.requestPinAppWidget(provider, extras, successCallback)
      } catch (error: Exception) {
        configManager.discardPinRequest(requestId)
        successCallback.cancel()
        throw error
      }
      if (!pinned) {
        configManager.discardPinRequest(requestId)
        successCallback.cancel()
        promise.reject("WIDGET_PIN_ERROR", "The launcher declined the widget request.")
        return
      }

      val result = WritableNativeMap()
      result.putBoolean("success", true)
      result.putString("message", "Widget pinning requested. User confirmation required.")
      promise.resolve(result)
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

  
  private fun maskWidgetIcon(source: String, shape: String): String {
    val bytes = android.util.Base64.decode(source, android.util.Base64.DEFAULT)
    val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
      ?: throw IllegalArgumentException("Could not decode widget icon")
    val size = minOf(bitmap.width, bitmap.height)
    val output = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(output)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      shader = BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    }
    if (shape == "circle") {
      val radius = size / 2f
      canvas.drawCircle(radius, radius, radius, paint)
    } else {
      // Match the 100×100 outline in the ThemeDetail picker preview.
      val path = PathParser.createPathFromPathData(
        "M50 0 C65 0 72 9 81 19 C91 28 100 35 100 50 C100 65 91 72 81 81 C72 91 65 100 50 100 C35 100 28 91 19 81 C9 72 0 65 0 50 C0 35 9 28 19 19 C28 9 35 0 50 0 Z"
      )
      val scale = size / 100f
      path.transform(Matrix().apply { setScale(scale, scale) })
      canvas.drawPath(path, paint)
    }

    return java.io.ByteArrayOutputStream().use { stream ->
      output.compress(Bitmap.CompressFormat.PNG, 100, stream)
      android.util.Base64.encodeToString(stream.toByteArray(), android.util.Base64.NO_WRAP)
    }
  }

  private fun createIconFromBase64(
    iconPngBase64: String,
    appName: String,
    launcherPackage: String?
  ): IconCompat {
    val decodedBytes = android.util.Base64.decode(iconPngBase64, android.util.Base64.DEFAULT)
    val bitmap = android.graphics.BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)
      ?: throw IllegalStateException("Could not decode captured SVG icon for $appName")

    Log.i(TAG, "Captured SVG icon created: ${bitmap.width}x${bitmap.height}px for $appName")

    val useAdaptiveBitmap = launcherPackage in setOf(
      "com.google.android.apps.nexuslauncher",
      "com.google.android.googlequicksearchbox",
      "com.android.launcher3",
      "com.android.launcher",
    )
    return if (useAdaptiveBitmap) {
      // Add a safe-zone margin to keep the artwork close to its legacy size on Pixel Launcher.
      val adaptiveBitmap = createPaddedAdaptiveBitmap(bitmap, 0.15f)
      Log.i(TAG, "Using padded createWithAdaptiveBitmap for Google/Pixel launcher compatibility")
      IconCompat.createWithAdaptiveBitmap(adaptiveBitmap)
    } else {
      Log.i(TAG, "Using createWithBitmap legacy path (Samsung/default behavior preserved)")
      IconCompat.createWithBitmap(bitmap)
    }
  }

  private fun getDefaultLauncherPackage(): String? {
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
      launcherPackage
    } catch (e: Exception) {
      Log.w(TAG, "Could not resolve default launcher", e)
      null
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
