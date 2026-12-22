package com.cadence.steps

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.cadence.MainActivity
import com.cadence.R
import kotlin.math.sqrt

/**
 * Counts steps while the app is closed. Uses the hardware step counter, or the accelerometer on
 * phones without one, and collects GPS fixes while a route is being recorded.
 */
class StepService : Service(), SensorEventListener, LocationListener {
    private val sensors by lazy { getSystemService(Context.SENSOR_SERVICE) as SensorManager }
    private val locations by lazy { getSystemService(Context.LOCATION_SERVICE) as LocationManager }
    private val notifications by lazy { getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager }
    private val detector = StepDetector()
    private val vehicle = VehicleDetector()
    private var wakeLock: PowerManager.WakeLock? = null
    private var sensing = false
    private var tracking = false
    private var lastShown = -1

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            if (intent.getBooleanExtra(EXTRA_GUARDED, false)) {
                val now = System.currentTimeMillis()
                if (stopTap(StopArm.armedAt(this), now) == StopTap.ARM) {
                    // The first tap on the widget only arms. Redraw now, and again once the window ends.
                    StopArm.set(this, now)
                    Widgets.refresh(this)
                    Handler(mainLooper).postDelayed({ Widgets.refresh(this) }, STOP_CONFIRM_WINDOW_MS + 200L)
                    if (!sensing) stopSelf()
                    return if (sensing) START_STICKY else START_NOT_STICKY
                }
            }
            StopArm.set(this, null)
            StepStore.setCounting(this, false)
            RouteLog.end(this)
            foreground() // a foreground start must be answered before the service may stop
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            Widgets.refresh(this)
            stopSelf()
            return START_NOT_STICKY
        }
        val permitted = Build.VERSION.SDK_INT < 29 || allowed(this, Manifest.permission.ACTIVITY_RECOGNITION)
        if (!permitted || !foreground()) {
            stopSelf()
            return START_NOT_STICKY
        }
        startSensing()
        updateTracking()
        Widgets.refresh(this)
        return START_STICKY
    }

    private fun foreground(): Boolean = runCatching {
        var type = 0
        if (Build.VERSION.SDK_INT >= 34) type = ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
        if (Build.VERSION.SDK_INT >= 29 && RouteLog.recording(this) && allowed(this, Manifest.permission.ACCESS_FINE_LOCATION)) {
            type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(), type)
    }.isSuccess

    private fun notification(): Notification {
        if (Build.VERSION.SDK_INT >= 26) {
            notifications.createNotificationChannel(
                NotificationChannel(CHANNEL, getString(R.string.channel_counting), NotificationManager.IMPORTANCE_LOW),
            )
        }
        val steps = StepStore.stepsOn(this, StepStore.todayIso())
        val goal = StepStore.goal(this, "daily")
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(
            this, 1, Intent(this, StepService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE,
        )
        val text = if (RouteLog.recording(this)) R.string.recording_route else R.string.counting
        val builder = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_steps)
            .setContentTitle(resources.getQuantityString(R.plurals.steps_today, steps, steps))
            .setContentText(getString(text))
            .setContentIntent(open)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .addAction(0, getString(R.string.stop), stop)
        if (goal > 0) builder.setProgress(goal, steps.coerceAtMost(goal), false)
        return builder.build()
    }

    private fun startSensing() {
        if (sensing) return
        val counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        if (counter != null) {
            // Batched: the hardware keeps counting, and the phone may sleep between deliveries.
            sensing = sensors.registerListener(this, counter, SensorManager.SENSOR_DELAY_NORMAL, BATCH_MICROS)
        } else {
            val accelerometer = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
            sensing = sensors.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME)
            val power = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "cadence:accelerometer").apply { acquire() }
        }
    }

    @SuppressLint("MissingPermission")
    private fun updateTracking() {
        val want = RouteLog.recording(this) && allowed(this, Manifest.permission.ACCESS_FINE_LOCATION)
        if (want == tracking) return
        if (want && locations.allProviders.contains(LocationManager.GPS_PROVIDER)) {
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 2_000L, 0f, this, mainLooper)
            tracking = true
        } else if (!want) {
            locations.removeUpdates(this)
            tracking = false
        }
    }

    override fun onSensorChanged(event: SensorEvent) {
        val added = if (event.sensor.type == Sensor.TYPE_STEP_COUNTER) {
            val prefs = StepStore.prefs(this)
            val previous = if (prefs.contains("lastValue")) {
                CounterState(prefs.getLong("lastValue", 0), prefs.getLong("bootTime", 0))
            } else {
                null
            }
            val value = event.values[0].toLong()
            val bootTime = System.currentTimeMillis() - SystemClock.elapsedRealtime()
            prefs.edit().putLong("lastValue", value).putLong("bootTime", bootTime).apply()
            counterDelta(previous, value, bootTime)
        } else {
            val (x, y, z) = event.values
            detector.onSample(sqrt(x * x + y * y + z * z), event.timestamp / 1_000_000)
        }
        if (added > 0 && !vehicle.inVehicle) {
            StepStore.add(this, added)
            publish()
        }
    }

    private fun publish() {
        val steps = StepStore.stepsOn(this, StepStore.todayIso())
        if (steps == lastShown) return
        lastShown = steps
        notifications.notify(NOTIFICATION_ID, notification())
        Widgets.refresh(this)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    override fun onLocationChanged(location: Location) {
        if (location.hasSpeed()) vehicle.onSpeed(location.speed * 3.6, location.time)
        if (!vehicle.inVehicle) {
            RouteLog.append(this, location.latitude, location.longitude, location.time, location.accuracy)
        }
    }

    // Android versions before 11 call these and crash if they are missing.
    override fun onProviderEnabled(provider: String) = Unit

    override fun onProviderDisabled(provider: String) = Unit

    @Deprecated("Needed below Android 10")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit

    override fun onDestroy() {
        sensors.unregisterListener(this)
        locations.removeUpdates(this)
        wakeLock?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "com.cadence.STOP"

        /** Set by the widget: the service stops only on a second tap, see [stopTap]. */
        const val EXTRA_GUARDED = "guarded"
        private const val CHANNEL = "counting"
        private const val NOTIFICATION_ID = 1
        private const val BATCH_MICROS = 5_000_000

        fun allowed(context: Context, permission: String): Boolean =
            ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

        /** Starts the service, or tells a running one that something changed. */
        fun start(context: Context) {
            runCatching { ContextCompat.startForegroundService(context, Intent(context, StepService::class.java)) }
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, StepService::class.java))
        }
    }
}
