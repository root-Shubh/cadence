/** Counting rules with no Android types, so they run as plain unit tests. */
package com.cadence.steps

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sqrt

/** Boot time is estimated from two clocks, so it wobbles by milliseconds; a reboot moves it by far more. */
const val BOOT_TOLERANCE_MS = 60_000L

/** A larger jump than a day of running is a sensor fault, not walking. */
const val MAX_STEPS_PER_READING = 100_000L

const val SLOT_MINUTES = 5

data class CounterState(val lastValue: Long, val bootTimeMs: Long)

/**
 * New steps between two readings of the hardware counter (cumulative since boot). The first reading
 * ever only sets the starting point. After a reboot, or when the value shrinks, all of it is new.
 */
fun counterDelta(previous: CounterState?, value: Long, bootTimeMs: Long): Int {
    if (value < 0 || previous == null) return 0
    val restarted = abs(bootTimeMs - previous.bootTimeMs) > BOOT_TOLERANCE_MS || value < previous.lastValue
    val delta = if (restarted) value else value - previous.lastValue
    return delta.coerceIn(0L, MAX_STEPS_PER_READING).toInt()
}

fun slotOfMinute(minuteOfDay: Int): Int = minuteOfDay.coerceIn(0, 24 * 60 - 1) / SLOT_MINUTES

/** Peak detector over the accelerometer magnitude, for phones without a step sensor. */
class StepDetector(sampleRateHz: Double = 50.0) {
    private val baseline = DoubleArray(max(1, sampleRateHz.toInt()))
    private val spread = DoubleArray(max(2, (sampleRateHz * 2).toInt()))
    private var baselineFilled = 0
    private var baselineNext = 0
    private var baselineSum = 0.0
    private var spreadFilled = 0
    private var spreadNext = 0
    private var samples = 0
    private var previous = 0.0
    private var beforePrevious = 0.0
    private var previousTime = 0L
    private var armed = true
    private var lastStep: Long? = null

    /** Returns 1 when this sample completes a step, else 0. */
    fun onSample(magnitude: Float, timeMillis: Long): Int {
        if (baselineFilled == baseline.size) baselineSum -= baseline[baselineNext] else baselineFilled++
        baseline[baselineNext] = magnitude.toDouble()
        baselineSum += magnitude
        baselineNext = (baselineNext + 1) % baseline.size
        val deviation = magnitude - baselineSum / baselineFilled
        spread[spreadNext] = deviation
        spreadNext = (spreadNext + 1) % spread.size
        if (spreadFilled < spread.size) spreadFilled++

        val threshold = threshold()
        var steps = 0
        val peak = previous > beforePrevious && previous >= deviation
        if (armed && samples >= 2 && peak && previous > threshold) {
            val last = lastStep
            if (last == null || previousTime - last >= MIN_STEP_INTERVAL_MS) {
                armed = false
                lastStep = previousTime
                steps = 1
            }
        }
        if (!armed && deviation < threshold * 0.5) armed = true
        beforePrevious = previous
        previous = deviation
        previousTime = timeMillis
        samples++
        return steps
    }

    private fun threshold(): Double {
        var sum = 0.0
        for (i in 0 until spreadFilled) sum += spread[i]
        val mean = sum / spreadFilled
        var squares = 0.0
        for (i in 0 until spreadFilled) squares += (spread[i] - mean) * (spread[i] - mean)
        return max(0.8, 0.6 * sqrt(squares / spreadFilled))
    }

    private companion object {
        /** At most 3.5 steps a second. */
        const val MIN_STEP_INTERVAL_MS = 285L
    }
}

/**
 * Notices riding in a vehicle from GPS speed: fast for [sustainedMs] starts a ride, slow for the
 * same time ends it. Steps counted while riding are shaking, not walking.
 */
class VehicleDetector(private val thresholdKmh: Double = 20.0, private val sustainedMs: Long = 20_000L) {
    var inVehicle = false
        private set
    private var changingSince: Long? = null

    fun onSpeed(kmh: Double, timeMillis: Long) {
        val contradicts = if (inVehicle) kmh < thresholdKmh else kmh >= thresholdKmh
        if (!contradicts) {
            changingSince = null
            return
        }
        val since = changingSince ?: timeMillis.also { changingSince = it }
        if (timeMillis - since >= sustainedMs) {
            inVehicle = !inVehicle
            changingSince = null
        }
    }
}
