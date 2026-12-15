package app.ziji.literacy;

import android.app.Activity;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.print.pdf.PrintedPdfDocument;

import androidx.core.graphics.PathParser;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;

@CapacitorPlugin(name = "WorksheetPrinter")
public class WorksheetPrinter extends Plugin {
    private static final String TITLE = "字记错字练习";

    @PluginMethod
    public void print(PluginCall call) {
        JSONArray pages = call.getData().optJSONArray("pages");
        if (pages == null || pages.length() == 0) {
            call.reject("请选择要打印的字词");
            return;
        }
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                PrintManager manager = activity.getSystemService(PrintManager.class);
                if (manager == null || activity.isFinishing() || activity.isDestroyed()) {
                    call.reject("系统打印服务不可用");
                    return;
                }
                PrintAttributes defaults = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                Adapter adapter = new Adapter(activity.getApplicationContext(), pages);
                if (manager.print(TITLE, adapter, defaults) == null) {
                    call.reject("无法打开系统打印预览");
                } else {
                    // The user still chooses a printer or PDF destination and confirms.
                    call.resolve();
                }
            } catch (RuntimeException e) {
                call.reject("无法打开系统打印预览", e);
            }
        });
    }

    private static final class Adapter extends PrintDocumentAdapter {
        private final Context context;
        private final JSONArray pages;
        private PrintAttributes attributes;

        Adapter(Context context, JSONArray pages) {
            this.context = context;
            this.pages = pages;
        }

        @Override
        public void onLayout(PrintAttributes old, PrintAttributes next, CancellationSignal signal,
                             LayoutResultCallback result, Bundle extras) {
            if (signal.isCanceled()) {
                result.onLayoutCancelled();
                return;
            }
            attributes = next;
            PrintDocumentInfo info = new PrintDocumentInfo.Builder(TITLE + ".pdf")
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(pages.length()).build();
            result.onLayoutFinished(info, !next.equals(old));
        }

        @Override
        public void onWrite(PageRange[] requested, ParcelFileDescriptor destination,
                            CancellationSignal signal, WriteResultCallback result) {
            new Thread(() -> {
                ArrayList<PageRange> written = new ArrayList<>();
                try (var output = new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
                    PrintedPdfDocument pdf = new PrintedPdfDocument(context, attributes);
                    try {
                        for (PageRange range : requested) {
                            int end = Math.min(range.getEnd(), pages.length() - 1);
                            if (range.getStart() > end) continue;
                            for (int i = range.getStart(); i <= end; i++) {
                                signal.throwIfCanceled();
                                PdfDocument.Page page = pdf.startPage(i);
                                try {
                                    draw(page.getCanvas(), pdf.getPageContentRect(), pages.getJSONArray(i), signal);
                                } finally {
                                    pdf.finishPage(page);
                                }
                            }
                            written.add(new PageRange(range.getStart(), end));
                        }
                        signal.throwIfCanceled();
                        if (written.isEmpty()) throw new IOException("No matching pages");
                        pdf.writeTo(output);
                    } finally {
                        pdf.close();
                    }
                } catch (IOException | JSONException | RuntimeException e) {
                    if (signal.isCanceled()) result.onWriteCancelled();
                    else result.onWriteFailed("无法生成练习纸，请重试");
                    return;
                }
                if (signal.isCanceled()) result.onWriteCancelled();
                else result.onWriteFinished(written.toArray(new PageRange[0]));
            }, "WorksheetPDF").start();
        }

        private void draw(Canvas canvas, Rect area, JSONArray commands, CancellationSignal signal)
                throws JSONException {
            // PrintedPdfDocument positions the canvas at the printable area's origin.
            float scale = Math.min(area.width() / 210f, area.height() / 297f);
            canvas.translate((area.width() - 210 * scale) / 2, (area.height() - 297 * scale) / 2);
            canvas.scale(scale, scale);
            Paint paint = new Paint();
            // Use the CJK font's em box for a common baseline, including 一 and 上.
            // Measure at large size so rounding does not shift the printed grid.
            paint.setTextLocale(Locale.SIMPLIFIED_CHINESE);
            paint.setTextSize(1000);
            Paint.FontMetricsInt metrics = new Paint.FontMetricsInt();
            paint.getFontMetricsInt("田", 0, 1, 0, 1, false, metrics);
            float hanziBaseline = -(metrics.ascent + metrics.descent) / 2000f;
            for (int i = 0; i < commands.length(); i++) {
                signal.throwIfCanceled();
                JSONObject cmd = commands.getJSONObject(i);
                float x = (float) cmd.getDouble("x");
                float y = (float) cmd.getDouble("y");
                paint.reset();
                paint.setAntiAlias(true);
                int color = Color.parseColor(cmd.getString("color"));
                if (attributes.getColorMode() == PrintAttributes.COLOR_MODE_MONOCHROME) {
                    int gray = (299 * Color.red(color) + 587 * Color.green(color) + 114 * Color.blue(color)) / 1000;
                    color = Color.rgb(gray, gray, gray);
                }
                paint.setColor(color);
                switch (cmd.getString("kind")) {
                    case "line" -> {
                        paint.setStrokeWidth((float) cmd.getDouble("width"));
                        float dash = (float) cmd.optDouble("dash", 0);
                        if (dash > 0) paint.setPathEffect(new DashPathEffect(new float[]{dash, dash}, 0));
                        canvas.drawLine(x, y, (float) cmd.getDouble("x2"), (float) cmd.getDouble("y2"), paint);
                    }
                    case "text" -> {
                        paint.setTextLocale(Locale.SIMPLIFIED_CHINESE);
                        paint.setTextSize((float) cmd.getDouble("size"));
                        paint.setSubpixelText(true);
                        paint.setLinearText(true);
                        paint.setTextAlign(switch (cmd.getString("align")) {
                            case "left" -> Paint.Align.LEFT;
                            case "center" -> Paint.Align.CENTER;
                            case "right" -> Paint.Align.RIGHT;
                            default -> throw new JSONException("Invalid alignment");
                        });
                        String value = cmd.getString("text");
                        float baseline = !value.isEmpty() && Character.isIdeographic(value.codePointAt(0))
                                ? y + hanziBaseline * paint.getTextSize()
                                : y - (paint.ascent() + paint.descent()) / 2;
                        canvas.drawText(value, x, baseline, paint);
                    }
                    case "path" -> {
                        float factor = (float) cmd.getDouble("scale");
                        canvas.save();
                        canvas.translate(x, y);
                        canvas.scale(factor, factor);
                        paint.setStyle(Paint.Style.STROKE);
                        paint.setStrokeWidth((float) cmd.getDouble("width"));
                        paint.setStrokeCap(Paint.Cap.ROUND);
                        paint.setStrokeJoin(Paint.Join.ROUND);
                        canvas.drawPath(PathParser.createPathFromPathData(cmd.getString("d")), paint);
                        canvas.restore();
                    }
                    default -> throw new JSONException("Invalid worksheet command");
                }
            }
        }
    }
}
