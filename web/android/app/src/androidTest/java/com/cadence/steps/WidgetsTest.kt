package com.cadence.steps

import android.widget.FrameLayout
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.cadence.R
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** Inflates each widget the way a launcher does, which is where RemoteViews mistakes show. */
@RunWith(AndroidJUnit4::class)
class WidgetsTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @Test
    fun allThreeWidgetsInflateWithTheStoredNumbers() {
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            StepStore.clear(context)
            StepStore.setGoals(context, 1000, 7000, 30000)
            StepStore.add(context, 250)
            val host = FrameLayout(context)
            val steps = Widgets.steps(context).apply(context, host)
            assertEquals("250", steps.findViewById<TextView>(R.id.widget_title).text.toString())
            val toggle = Widgets.toggle(context).apply(context, host)
            assertEquals("250", toggle.findViewById<TextView>(R.id.widget_title).text.toString())
            val goals = Widgets.goals(context).apply(context, host)
            assertEquals("250 of 1,000", goals.findViewById<TextView>(R.id.daily_text).text.toString())
            StepStore.clear(context)
            StepStore.setGoals(context, 0, 0, 0)
        }
    }
}
