package com.cadence.plugin

import android.Manifest
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/**
 * Raw Android step sensor for the web layer (STEPW-73). It reports facts only; the rules for
 * turning them into "steps today" live in web/src/platform/dayTracker.ts, where they are tested.
 *
 * NOT COMPILED OR RUN in the session that wrote it (no Android build there). Treat as a first
 * draft to build and check on a device. See web/native/README.md.
 */
@CapacitorPlugin(
    name = "StepCounter",
    permissions = [Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "activity")],
)
class StepCounterPlugin : Plugin(), SensorEventListener {

    private val sensorManager: SensorManager by lazy {
        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    }
    private val counter: Sensor? by lazy { sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) }

    /** Latest cumulative-since-boot value, or null until the sensor has reported once. */
    @Volatile private var latest: Float? = null
    private var listening = false
    private val main = Handler(Looper.getMainLooper())

    private fun permissionStatus(): String = when (getPermissionState("activity")) {
        PermissionState.GRANTED -> "granted"
        PermissionState.DENIED -> "denied"
        else -> "prompt"
    }

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        call.resolve(JSObject().put("available", counter != null))
    }

    @PluginMethod
    fun checkPermission(call: PluginCall) {
        call.resolve(JSObject().put("status", if (counter == null) "unsupported" else permissionStatus()))
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (counter == null) return call.resolve(JSObject().put("status", "unsupported"))
        if (getPermissionState("activity") == PermissionState.GRANTED) {
            return call.resolve(JSObject().put("status", "granted"))
        }
        requestPermissionForAlias("activity", call, "permissionResult")
    }

    @PermissionCallback
    private fun permissionResult(call: PluginCall) {
        call.resolve(JSObject().put("status", permissionStatus()))
    }

    @PluginMethod
    fun start(call: PluginCall) {
        startListening()
        call.resolve()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        if (listening) sensorManager.unregisterListener(this)
        listening = false
        call.resolve()
    }

    @PluginMethod
    fun readRaw(call: PluginCall) {
        if (counter == null) return call.reject("No step counter on this device")
        startListening()
        val known = latest
        if (known != null) return call.resolve(reading(known))
        // The sensor reports on registration; wait briefly for the first value.
        main.postDelayed({
            val value = latest
            if (value != null) call.resolve(reading(value)) else call.reject("Step sensor gave no reading")
        }, FIRST_READING_WAIT_MS)
    }

    private fun reading(value: Float): JSObject =
        JSObject()
            .put("mode", "sinceBoot")
            .put("value", value.toDouble())
            .put("bootTimeMs", System.currentTimeMillis() - SystemClock.elapsedRealtime())

    private fun startListening() {
        if (listening) return
        val sensor = counter ?: return
        listening = sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (event.sensor.type == Sensor.TYPE_STEP_COUNTER && event.values.isNotEmpty()) latest = event.values[0]
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private companion object {
        const val FIRST_READING_WAIT_MS = 1500L
    }
}
