package com.cadence.steps

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/** The one place counted steps live on the phone. The web app and the widgets both read it. */
object StepStore {
    private const val PREFS = "cadence_steps"
    private const val KEEP_DAYS = 400L

    fun prefs(context: Context): SharedPreferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun todayIso(): String = LocalDate.now().toString()

    private fun days(context: Context): JSONObject =
        runCatching { JSONObject(prefs(context).getString("days", "{}")!!) }.getOrDefault(JSONObject())

    /** Adds steps at the given moment. */
    @Synchronized
    fun add(context: Context, steps: Int, atMillis: Long = System.currentTimeMillis()) {
        if (steps <= 0) return
        val time = Instant.ofEpochMilli(atMillis).atZone(ZoneId.systemDefault())
        val date = time.toLocalDate().toString()
        val slot = slotOfMinute(time.hour * 60 + time.minute).toString()
        val all = days(context)
        val day = all.optJSONObject(date) ?: JSONObject().also { all.put(date, it) }
        val slots = day.optJSONObject("h") ?: JSONObject().also { day.put("h", it) }
        day.put("s", day.optInt("s") + steps)
        slots.put(slot, slots.optInt(slot) + steps)
        val oldest = LocalDate.now().minusDays(KEEP_DAYS).toString()
        all.keys().asSequence().toList().filter { it < oldest }.forEach { all.remove(it) }
        prefs(context).edit().putString("days", all.toString()).apply()
    }

    fun stepsOn(context: Context, date: String): Int = days(context).optJSONObject(date)?.optInt("s") ?: 0

    /** Sum of the days from [from] to today, both included. */
    fun stepsSince(context: Context, from: LocalDate): Int {
        val all = days(context)
        return all.keys().asSequence().filter { it >= from.toString() }.sumOf { all.getJSONObject(it).optInt("s") }
    }

    /** [{dateIso, steps, slots: [[slot, steps]]}] for the web app. */
    fun export(context: Context): JSONArray {
        val all = days(context)
        val out = JSONArray()
        for (date in all.keys().asSequence().toList().sorted()) {
            val day = all.getJSONObject(date)
            val slots = JSONArray()
            day.optJSONObject("h")?.let { hours ->
                for (slot in hours.keys()) slots.put(JSONArray().put(slot.toInt()).put(hours.getInt(slot)))
            }
            out.put(JSONObject().put("dateIso", date).put("steps", day.optInt("s")).put("slots", slots))
        }
        return out
    }

    fun clear(context: Context) {
        prefs(context).edit().remove("days").apply()
    }

    /** Whether the user wants steps counted in the background. */
    fun counting(context: Context): Boolean = prefs(context).getBoolean("counting", false)

    fun setCounting(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean("counting", on).apply()
    }

    fun goal(context: Context, name: String): Int = prefs(context).getInt("goal_$name", 0)

    fun setGoals(context: Context, daily: Int, weekly: Int, monthly: Int) {
        prefs(context).edit()
            .putInt("goal_daily", daily).putInt("goal_weekly", weekly).putInt("goal_monthly", monthly).apply()
    }
}
