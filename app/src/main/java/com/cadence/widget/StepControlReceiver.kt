package com.cadence.widget

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.cadence.steps.STOP_CONFIRM_WINDOW_MS
import com.cadence.steps.WidgetTap
import com.cadence.steps.isCountingRunning
import com.cadence.steps.setCountingOn
import com.cadence.steps.widgetTap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Handles a tap on the start/stop widget. Starts on one tap and stops on two, then
 * redraws the widgets. Not exported, so only PendingIntents created by this app reach it.
 */
class StepControlReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_TOGGLE) return
        val appContext = context.applicationContext
        val pending = goAsync()
        CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
            try {
                if (canToggleCounting(appContext)) {
                    val now = System.currentTimeMillis()
                    when (widgetTap(isCountingRunning(), stopArmedAt(appContext), now)) {
                        WidgetTap.START -> {
                            setStopArmedAt(appContext, null)
                            setCountingOn(appContext, true)
                        }
                        WidgetTap.STOP -> {
                            setStopArmedAt(appContext, null)
                            setCountingOn(appContext, false)
                        }
                        WidgetTap.ARM_STOP -> {
                            setStopArmedAt(appContext, now)
                            // Show "Tap to stop", then put Stop back when the window closes.
                            refreshAllWidgets(appContext)
                            delay(STOP_CONFIRM_WINDOW_MS + 100L)
                        }
                    }
                } else {
                    // Permission or step source is missing: open the app so it can show the prompt.
                    openAppPendingIntent(appContext, REQUEST_OPEN_APP, null).send()
                }
                refreshAllWidgets(appContext)
            } catch (e: Exception) {
                // Leave the widgets as they are; the next update redraws them.
            } finally {
                pending.finish()
            }
        }
    }

    companion object {
        const val ACTION_TOGGLE = "com.cadence.widget.action.TOGGLE_COUNTING"
        private const val REQUEST_OPEN_APP = 12
    }
}
