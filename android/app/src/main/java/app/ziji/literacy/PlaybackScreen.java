package app.ziji.literacy;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PlaybackScreen")
public class PlaybackScreen extends Plugin {
    @PluginMethod
    public void setPlaying(PluginCall call) {
        boolean playing = call.getBoolean("playing", false);
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().setKeepScreenOn(playing);
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        getBridge().getWebView().setKeepScreenOn(false);
    }
}
