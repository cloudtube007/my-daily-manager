package com.mydailymanager.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.pm.PackageManager;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.pdf.PdfDocument;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private WebView printWebView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1001);
            }
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    WebView wv = getBridge().getWebView();
                    wv.evaluateJavascript(
                        "(function(){ if (window.__handleAndroidBack) { window.__handleAndroidBack(); return 'handled'; } return 'none'; })()",
                        value -> {
                            if (value == null || !value.contains("handled")) {
                                if (wv.canGoBack()) {
                                    wv.goBack();
                                } else {
                                    finish();
                                }
                            }
                        }
                    );
                } else {
                    finish();
                }
            }
        });
    }

    private void evalJs(final String script) {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(script, null);
            }
        });
    }

    private void saveBytesToDownloads(String filename, byte[] bytes, String mimeType) {
        new Thread(() -> {
            try {
                String safeName = (filename == null || filename.trim().isEmpty()) ? "export.dat" : filename.trim();
                String safeMime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/octet-stream" : mimeType.trim();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new Exception("Could not create download entry");
                    try (OutputStream os = resolver.openOutputStream(uri)) {
                        if (os == null) throw new Exception("Could not open output stream");
                        os.write(bytes);
                        os.flush();
                    }
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!dir.exists()) dir.mkdirs();
                    File file = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                }
                evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(true, " + JSONObject.quote("Saved to Downloads: " + safeName) + ")");
            } catch (Exception e) {
                evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote(e.getMessage() != null ? e.getMessage() : "Save failed") + ")");
            }
        }).start();
    }

    private void launchFileShare(File file, String mimeType, String subject) {
        runOnUiThread(() -> {
            try {
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", file);
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                if (subject != null && !subject.isEmpty()) {
                    intent.putExtra(Intent.EXTRA_SUBJECT, subject);
                }
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(intent, "Share via"));
            } catch (Exception e) {
                evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("Share failed: " + e.getMessage()) + ")");
            }
        });
    }

    private File buildPdfFile(String filename, String title, String bodyText) throws Exception {
        String safeName = (filename == null || filename.trim().isEmpty()) ? "report.pdf" : filename.trim();
        if (!safeName.toLowerCase().endsWith(".pdf")) safeName = safeName + ".pdf";
        File outFile = new File(getCacheDir(), safeName);

        int pageWidth = 595;
        int pageHeight = 842;
        int margin = 40;
        int contentWidth = pageWidth - (margin * 2);

        TextPaint titlePaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        titlePaint.setColor(Color.parseColor("#002970"));
        titlePaint.setTextSize(18f);
        titlePaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));

        TextPaint metaPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        metaPaint.setColor(Color.parseColor("#64748b"));
        metaPaint.setTextSize(10f);

        TextPaint bodyPaint = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        bodyPaint.setColor(Color.parseColor("#0f172a"));
        bodyPaint.setTextSize(11.5f);
        bodyPaint.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.NORMAL));

        Paint linePaint = new Paint();
        linePaint.setColor(Color.parseColor("#cbd5e1"));
        linePaint.setStrokeWidth(1f);

        String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "MYRO";
        String safeBody = bodyText != null ? bodyText : "";
        String[] paragraphs = safeBody.split("\n", -1);

        PdfDocument doc = new PdfDocument();
        int pageNum = 1;
        PdfDocument.Page page = doc.startPage(new PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNum).create());
        Canvas canvas = page.getCanvas();
        int y = margin;

        StaticLayout titleLayout = StaticLayout.Builder.obtain(safeTitle, 0, safeTitle.length(), titlePaint, contentWidth)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .build();
        canvas.save();
        canvas.translate(margin, y);
        titleLayout.draw(canvas);
        canvas.restore();
        y += titleLayout.getHeight() + 6;

        canvas.drawText("MYRO · Exported Report", margin, y + 10, metaPaint);
        y += 20;
        canvas.drawLine(margin, y, pageWidth - margin, y, linePaint);
        y += 14;

        for (String para : paragraphs) {
            String textLine = para.isEmpty() ? " " : para;
            StaticLayout layout = StaticLayout.Builder.obtain(textLine, 0, textLine.length(), bodyPaint, contentWidth)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(3f, 1f)
                .build();

            if (y + layout.getHeight() > pageHeight - margin) {
                doc.finishPage(page);
                pageNum++;
                page = doc.startPage(new PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNum).create());
                canvas = page.getCanvas();
                y = margin;
            }
            canvas.save();
            canvas.translate(margin, y);
            layout.draw(canvas);
            canvas.restore();
            y += layout.getHeight() + 4;
        }

        doc.finishPage(page);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            doc.writeTo(fos);
        } finally {
            doc.close();
        }
        return outFile;
    }

    private class AndroidBridge {

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> finish());
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1001);
                    } else {
                        evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(true, 'Phone notifications are already enabled 🔔')");
                    }
                } else {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(true, 'Phone notifications are enabled 🔔')");
                }
            });
        }


        private void scheduleExactAlarm(AlarmManager am, int notifId, String title, String body, String repeatType, boolean isEarly, long whenMillis) {
            Intent intent = new Intent(MainActivity.this, ReminderReceiver.class);
            intent.putExtra("title", title);
            intent.putExtra("body", body);
            intent.putExtra("repeat", repeatType);
            intent.putExtra("isEarly", isEarly);
            intent.putExtra("notifId", notifId);
            PendingIntent pi = PendingIntent.getBroadcast(
                MainActivity.this,
                notifId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            try {
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(whenMillis, pi);
                am.setAlarmClock(info, pi);
            } catch (Exception e) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, whenMillis, pi);
            }
        }

        @JavascriptInterface
        public void scheduleReminder(final String idStr, final String title, final long triggerAtMillis, final String repeatType, final int beforeMinutes) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                            ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1001);
                        }
                    }
                    AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                    if (am == null) return;
                    long now = System.currentTimeMillis();
                    int baseId = (int) (Math.abs((idStr != null ? idStr : "0").hashCode()) % 40000);
                    String cleanTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "MYRO Reminder";
                    String cleanRepeat = (repeatType != null && !repeatType.trim().isEmpty()) ? repeatType.trim() : "Does not repeat";

                    // 1. Schedule early "before X minutes" alert if requested and still in the future
                    if (beforeMinutes > 0) {
                        long earlyMillis = triggerAtMillis - (beforeMinutes * 60L * 1000L);
                        if (earlyMillis > now + 2000L) {
                            scheduleExactAlarm(
                                am,
                                baseId + 50000,
                                "Upcoming Reminder (" + beforeMinutes + " min)",
                                cleanTitle + " in " + beforeMinutes + " minutes",
                                "Does not repeat",
                                true,
                                earlyMillis
                            );
                        }
                    }

                    // 2. Schedule exact final reminder alert
                    if (triggerAtMillis > now + 1000L) {
                        scheduleExactAlarm(
                            am,
                            baseId,
                            "MYRO Reminder",
                            cleanTitle,
                            cleanRepeat,
                            false,
                            triggerAtMillis
                        );
                    }
                } catch (Exception e) {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("Reminder alert error: " + e.getMessage()) + ")");
                }
            });
        }

        @JavascriptInterface
        public void cancelReminder(final String idStr) {
            runOnUiThread(() -> {
                try {
                    AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                    if (am == null) return;
                    int baseId = (int) (Math.abs((idStr != null ? idStr : "0").hashCode()) % 40000);
                    for (int nid : new int[]{baseId, baseId + 50000}) {
                        Intent intent = new Intent(MainActivity.this, ReminderReceiver.class);
                        PendingIntent pi = PendingIntent.getBroadcast(
                            MainActivity.this,
                            nid,
                            intent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        );
                        am.cancel(pi);
                    }
                } catch (Exception ignored) {}
            });
        }


        @JavascriptInterface
        public void authenticateBiometric(final String title, final String subtitle) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                    evalJs("window.__onBiometricResult && window.__onBiometricResult(false, 'NO_BIOMETRIC')");
                    return;
                }
                try {
                    BiometricPrompt.Builder builder = new BiometricPrompt.Builder(MainActivity.this)
                        .setTitle(title != null && !title.isEmpty() ? title : "Verify Identity")
                        .setSubtitle(subtitle != null ? subtitle : "Confirm fingerprint or device password");

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        builder.setAllowedAuthenticators(
                            BiometricManager.Authenticators.BIOMETRIC_WEAK |
                            BiometricManager.Authenticators.DEVICE_CREDENTIAL
                        );
                    } else if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q) {
                        builder.setDeviceCredentialAllowed(true);
                    } else {
                        builder.setNegativeButton("Cancel", getMainExecutor(), (dialog, which) ->
                            evalJs("window.__onBiometricResult && window.__onBiometricResult(false, 'CANCELLED')")
                        );
                    }

                    BiometricPrompt prompt = builder.build();
                    CancellationSignal cancelSignal = new CancellationSignal();
                    prompt.authenticate(cancelSignal, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            evalJs("window.__onBiometricResult && window.__onBiometricResult(true, '')");
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, CharSequence errString) {
                            String msg = errString != null ? errString.toString() : "ERROR";
                            if (errorCode == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS ||
                                errorCode == BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL ||
                                errorCode == BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT ||
                                errorCode == BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
                                evalJs("window.__onBiometricResult && window.__onBiometricResult(false, 'NO_BIOMETRIC')");
                            } else {
                                evalJs("window.__onBiometricResult && window.__onBiometricResult(false, " + JSONObject.quote(msg) + ")");
                            }
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            // User can retry fingerprint
                        }
                    });
                } catch (Exception e) {
                    evalJs("window.__onBiometricResult && window.__onBiometricResult(false, 'NO_BIOMETRIC')");
                }
            });
        }

        @JavascriptInterface
        public void saveFile(final String filename, final String content, final String mimeType) {
            byte[] bytes = content != null ? content.getBytes(StandardCharsets.UTF_8) : new byte[0];
            saveBytesToDownloads(filename, bytes, mimeType);
        }

        @JavascriptInterface
        public void saveFileBase64(final String filename, final String base64Data, final String mimeType) {
            try {
                byte[] bytes = Base64.decode(base64Data != null ? base64Data : "", Base64.DEFAULT);
                saveBytesToDownloads(filename, bytes, mimeType);
            } catch (Exception e) {
                evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("Save failed") + ")");
            }
        }

        @JavascriptInterface
        public void shareText(final String subject, final String text) {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("text/plain");
                    if (subject != null && !subject.isEmpty()) intent.putExtra(Intent.EXTRA_SUBJECT, subject);
                    intent.putExtra(Intent.EXTRA_TEXT, text != null ? text : "");
                    startActivity(Intent.createChooser(intent, "Share via"));
                } catch (Exception e) {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("Share failed") + ")");
                }
            });
        }

        @JavascriptInterface
        public void shareFile(final String filename, final String data, final String mimeType, final boolean isBase64, final String subject) {
            new Thread(() -> {
                try {
                    String safeName = (filename == null || filename.trim().isEmpty()) ? "share_file.txt" : filename.trim();
                    File outFile = new File(getCacheDir(), safeName);
                    byte[] bytes = isBase64
                        ? Base64.decode(data != null ? data : "", Base64.DEFAULT)
                        : (data != null ? data.getBytes(StandardCharsets.UTF_8) : new byte[0]);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    launchFileShare(outFile, mimeType, subject);
                } catch (Exception e) {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("Share failed: " + e.getMessage()) + ")");
                }
            }).start();
        }

        @JavascriptInterface
        public void sharePdfFromText(final String filename, final String title, final String bodyText, final String subject) {
            new Thread(() -> {
                try {
                    File pdfFile = buildPdfFile(filename, title, bodyText);
                    launchFileShare(pdfFile, "application/pdf", subject);
                } catch (Exception e) {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("PDF share failed: " + e.getMessage()) + ")");
                }
            }).start();
        }

        @JavascriptInterface
        public void printHtml(final String jobName, final String htmlContent) {
            runOnUiThread(() -> {
                try {
                    WebView webView = new WebView(MainActivity.this);
                    webView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                            if (printManager != null) {
                                String title = (jobName != null && !jobName.trim().isEmpty()) ? jobName.trim() : "MYRO Report";
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(title);
                                printManager.print(title, adapter, new PrintAttributes.Builder().build());
                            }
                            printWebView = null;
                        }
                    });
                    webView.loadDataWithBaseURL(null, htmlContent != null ? htmlContent : "", "text/html", "UTF-8", null);
                    printWebView = webView;
                } catch (Exception e) {
                    evalJs("window.__onNativeSaveResult && window.__onNativeSaveResult(false, " + JSONObject.quote("PDF print failed") + ")");
                }
            });
        }
    }
}
