package com.cadence;

import android.content.Intent;
import com.cadence.plugin.StepCounterPlugin;
import com.cadence.steps.StepService;
import com.cadence.steps.StepStore;
import com.cadence.steps.ToggleWidgetProvider;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(StepCounterPlugin.class);
        super.onCreate(savedInstanceState);
        startFromWidget(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        startFromWidget(intent);
    }

    /** The Start widget opens the app, because Android allows a service start from the foreground. */
    private void startFromWidget(Intent intent) {
        if (intent != null && ToggleWidgetProvider.ACTION_START.equals(intent.getAction())) {
            StepStore.INSTANCE.setCounting(this, true);
            StepService.Companion.start(this);
        }
    }
}
