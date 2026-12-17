package app.ziji.literacy;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WorksheetPrinter.class);
        registerPlugin(BackupFile.class);
        registerPlugin(PlaybackScreen.class);
        super.onCreate(savedInstanceState);
    }
}
