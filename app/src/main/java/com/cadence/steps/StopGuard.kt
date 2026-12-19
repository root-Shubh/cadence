package com.cadence.steps

/** How long a first Stop tap on the widget stays armed. */
const val STOP_CONFIRM_WINDOW_MS: Long = 4_000L

/**
 * True while a first Stop tap at [armedAtMillis] still waits for the confirming tap. A time in the
 * future (the clock was changed) does not count, so one tap can never stop counting.
 */
fun isStopArmed(armedAtMillis: Long?, nowMillis: Long): Boolean =
    armedAtMillis != null && nowMillis - armedAtMillis in 0L..STOP_CONFIRM_WINDOW_MS

/** What a tap on the start/stop widget does. */
enum class WidgetTap { START, ARM_STOP, STOP }

/** Starting takes one tap. Stopping takes two within [STOP_CONFIRM_WINDOW_MS]. */
fun widgetTap(running: Boolean, armedAtMillis: Long?, nowMillis: Long): WidgetTap = when {
    !running -> WidgetTap.START
    isStopArmed(armedAtMillis, nowMillis) -> WidgetTap.STOP
    else -> WidgetTap.ARM_STOP
}
