package com.cadence;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(com.cadence.plugin.StepCounterPlugin.class);
        registerPlugin(com.cadence.plugin.CadenceWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
