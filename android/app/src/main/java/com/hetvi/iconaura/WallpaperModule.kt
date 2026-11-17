package com.hetvi.iconaura

import android.app.WallpaperManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.Arguments
import java.io.InputStream
import java.net.URL
import java.util.concurrent.Executors

class WallpaperModule(private val reactContext: ReactApplicationContext) : com.facebook.react.bridge.ReactContextBaseJavaModule() {

    override fun getName(): String = "WallpaperModule"

    private val executor = Executors.newSingleThreadExecutor()
    private val preferences = reactContext.getSharedPreferences("IconAuraWallpaperPrefs", android.content.Context.MODE_PRIVATE)

    @com.facebook.react.bridge.ReactMethod
    fun setWallpaper(url: String, target: String, isPro: Boolean, promise: Promise) {
        executor.execute {
            try {
                val bitmap = downloadBitmap(url)
                val wallpaperManager = WallpaperManager.getInstance(reactContext)
                val flag = flagForTarget(target)

                wallpaperManager.setBitmap(bitmap, null, true, flag)
                val editor = preferences.edit()
                    .putBoolean("is_pro_$target", isPro)
                    .putInt("wallpaper_id_$target", wallpaperManager.getWallpaperId(flag))
                    .putString("current_url_$target", url)
                if (!isPro) editor.putString("free_url_$target", url)
                editor.apply()

                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("WALLPAPER_ERROR", e.message)
            }
        }
    }

    @com.facebook.react.bridge.ReactMethod
    fun cleanupExpiredProWallpaper(promise: Promise) {
        executor.execute {
            try {
                val wallpaperManager = WallpaperManager.getInstance(reactContext)
                val restoredTargets = mutableListOf<String>()
                val changedTargets = mutableListOf<String>()

                listOf("home", "lock").forEach { target ->
                    if (!preferences.getBoolean("is_pro_$target", false)) return@forEach

                    val flag = flagForTarget(target)
                    val appliedWallpaperId = preferences.getInt("wallpaper_id_$target", -1)
                    if (appliedWallpaperId < 0 || wallpaperManager.getWallpaperId(flag) != appliedWallpaperId) {
                        preferences.edit().putBoolean("is_pro_$target", false).apply()
                        changedTargets.add(target)
                        return@forEach
                    }

                    val freeUrl = preferences.getString("free_url_$target", null)
                    val freeBitmap = if (freeUrl.isNullOrBlank()) {
                        null
                    } else {
                        try {
                            downloadBitmap(freeUrl)
                        } catch (e: Exception) {
                            android.util.Log.w("IconAura.Wallpaper", "Could not reload the saved Free wallpaper; using the default", e)
                            null
                        }
                    }
                    val restoreBitmap = freeBitmap ?: createDefaultWallpaper()
                    wallpaperManager.setBitmap(restoreBitmap, null, true, flag)
                    preferences.edit()
                        .putBoolean("is_pro_$target", false)
                        .putInt("wallpaper_id_$target", wallpaperManager.getWallpaperId(flag))
                        .putString("current_url_$target", freeUrl.orEmpty())
                        .apply()
                    restoredTargets.add(target)
                }

                val result = Arguments.createMap()
                val restored = Arguments.createArray()
                restoredTargets.forEach { restored.pushString(it) }
                val changed = Arguments.createArray()
                changedTargets.forEach { changed.pushString(it) }
                result.putArray("restoredTargets", restored)
                result.putArray("userChangedTargets", changed)
                promise.resolve(result)
            } catch (e: Exception) {
                promise.reject("WALLPAPER_CLEANUP_ERROR", e.message, e)
            }
        }
    }

    private fun flagForTarget(target: String): Int = when (target) {
        "home" -> WallpaperManager.FLAG_SYSTEM
        "lock" -> WallpaperManager.FLAG_LOCK
        else -> throw IllegalArgumentException("Invalid target: $target")
    }

    private fun createDefaultWallpaper(): Bitmap {
        return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).apply {
            eraseColor(Color.rgb(18, 18, 24))
        }
    }

    private fun downloadBitmap(urlStr: String): Bitmap {
        val url = URL(urlStr)
        val connection = url.openConnection()
        connection.doInput = true
        connection.connect()
        val inputStream: InputStream = connection.getInputStream()
        return inputStream.use {
            BitmapFactory.decodeStream(it) ?: throw IllegalStateException("Could not decode wallpaper image")
        }
    }
}
