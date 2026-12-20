package com.cadence.steps

import android.content.Context
import org.json.JSONArray
import java.io.File

/** GPS fixes of the route being recorded, one JSON array per line, so they survive the app closing. */
object RouteLog {
    private fun file(context: Context) = File(context.filesDir, "route.log")

    fun recording(context: Context): Boolean = StepStore.prefs(context).getBoolean("recording", false)

    @Synchronized
    fun begin(context: Context) {
        file(context).delete()
        StepStore.prefs(context).edit().putBoolean("recording", true).apply()
    }

    @Synchronized
    fun append(context: Context, lat: Double, lon: Double, timeMillis: Long, accuracyM: Float) {
        if (recording(context)) file(context).appendText("[$lat,$lon,$timeMillis,$accuracyM]\n")
    }

    /** Fixes from position [from] on, each [lat, lon, time, accuracy]. */
    @Synchronized
    fun read(context: Context, from: Int): JSONArray {
        val out = JSONArray()
        val log = file(context)
        if (log.exists()) {
            log.readLines().drop(from.coerceAtLeast(0)).forEach { line -> runCatching { out.put(JSONArray(line)) } }
        }
        return out
    }

    fun end(context: Context) {
        StepStore.prefs(context).edit().putBoolean("recording", false).apply()
    }
}
