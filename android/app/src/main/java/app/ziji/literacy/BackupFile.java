package app.ziji.literacy;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "BackupFile")
public class BackupFile extends Plugin {
    private static final int LIMIT = 8 * 1024 * 1024;
    private static final String TOO_LARGE = "备份文件不能超过 8 MB";
    private final AtomicBoolean busy = new AtomicBoolean();

    // The default Capacitor state includes the full plugin payload. A backup
    // can exceed Android's saved-state transaction limit and is private.
    @Override
    protected Bundle saveInstanceState() {
        return null;
    }

    @PluginMethod
    public void save(PluginCall call) {
        String json = call.getString("json");
        if (json == null || json.isEmpty()) {
            call.reject("备份内容为空");
            return;
        }
        if (json.getBytes(StandardCharsets.UTF_8).length > LIMIT) {
            call.reject(TOO_LARGE);
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .setType("application/json")
                .putExtra(Intent.EXTRA_TITLE, "字记-错字集-" + LocalDate.now() + ".json");
        launch(call, intent);
    }

    @PluginMethod
    public void open(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .setType("*/*")
                .putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"application/json", "text/json", "text/plain", "application/octet-stream"});
        launch(call, intent);
    }

    private void launch(PluginCall call, Intent intent) {
        if (!busy.compareAndSet(false, true)) {
            call.reject("请先完成上一次文件操作");
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                startActivityForResult(call, intent.addCategory(Intent.CATEGORY_OPENABLE), "onDocument");
            } catch (RuntimeException e) {
                call.getData().remove("json");
                busy.set(false);
                call.reject("无法打开系统文件选择器");
            }
        });
    }

    @ActivityCallback
    private void onDocument(PluginCall call, ActivityResult result) {
        if (call == null) {
            busy.set(false);
            return;
        }
        // The bridge retains its last activity call. Drop the payload even
        // when the user cancels the picker.
        String json = call.getString("json");
        call.getData().remove("json");
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            busy.set(false);
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null ||
                !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            busy.set(false);
            call.reject("未能访问所选文件");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        execute(() -> {
            try {
                if ("save".equals(call.getMethodName())) {
                    if (json == null) throw new IOException();
                    try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException();
                        out.write(json.getBytes(StandardCharsets.UTF_8));
                    }
                    call.resolve(new JSObject().put("cancelled", false));
                } else {
                    read(call, resolver, uri);
                }
            } catch (CharacterCodingException e) {
                call.reject("请选择 UTF-8 编码的错字集备份");
            } catch (IOException | RuntimeException e) {
                call.reject("save".equals(call.getMethodName()) ? "备份保存失败，请检查可用空间或更换位置" : "无法读取备份文件");
            } finally {
                busy.set(false);
            }
        });
    }

    private void read(PluginCall call, ContentResolver resolver, Uri uri) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) throw new IOException();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = in.read(buffer)) != -1) {
                if (count > LIMIT - bytes.size()) {
                    call.reject(TOO_LARGE);
                    return;
                }
                bytes.write(buffer, 0, count);
            }
        }
        String json = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
        call.resolve(new JSObject().put("json", json));
    }
}
