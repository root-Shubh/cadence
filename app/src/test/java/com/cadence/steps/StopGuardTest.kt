package com.cadence.steps

import org.junit.Assert.assertEquals
import org.junit.Test

class StopGuardTest {

    @Test
    fun oneTapNeverStopsCounting() {
        assertEquals(WidgetTap.ARM_STOP, widgetTap(true, null, 10_000L))
    }

    @Test
    fun secondTapInsideTheWindowStops() {
        assertEquals(WidgetTap.STOP, widgetTap(true, 10_000L, 10_000L + STOP_CONFIRM_WINDOW_MS))
    }

    @Test
    fun lateSecondTapOnlyArmsAgain() {
        assertEquals(WidgetTap.ARM_STOP, widgetTap(true, 10_000L, 10_001L + STOP_CONFIRM_WINDOW_MS))
    }

    @Test
    fun armedTimeInTheFutureDoesNotCount() {
        assertEquals(WidgetTap.ARM_STOP, widgetTap(true, 20_000L, 10_000L))
    }

    @Test
    fun startingTakesOneTap() {
        assertEquals(WidgetTap.START, widgetTap(false, null, 10_000L))
        assertEquals(WidgetTap.START, widgetTap(false, 10_000L, 10_500L))
    }
}
