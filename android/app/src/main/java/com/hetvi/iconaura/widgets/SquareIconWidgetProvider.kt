package com.hetvi.iconaura.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.util.Log
import android.widget.RemoteViews
import com.hetvi.iconaura.R

class SquareIconWidgetProvider : AppWidgetProvider() {
    companion object {
        const val ACTION_PIN_CONFIRMED = "com.hetvi.iconaura.WIDGET_ADDED"
        private const val TAG = "IconAura.SquareWidget"

        fun refreshAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val provider = ComponentName(context, SquareIconWidgetProvider::class.java)
            val ids = appWidgetManager.getAppWidgetIds(provider)
            SquareIconWidgetProvider().onUpdate(context, appWidgetManager, ids)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_PIN_CONFIRMED) {
            super.onReceive(context, intent)
            return
        }
        val requestId = intent.data?.lastPathSegment ?: return
        val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return

        val manager = AppWidgetManager.getInstance(context)
        val configManager = WidgetConfigManager(context)
        if (configManager.confirmPinRequest(requestId, widgetId)) {
            updateWidget(context, manager, widgetId, configManager)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        Log.i(TAG, "Updating ${appWidgetIds.size} widgets")
        val configManager = WidgetConfigManager(context)

        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId, configManager)
        }
    }

    private fun updateWidget(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        configManager: WidgetConfigManager
    ) {
        val config = configManager.getConfig(appWidgetId) ?: return

        val layoutId = if (config.showLabel) R.layout.square_icon_widget_with_name else R.layout.square_icon_widget_without_name
        val views = RemoteViews(context.packageName, layoutId)

        try {
            val proEnabled = context.getSharedPreferences("IconAuraProPrefs", Context.MODE_PRIVATE)
                .getBoolean("pro_access_active", true)
            if (config.isPro && !proEnabled) {
                views.setImageViewBitmap(R.id.widget_icon, createProLockedBitmap())
                if (config.showLabel) {
                    views.setViewVisibility(R.id.widget_label, android.view.View.VISIBLE)
                    views.setTextViewText(R.id.widget_label, "Pro expired")
                    views.setTextColor(R.id.widget_label, android.graphics.Color.WHITE)
                } else {
                    views.setViewVisibility(R.id.widget_label, android.view.View.GONE)
                }
            } else {
                val decodedBytes = Base64.decode(config.iconBase64, Base64.DEFAULT)
                val bitmap = BitmapFactory.decodeByteArray(decodedBytes, 0, decodedBytes.size)

                if (bitmap != null) {
                    views.setImageViewBitmap(R.id.widget_icon, bitmap)
                } else {
                    Log.e(TAG, "Decoded bitmap is null for widget $appWidgetId")
                }

                if (config.showLabel) {
                    views.setViewVisibility(R.id.widget_label, android.view.View.VISIBLE)
                    views.setTextViewText(R.id.widget_label, config.label)
                    views.setTextColor(R.id.widget_label, android.graphics.Color.parseColor(config.labelColor))
                } else {
                    views.setViewVisibility(R.id.widget_label, android.view.View.GONE)
                }

                val launchIntent = context.packageManager.getLaunchIntentForPackage(config.packageName)
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    val pendingIntent = PendingIntent.getActivity(
                        context,
                        appWidgetId,
                        launchIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    views.setOnClickPendingIntent(R.id.widget_icon, pendingIntent)
                    views.setOnClickPendingIntent(R.id.widget_label, pendingIntent)
                } else {
                    Log.e(TAG, "No launch intent found for ${config.packageName}")
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error updating widget $appWidgetId", e)
        }
        appWidgetManager.updateAppWidget(appWidgetId, views)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        
    }

    private fun createProLockedBitmap(): Bitmap {
        val bitmap = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888)
        val canvas = android.graphics.Canvas(bitmap)
        canvas.drawColor(android.graphics.Color.rgb(44, 44, 52))
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            textAlign = android.graphics.Paint.Align.CENTER
            textSize = 42f
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
        }
        canvas.drawText("PRO", 128f, 142f, paint)
        return bitmap
    }
}
