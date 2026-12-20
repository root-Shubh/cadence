package com.cadence.steps

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Resumes counting after a restart or an app update, if the user had it on. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val expected = intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (!expected) return
        RouteLog.end(context) // location cannot be resumed from the background
        if (StepStore.counting(context)) StepService.start(context)
    }
}
