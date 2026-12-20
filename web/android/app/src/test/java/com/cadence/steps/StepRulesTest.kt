package com.cadence.steps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class StepRulesTest {
    @Test
    fun firstReadingOnlySetsTheStart() {
        assertEquals(0, counterDelta(null, 5_000, 1_000))
    }

    @Test
    fun growthOfTheCounterIsNewSteps() {
        assertEquals(40, counterDelta(CounterState(100, 1_000_000), 140, 1_000_500))
    }

    @Test
    fun afterARebootAllOfTheValueIsNew() {
        assertEquals(30, counterDelta(CounterState(100, 1_000_000), 30, 9_000_000))
        assertEquals(300, counterDelta(CounterState(100, 1_000_000), 300, 9_000_000))
    }

    @Test
    fun badAndImpossibleReadingsAreBounded() {
        assertEquals(0, counterDelta(CounterState(100, 0), -1, 0))
        assertEquals(MAX_STEPS_PER_READING.toInt(), counterDelta(CounterState(0, 0), 10_000_000, 0))
    }

    @Test
    fun slotsCoverTheDay() {
        assertEquals(0, slotOfMinute(0))
        assertEquals(287, slotOfMinute(24 * 60 - 1))
    }

    @Test
    fun aRegularWalkIsCountedAndStillnessIsNot() {
        val walking = StepDetector()
        var steps = 0
        // Ten seconds of a 2 Hz bounce around gravity.
        for (i in 0 until 500) steps += walking.onSample((9.81 + 3.0 * sin(2 * PI * 2.0 * i / 50.0)).toFloat(), i * 20L)
        assertTrue("counted $steps", steps in 17..21)
        val still = StepDetector()
        var idle = 0
        for (i in 0 until 500) idle += still.onSample(9.81f, i * 20L)
        assertEquals(0, idle)
    }

    @Test
    fun sustainedSpeedMeansAVehicle() {
        val detector = VehicleDetector()
        detector.onSpeed(40.0, 0)
        assertFalse(detector.inVehicle)
        detector.onSpeed(40.0, 20_000)
        assertTrue(detector.inVehicle)
        detector.onSpeed(3.0, 21_000)
        assertTrue(detector.inVehicle)
        detector.onSpeed(3.0, 41_000)
        assertFalse(detector.inVehicle)
    }
}
