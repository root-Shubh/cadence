package com.cadence.ui

import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** Asked before Record stops counting, so one stray tap cannot end all-day counting. */
@Composable
fun StopCountingDialog(onStop: () -> Unit, onKeep: () -> Unit) {
    AlertDialog(
        onDismissRequest = onKeep,
        title = { Text("Stop counting steps?") },
        text = { Text("Steps you walk while counting is off are not recorded.") },
        confirmButton = {
            TextButton(onClick = onStop, modifier = Modifier.heightIn(min = 48.dp)) {
                Text("Stop counting")
            }
        },
        dismissButton = {
            TextButton(onClick = onKeep, modifier = Modifier.heightIn(min = 48.dp)) {
                Text("Keep counting")
            }
        },
    )
}
