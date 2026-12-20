package com.cadence.plugin

import android.Manifest
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import com.cadence.steps.RouteLog
import com.cadence.steps.StepService
import com.cadence.steps.StepStore
import com.cadence.steps.Widgets
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

/** The web app's door to the background counter. */
@CapacitorPlugin(
    name = "StepCounter",
    permissions = [
        Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "activity"),
        Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications"),
        Permission(
            strings = [Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION],
            alias = "location",
        ),
    ],
)
class StepCounterPlugin : Plugin() {

    private fun hasSensor(): Boolean {
        val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        return sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null ||
            sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null
    }

    /** Below Android 10 counting steps needs no permission. */
    private fun permissionStatus(): String = when {
        !hasSensor() -> "unsupported"
        Build.VERSION.SDK_INT < 29 -> "granted"
        else -> when (getPermissionState("activity")) {
            PermissionState.GRANTED -> "granted"
            PermissionState.DENIED -> "denied"
            else -> "prompt"
        }
    }

    private fun status() = JSObject().put("status", permissionStatus())

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        call.resolve(JSObject().put("available", hasSensor()))
    }

    @PluginMethod
    fun checkPermission(call: PluginCall) {
        call.resolve(status())
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        when (permissionStatus()) {
            "granted", "unsupported" -> call.resolve(status())
            else -> requestPermissionForAlias("activity", call, "activityResult")
        }
    }

    @PermissionCallback
    private fun activityResult(call: PluginCall) {
        val ask = permissionStatus() == "granted" && Build.VERSION.SDK_INT >= 33 &&
            getPermissionState("notifications") != PermissionState.GRANTED
        if (ask) requestPermissionForAlias("notifications", call, "notificationResult") else call.resolve(status())
    }

    /** Counting works either way; the answer only decides whether the notification is visible. */
    @PermissionCallback
    private fun notificationResult(call: PluginCall) {
        call.resolve(status())
    }

    @PluginMethod
    fun start(call: PluginCall) {
        StepStore.setCounting(context, true)
        StepService.start(context)
        call.resolve()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        StepStore.setCounting(context, false)
        RouteLog.end(context)
        StepService.stop(context)
        Widgets.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun readRaw(call: PluginCall) {
        call.resolve(
            JSObject()
                .put("mode", "service")
                .put("counting", StepStore.counting(context))
                .put("days", JSArray(StepStore.export(context).toString())),
        )
    }

    @PluginMethod
    fun setGoals(call: PluginCall) {
        StepStore.setGoals(
            context, call.getInt("daily", 0) ?: 0, call.getInt("weekly", 0) ?: 0, call.getInt("monthly", 0) ?: 0,
        )
        Widgets.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun clearSteps(call: PluginCall) {
        StepStore.clear(context)
        Widgets.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun startRoute(call: PluginCall) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            beginRoute(call)
        } else {
            requestPermissionForAlias("location", call, "locationResult")
        }
    }

    @PermissionCallback
    private fun locationResult(call: PluginCall) {
        if (StepService.allowed(context, Manifest.permission.ACCESS_FINE_LOCATION)) {
            beginRoute(call)
        } else {
            call.reject("Precise location is blocked. Allow it for Cadence in your settings, then try again.")
        }
    }

    private fun beginRoute(call: PluginCall) {
        // Keeps a recording that is already running: the app may have been closed and reopened.
        if (!RouteLog.recording(context)) RouteLog.begin(context)
        StepService.start(context)
        call.resolve()
    }

    @PluginMethod
    fun readRoute(call: PluginCall) {
        call.resolve(
            JSObject()
                .put("recording", RouteLog.recording(context))
                .put("fixes", JSArray(RouteLog.read(context, call.getInt("from", 0) ?: 0).toString())),
        )
    }

    @PluginMethod
    fun stopRoute(call: PluginCall) {
        RouteLog.end(context)
        if (StepStore.counting(context)) StepService.start(context) else StepService.stop(context)
        call.resolve()
    }
}
