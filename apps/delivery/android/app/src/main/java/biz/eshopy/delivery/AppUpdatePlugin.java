package biz.eshopy.delivery;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private static final String TAG = "AppUpdatePlugin";
    private static final String CHANNEL_ID = "eshopy_app_updates_v1";
    private static final int NOTIFICATION_ID = 42001;
    private static final String UPDATES_SUBDIR = "updates";

    private static final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private static AppUpdatePlugin activeInstance;

    private static final AtomicBoolean isDownloading = new AtomicBoolean(false);
    private static final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private static volatile String currentStatus = "idle"; // idle | downloading | ready | error
    private static volatile int currentVersionCode = 0;
    private static volatile String currentVersionName = "";
    private static volatile long bytesDownloaded = 0L;
    private static volatile long totalBytes = 0L;
    private static volatile int progressPercent = 0;
    private static volatile String downloadedFilePath = null;
    private static volatile String lastErrorMessage = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    private static File getUpdatesDir(Context ctx) {
        File dir = new File(ctx.getCacheDir(), UPDATES_SUBDIR);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private static File getApkFileForVersion(Context ctx, int versionCode) {
        return new File(getUpdatesDir(ctx), "EShopyRider-" + versionCode + ".apk");
    }

    private static boolean isValidMatchingApk(Context ctx, File file) {
        if (file == null || !file.exists() || file.length() < 1024 * 1024) {
            return false;
        }
        try {
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = pm.getPackageArchiveInfo(file.getAbsolutePath(), 0);
            return info != null && ctx.getPackageName().equals(info.packageName);
        } catch (Exception ex) {
            Log.w(TAG, "APK archive verification failed: " + ex.getMessage());
            return false;
        }
    }

    private static void cleanupOldApks(Context ctx, File keepFile) {
        File dir = getUpdatesDir(ctx);
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (keepFile == null || !f.getAbsolutePath().equals(keepFile.getAbsolutePath())) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private static void ensureNotificationChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = ctx.getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "App Updates",
                    NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("Shows download progress when updating E-Shopy Rider");
                ch.setSound(null, null);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private static boolean canPostNotification(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private static void updateNotification(Context ctx, String title, String text, int percent, boolean ongoing) {
        try {
            if (!canPostNotification(ctx)) return;
            ensureNotificationChannel(ctx);

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(
                ctx,
                42002,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_order)
                .setColor(0xFFFF7900)
                .setContentTitle(title)
                .setContentText(text)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setOngoing(ongoing)
                .setAutoCancel(!ongoing)
                .setContentIntent(pi);

            if (ongoing) {
                if (percent >= 0 && percent <= 100) {
                    builder.setProgress(100, percent, false);
                } else {
                    builder.setProgress(0, 0, true);
                }
            } else {
                builder.setProgress(0, 0, false);
            }

            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
        }
    }

    private static void cancelNotification(Context ctx) {
        try {
            NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID);
        } catch (Exception ignored) {
        }
    }

    private static JSObject buildStateObject(Context ctx) {
        JSObject obj = new JSObject();
        boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
            || ctx.getPackageManager().canRequestPackageInstalls();
        obj.put("status", currentStatus);
        obj.put("versionCode", currentVersionCode);
        obj.put("versionName", currentVersionName);
        obj.put("bytesDownloaded", bytesDownloaded);
        obj.put("totalBytes", totalBytes);
        obj.put("percent", progressPercent);
        obj.put("ready", "ready".equals(currentStatus));
        obj.put("canInstallPackages", canInstall);
        obj.put("error", lastErrorMessage != null ? lastErrorMessage : "");
        return obj;
    }

    private static void emitProgress(Context ctx) {
        AppUpdatePlugin instance = activeInstance;
        if (instance != null) {
            instance.notifyListeners("apkDownloadProgress", buildStateObject(ctx));
        }
    }

    private static HttpURLConnection openFollowingRedirects(String rawUrl) throws Exception {
        String currentUrl = rawUrl;
        for (int hops = 0; hops < 8; hops++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "E-Shopy-Rider-Updater/1.0");
            conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");

            int code = conn.getResponseCode();
            if (
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new IllegalStateException("Redirect location missing (HTTP " + code + ")");
                }
                currentUrl = new URL(new URL(currentUrl), location).toString();
                continue;
            }
            if (code != HttpURLConnection.HTTP_OK) {
                conn.disconnect();
                throw new IllegalStateException("Download failed with HTTP " + code);
            }
            return conn;
        }
        throw new IllegalStateException("Too many redirects while downloading APK");
    }

    @PluginMethod
    public void getDownloadStatus(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        int requestedVersionCode = call.getInt("versionCode", 0);

        // If idle or checking a specific target version, see if already cached on disk.
        if (!isDownloading.get() && requestedVersionCode > 0) {
            File targetFile = getApkFileForVersion(ctx, requestedVersionCode);
            if (isValidMatchingApk(ctx, targetFile)) {
                currentStatus = "ready";
                currentVersionCode = requestedVersionCode;
                bytesDownloaded = targetFile.length();
                totalBytes = targetFile.length();
                progressPercent = 100;
                downloadedFilePath = targetFile.getAbsolutePath();
                lastErrorMessage = null;
            } else if ("ready".equals(currentStatus) && currentVersionCode != requestedVersionCode) {
                currentStatus = "idle";
                progressPercent = 0;
                bytesDownloaded = 0L;
                totalBytes = 0L;
                downloadedFilePath = null;
            }
        }

        call.resolve(buildStateObject(ctx));
    }

    @PluginMethod
    public void startDownload(PluginCall call) {
        Context rawCtx = getContext();
        if (rawCtx == null) {
            call.reject("Context unavailable");
            return;
        }
        final Context ctx = rawCtx.getApplicationContext();
        final String apkUrl = call.getString("apkUrl", "");
        final int versionCode = call.getInt("versionCode", 0);
        final String versionName = call.getString("versionName", "");

        if (apkUrl == null || apkUrl.trim().isEmpty() || !apkUrl.startsWith("http")) {
            call.reject("Valid APK URL is required");
            return;
        }

        if (versionCode > 0) {
            File cachedFile = getApkFileForVersion(ctx, versionCode);
            if (!isDownloading.get() && isValidMatchingApk(ctx, cachedFile)) {
                currentStatus = "ready";
                currentVersionCode = versionCode;
                currentVersionName = versionName != null ? versionName : "";
                bytesDownloaded = cachedFile.length();
                totalBytes = cachedFile.length();
                progressPercent = 100;
                downloadedFilePath = cachedFile.getAbsolutePath();
                lastErrorMessage = null;
                emitProgress(ctx);
                call.resolve(buildStateObject(ctx));
                return;
            }
        }

        if (!isDownloading.compareAndSet(false, true)) {
            call.resolve(buildStateObject(ctx));
            return;
        }

        cancelRequested.set(false);
        currentStatus = "downloading";
        currentVersionCode = versionCode;
        currentVersionName = versionName != null ? versionName : "";
        bytesDownloaded = 0L;
        totalBytes = 0L;
        progressPercent = 0;
        downloadedFilePath = null;
        lastErrorMessage = null;
        emitProgress(ctx);
        call.resolve(buildStateObject(ctx));

        final String cleanUrl = apkUrl.trim();
        final String labelVersion = (versionName != null && !versionName.isEmpty()) ? "v" + versionName : "update";

        downloadExecutor.execute(() -> {
            HttpURLConnection conn = null;
            File tmpFile = new File(getUpdatesDir(ctx), "downloading-" + versionCode + ".tmp");
            File finalFile = getApkFileForVersion(ctx, versionCode);

            try {
                cleanupOldApks(ctx, null);
                updateNotification(ctx, "Downloading E-Shopy Rider " + labelVersion, "Connecting...", -1, true);

                conn = openFollowingRedirects(cleanUrl);
                String contentType = conn.getContentType();
                if (contentType != null && contentType.toLowerCase().contains("text/html")) {
                    throw new IllegalStateException("Download URL returned an HTML page instead of an APK file");
                }

                long contentLength = conn.getContentLengthLong();
                totalBytes = Math.max(0L, contentLength);

                long lastEmitMs = 0L;
                int lastNotifPct = -5;
                byte[] buffer = new byte[32 * 1024];
                long readTotal = 0L;

                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream out = new FileOutputStream(tmpFile)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelRequested.get()) {
                            throw new InterruptedException("Download cancelled");
                        }
                        out.write(buffer, 0, read);
                        readTotal += read;
                        bytesDownloaded = readTotal;

                        int pct = totalBytes > 0
                            ? (int) Math.min(99L, (readTotal * 100L) / totalBytes)
                            : -1;
                        if (pct >= 0) {
                            progressPercent = pct;
                        }

                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 200L) {
                            lastEmitMs = now;
                            emitProgress(ctx);
                        }
                        if (pct >= lastNotifPct + 5 || (pct < 0 && lastNotifPct < 0)) {
                            lastNotifPct = pct >= 0 ? pct : 0;
                            String mbDone = String.format(java.util.Locale.US, "%.1f MB", readTotal / (1024.0 * 1024.0));
                            String text = totalBytes > 0
                                ? pct + "% (" + mbDone + " / " + String.format(java.util.Locale.US, "%.1f MB", totalBytes / (1024.0 * 1024.0)) + ")"
                                : mbDone + " downloaded";
                            updateNotification(ctx, "Downloading E-Shopy Rider " + labelVersion, text, pct, true);
                        }
                    }
                    out.flush();
                }

                if (!tmpFile.renameTo(finalFile)) {
                    throw new IllegalStateException("Failed to save downloaded APK file");
                }

                if (!isValidMatchingApk(ctx, finalFile)) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                    throw new IllegalStateException("Downloaded file is corrupt or does not match E-Shopy Rider");
                }

                currentStatus = "ready";
                bytesDownloaded = finalFile.length();
                totalBytes = finalFile.length();
                progressPercent = 100;
                downloadedFilePath = finalFile.getAbsolutePath();
                lastErrorMessage = null;
                updateNotification(
                    ctx,
                    "Update Ready — E-Shopy Rider " + labelVersion,
                    "Open app and tap Install Update to finish upgrading",
                    100,
                    false
                );
                emitProgress(ctx);
            } catch (InterruptedException cancelled) {
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
                currentStatus = "idle";
                bytesDownloaded = 0L;
                totalBytes = 0L;
                progressPercent = 0;
                downloadedFilePath = null;
                lastErrorMessage = null;
                cancelNotification(ctx);
                emitProgress(ctx);
            } catch (Exception ex) {
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
                Log.w(TAG, "APK download failed: " + ex.getMessage(), ex);
                currentStatus = "error";
                lastErrorMessage = ex.getMessage() != null ? ex.getMessage() : "Download failed";
                cancelNotification(ctx);
                emitProgress(ctx);
            } finally {
                if (conn != null) conn.disconnect();
                isDownloading.set(false);
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelRequested.set(true);
        Context ctx = getContext();
        if (ctx != null && !isDownloading.get()) {
            currentStatus = "idle";
            progressPercent = 0;
            bytesDownloaded = 0L;
            totalBytes = 0L;
            lastErrorMessage = null;
            cancelNotification(ctx);
            emitProgress(ctx);
        }
        call.resolve();
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                if (getActivity() != null) {
                    getActivity().startActivity(permIntent);
                } else {
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(permIntent);
                }
            } catch (Exception ex) {
                Log.w(TAG, "Could not open unknown app sources settings: " + ex.getMessage());
            }
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("needsPermission", true);
            call.resolve(res);
            return;
        }

        int requestedVersionCode = call.getInt("versionCode", currentVersionCode);
        File apkFile = downloadedFilePath != null ? new File(downloadedFilePath) : null;
        if ((apkFile == null || !apkFile.exists()) && requestedVersionCode > 0) {
            apkFile = getApkFileForVersion(ctx, requestedVersionCode);
        }

        if (!isValidMatchingApk(ctx, apkFile)) {
            currentStatus = "idle";
            downloadedFilePath = null;
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("needsPermission", false);
            res.put("error", "Downloaded APK not found or invalid. Please download again.");
            call.resolve(res);
            return;
        }

        try {
            Uri contentUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            if (getActivity() != null) {
                getActivity().startActivity(installIntent);
            } else {
                ctx.startActivity(installIntent);
            }
            cancelNotification(ctx);
            JSObject res = new JSObject();
            res.put("started", true);
            res.put("needsPermission", false);
            call.resolve(res);
        } catch (Exception ex) {
            Log.e(TAG, "Failed to launch APK installer: " + ex.getMessage(), ex);
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("needsPermission", false);
            res.put("error", ex.getMessage() != null ? ex.getMessage() : "Could not launch installer");
            call.resolve(res);
        }
    }
}
