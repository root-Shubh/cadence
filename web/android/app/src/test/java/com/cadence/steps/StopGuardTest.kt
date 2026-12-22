package com.cadence.steps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StopGuardTest {

    @Test
    fun oneTapNeverStopsCounting() {
        assertEquals(StopTap.ARM, stopTap(null, 10_000L))
    }

    @Test
    fun secondTapInsideTheWindowStops() {
        assertEquals(StopTap.STOP, stopTap(10_000L, 10_000L + STOP_CONFIRM_WINDOW_MS))
    }

    @Test
    fun lateSecondTapOnlyArmsAgain() {
        assertEquals(StopTap.ARM, stopTap(10_000L, 10_001L + STOP_CONFIRM_WINDOW_MS))
    }

    @Test
    fun armedTimeInTheFutureDoesNotCount() {
        assertEquals(StopTap.ARM, stopTap(20_000L, 10_000L))
        assertFalse(isStopArmed(20_000L, 10_000L))
    }

    @Test
    fun armedOnlyInsideTheWindow() {
        assertTrue(isStopArmed(10_000L, 10_000L))
        assertFalse(isStopArmed(null, 10_000L))
    }
}
