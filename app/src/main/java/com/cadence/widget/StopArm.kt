package com.cadence.widget

import android.content.Context

/** Remembers the first Stop tap on the widget, so a redraw while walking keeps "Tap to stop". */
private const val PREFS = "cadence_widget_stop"
private const val KEY_ARMED_AT = "armed_at"

internal fun stopArmedAt(context: Context): Long? =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getLong(KEY_ARMED_AT, -1L)
        .takeIf { it >= 0L }

internal fun setStopArmedAt(context: Context, millis: Long?) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putLong(KEY_ARMED_AT, millis ?: -1L)
        .apply()
}
