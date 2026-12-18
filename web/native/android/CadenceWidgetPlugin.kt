package com.cadence.plugin

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Receives the widget text from the web layer (web/src/ui/widgetContent.ts) and refreshes the
 * Home Screen widget. NOT COMPILED OR RUN; see web/native/README.md.
 */
@CapacitorPlugin(name = "CadenceWidget")
class CadenceWidgetPlugin : Plugin() {
    @PluginMethod
    fun update(call: PluginCall) {
        val prefs = context.getSharedPreferences(StepsWidgetProvider.PREFS, Context.MODE_PRIVATE)
        prefs.edit()
            .putString("title", call.getString("title") ?: "")
            .putString("subtitle", call.getString("subtitle") ?: "")
            .putFloat("progress", (call.getDouble("progress") ?: 0.0).toFloat())
            .apply()
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, StepsWidgetProvider::class.java))
        if (ids.isNotEmpty()) StepsWidgetProvider.render(context, manager, ids)
        call.resolve()
    }
}
