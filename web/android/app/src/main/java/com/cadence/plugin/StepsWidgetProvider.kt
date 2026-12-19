package com.cadence.plugin

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews
import com.cadence.R

/** Home Screen widget: shows the text the web layer last sent. NOT COMPILED OR RUN. */
class StepsWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = render(context, manager, ids)

    companion object {
        const val PREFS = "cadence_widget"

        fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val views = RemoteViews(context.packageName, R.layout.widget_steps).apply {
                setTextViewText(R.id.widget_title, prefs.getString("title", "Cadence"))
                setTextViewText(R.id.widget_subtitle, prefs.getString("subtitle", "Open Cadence to start"))
                setProgressBar(R.id.widget_progress, 100, (prefs.getFloat("progress", 0f) * 100).toInt(), false)
            }
            manager.updateAppWidget(ids, views)
        }
    }
}
