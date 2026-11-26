package com.hetvi.iconaura

import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import android.util.LruCache
import java.io.ByteArrayOutputStream
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.bridge.WritableNativeArray
import com.facebook.react.bridge.WritableNativeMap


class InstalledAppsModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val packageManager: PackageManager = reactContext.packageManager

  private val iconCache = LruCache<String, String>(96)

  override fun getName(): String = "InstalledApps"

  override fun getConstants(): Map<String, Any> = mapOf("appVersion" to BuildConfig.VERSION_NAME)

  
  @ReactMethod
  fun getInstalledApps(appPackageNames: com.facebook.react.bridge.ReadableArray, promise: Promise) {
    try {
      val result: WritableArray = WritableNativeArray()

      for (i in 0 until appPackageNames.size()) {
        val packageData = appPackageNames.getMap(i)
        val id = packageData?.getString("id") ?: continue
        val packageName = packageData.getString("packageName") ?: continue
        val appName = packageData.getString("appName") ?: ""

        val launchIntent = getLaunchIntentForApp(packageName)

        val appInfo: WritableMap = WritableNativeMap()
        appInfo.putString("id", id)
        appInfo.putString("packageName", packageName)
        appInfo.putString("appName", appName)
        appInfo.putBoolean("installed", launchIntent != null)
        appInfo.putBoolean("launchable", launchIntent != null)

        result.pushMap(appInfo)
      }

      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("ERROR", "Failed to get installed apps: ${e.message}")
    }
  }

  @ReactMethod
  fun getAllInstalledApps(promise: Promise) {
    try {
      val result: WritableArray = WritableNativeArray()
      val apps = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
      } else {
        @Suppress("DEPRECATION")
        packageManager.getInstalledApplications(PackageManager.GET_META_DATA)
      }

      for (appInfo in apps) {
        val packageName = appInfo.packageName
        val launchIntent = getLaunchIntentForApp(packageName)

        if (launchIntent != null) {
          val appMap: WritableMap = WritableNativeMap()
          appMap.putString("id", packageName) 
          appMap.putString("packageName", packageName)
          appMap.putString("appName", appInfo.loadLabel(packageManager).toString())
          appMap.putBoolean("installed", true)
          appMap.putBoolean("launchable", true)
          result.pushMap(appMap)
        }
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("ERROR", "Failed to get all installed apps: ${e.message}")
    }
  }

  @ReactMethod
  fun getInstalledAppIcon(packageName: String, promise: Promise) {
    try {
      val launchIntent = getLaunchIntentForApp(packageName)
      if (launchIntent == null) {
        promise.resolve(null)
        return
      }
      val updatedAt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0)).lastUpdateTime
      } else {
        @Suppress("DEPRECATION")
        packageManager.getPackageInfo(packageName, 0).lastUpdateTime
      }
      val key = "$packageName:$updatedAt"
      val cached = iconCache.get(key)
      if (cached != null) {
        promise.resolve(cached)
        return
      }

      val icon = packageManager.resolveActivity(launchIntent, 0)?.loadIcon(packageManager)
        ?: packageManager.getApplicationIcon(packageName)
      val size = 96
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      try {
        val width = icon.intrinsicWidth.takeIf { it > 0 } ?: size
        val height = icon.intrinsicHeight.takeIf { it > 0 } ?: size
        val scale = size.toFloat() / maxOf(width, height)
        val w = (width * scale).toInt().coerceAtLeast(1)
        val h = (height * scale).toInt().coerceAtLeast(1)
        val left = (size - w) / 2
        val top = (size - h) / 2
        icon.setBounds(left, top, left + w, top + h)
        icon.draw(Canvas(bitmap))
        val output = ByteArrayOutputStream()
        if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)) {
          promise.resolve(null)
          return
        }
        val uri = "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
        iconCache.put(key, uri)
        promise.resolve(uri)
      } finally {
        bitmap.recycle()
      }
    } catch (_: Exception) {
      promise.resolve(null)
    }
  }

  private fun getLaunchIntentForApp(packageName: String): android.content.Intent? {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        packageManager.getPackageInfo(packageName, 0)
      }
      packageManager.getLaunchIntentForPackage(packageName)
    } catch (_: PackageManager.NameNotFoundException) {
      null
    } catch (_: Exception) {
      null
    }
  }

}
