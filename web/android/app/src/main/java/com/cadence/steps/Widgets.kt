package com.cadence.steps

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.cadence.MainActivity
import com.cadence.R
import java.text.NumberFormat
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.TemporalAdjusters

/** The three Home Screen widgets, all drawn from [StepStore]. */
object Widgets {
    fun refresh(context: Context) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        fun update(type: Class<*>, views: () -> RemoteViews) {
            manager.getAppWidgetIds(ComponentName(context, type)).forEach { manager.updateAppWidget(it, views()) }
        }
        update(StepsWidgetProvider::class.java) { steps(context) }
        update(ToggleWidgetProvider::class.java) { toggle(context) }
        update(GoalsWidgetProvider::class.java) { goals(context) }
    }

    private fun number(value: Int) = NumberFormat.getIntegerInstance().format(value)

    private fun open(context: Context): PendingIntent =
        PendingIntent.getActivity(context, 10, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)

    private fun percent(steps: Int, goal: Int) = if (goal > 0) (steps * 100L / goal).coerceAtMost(100).toInt() else 0

    internal fun steps(context: Context): RemoteViews {
        val steps = StepStore.stepsOn(context, StepStore.todayIso())
        val goal = StepStore.goal(context, "daily")
        val subtitle = if (goal > 0) {
            context.getString(R.string.percent_of_goal, percent(steps, goal), number(goal))
        } else {
            context.getString(R.string.steps_label)
        }
        return RemoteViews(context.packageName, R.layout.widget_steps).apply {
            setTextViewText(R.id.widget_title, number(steps))
            setTextViewText(R.id.widget_subtitle, subtitle)
            setProgressBar(R.id.widget_progress, 100, percent(steps, goal), false)
            setOnClickPendingIntent(R.id.widget_root, open(context))
        }
    }

    internal fun toggle(context: Context): RemoteViews {
        val on = StepStore.counting(context)
        // Stopping goes straight to the service, which wants two taps (see StopGuard). Starting
        // opens the app: Android may refuse a foreground start from a widget, and the app can ask
        // for a missing permission.
        val armed = on && StopArm.armed(context)
        val action = if (on) {
            PendingIntent.getService(
                context, 11,
                Intent(context, StepService::class.java)
                    .setAction(StepService.ACTION_STOP)
                    .putExtra(StepService.EXTRA_GUARDED, true),
                PendingIntent.FLAG_IMMUTABLE,
            )
        } else {
            PendingIntent.getActivity(
                context, 12, Intent(context, MainActivity::class.java).setAction(ToggleWidgetProvider.ACTION_START),
                PendingIntent.FLAG_IMMUTABLE,
            )
        }
        return RemoteViews(context.packageName, R.layout.widget_toggle).apply {
            setTextViewText(R.id.widget_title, number(StepStore.stepsOn(context, StepStore.todayIso())))
            val label = if (armed) R.string.tap_to_stop else if (on) R.string.stop else R.string.start
            setTextViewText(R.id.widget_button, context.getString(label))
            setOnClickPendingIntent(R.id.widget_button, action)
            setOnClickPendingIntent(R.id.widget_root, open(context))
        }
    }

    internal fun goals(context: Context): RemoteViews {
        val today = LocalDate.now()
        val week = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
        return RemoteViews(context.packageName, R.layout.widget_goals).apply {
            fun row(steps: Int, name: String, text: Int, bar: Int) {
                val goal = StepStore.goal(context, name)
                val line = if (goal > 0) context.getString(R.string.of_goal, number(steps), number(goal)) else number(steps)
                setTextViewText(text, line)
                setProgressBar(bar, 100, percent(steps, goal), false)
            }
            row(StepStore.stepsOn(context, today.toString()), "daily", R.id.daily_text, R.id.daily_bar)
            row(StepStore.stepsSince(context, week), "weekly", R.id.weekly_text, R.id.weekly_bar)
            row(StepStore.stepsSince(context, today.withDayOfMonth(1)), "monthly", R.id.monthly_text, R.id.monthly_bar)
            setOnClickPendingIntent(R.id.widget_root, open(context))
        }
    }
}

open class CadenceWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        Widgets.refresh(context)
    }
}

class StepsWidgetProvider : CadenceWidget()

class GoalsWidgetProvider : CadenceWidget()

class ToggleWidgetProvider : CadenceWidget() {
    companion object {
        const val ACTION_START = "com.cadence.START"
    }
}
