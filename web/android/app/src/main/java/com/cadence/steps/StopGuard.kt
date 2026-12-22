package com.cadence.steps

import android.content.Context

/** How long a first Stop tap on the widget stays armed. */
const val STOP_CONFIRM_WINDOW_MS: Long = 4_000L

/**
 * True while a first Stop tap at [armedAtMillis] still waits for the confirming tap. A time in the
 * future (the clock was changed) does not count, so one tap can never stop counting.
 */
fun isStopArmed(armedAtMillis: Long?, nowMillis: Long): Boolean =
    armedAtMillis != null && nowMillis - armedAtMillis in 0L..STOP_CONFIRM_WINDOW_MS

/** What a tap on the Stop button of the widget does. */
enum class StopTap { ARM, STOP }

/** The first tap only arms. A second tap within [STOP_CONFIRM_WINDOW_MS] stops. */
fun stopTap(armedAtMillis: Long?, nowMillis: Long): StopTap =
    if (isStopArmed(armedAtMillis, nowMillis)) StopTap.STOP else StopTap.ARM

/** Remembers the first Stop tap, so a redraw while walking keeps showing "Tap to stop". */
object StopArm {
    private const val KEY = "stopArmedAt"

    fun armedAt(context: Context): Long? =
        StepStore.prefs(context).getLong(KEY, -1L).takeIf { it >= 0L }

    fun set(context: Context, millis: Long?) {
        StepStore.prefs(context).edit().putLong(KEY, millis ?: -1L).apply()
    }

    fun armed(context: Context, nowMillis: Long = System.currentTimeMillis()): Boolean =
        isStopArmed(armedAt(context), nowMillis)
}
