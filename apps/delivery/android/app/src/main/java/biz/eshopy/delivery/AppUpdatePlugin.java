package biz.eshopy.delivery;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private static final String TAG = "AppUpdatePlugin";
    private static final String CHANNEL_ID = "eshopy_app_updates_v1";
    private static final int NOTIFICATION_ID = 42001;
    private static final String UPDATES_SUBDIR = "updates";

    // Self-hosted OTA Web Bundle prefs & storage
    private static final String OTA_PREFS = "eshopy_ota_prefs";
    private static final String KEY_SAVED_APK_VERSION_CODE = "saved_apk_version_code";
    private static final String KEY_ACTIVE_WEB_BUILD = "active_web_build";
    private static final String KEY_ACTIVE_WEB_VERSION = "active_web_version";
    private static final String KEY_STAGED_WEB_BUILD = "staged_web_build";
    private static final String KEY_STAGED_WEB_VERSION = "staged_web_version";
    private static final String KEY_PENDING_WEB_BUILD = "pending_web_build";
    private static final String KEY_PENDING_BOOT_ATTEMPTS = "pending_boot_attempts";
    private static final String KEY_LAST_GOOD_PATH = "last_good_path";
    private static final String KEY_LAST_GOOD_BUILD = "last_good_build";
    private static final String KEY_LAST_GOOD_VERSION = "last_good_version";
    private static final String KEY_FAILED_WEB_BUILD = "failed_web_build";
    private static final long OTA_WATCHDOG_TIMEOUT_MS = 12_000L;

    private static final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private static final ExecutorService otaExecutor = Executors.newSingleThreadExecutor();
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static Runnable watchdogRunnable;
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

    // OTA runtime state
    private static final AtomicBoolean isOtaDownloading = new AtomicBoolean(false);
    private static volatile String otaStatus = "idle"; // idle | downloading | staged | incompatible | error
    private static volatile int otaTargetBuild = 0;
    private static volatile String otaTargetVersion = "";
    private static volatile String otaLastError = null;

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

    // =========================================================================
    // OTA Rollback Watchdog & Lifecycle
    // =========================================================================

    private static SharedPreferences getOtaPrefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
    }

    private static SharedPreferences getCapWebViewPrefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
    }

    private static int getInstalledApkVersionCode(Context ctx) {
        try {
            PackageInfo pInfo = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return (int) PackageInfoCompat.getLongVersionCode(pInfo);
        } catch (Exception ex) {
            return 0;
        }
    }

    private static File getOtaRootDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "ota");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private static void deleteRecursive(File fileOrDir) {
        if (fileOrDir == null || !fileOrDir.exists()) return;
        if (fileOrDir.isDirectory()) {
            File[] children = fileOrDir.listFiles();
            if (children != null) {
                for (File c : children) {
                    deleteRecursive(c);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        fileOrDir.delete();
    }

    /**
     * Called from MainActivity.onCreate BEFORE super.onCreate so Capacitor's Bridge reads
     * the rolled-back or freshly reset CapWebViewSettings.serverBasePath cleanly.
     */
    public static void prepareOtaBeforeBridgeLoad(Context ctx) {
        try {
            SharedPreferences otaPrefs = getOtaPrefs(ctx);
            SharedPreferences capPrefs = getCapWebViewPrefs(ctx);

            int installedCode = getInstalledApkVersionCode(ctx);
            int savedCode = otaPrefs.getInt(KEY_SAVED_APK_VERSION_CODE, 0);

            if (installedCode > 0 && savedCode != installedCode) {
                // New native APK installed — discard old OTA bundles so APK's fresh dist/ runs
                capPrefs.edit().remove(WebView.CAP_SERVER_PATH).apply();
                otaPrefs.edit()
                    .putInt(KEY_SAVED_APK_VERSION_CODE, installedCode)
                    .putInt(KEY_ACTIVE_WEB_BUILD, 0)
                    .putString(KEY_ACTIVE_WEB_VERSION, "")
                    .putInt(KEY_STAGED_WEB_BUILD, 0)
                    .putString(KEY_STAGED_WEB_VERSION, "")
                    .putInt(KEY_PENDING_WEB_BUILD, 0)
                    .putInt(KEY_PENDING_BOOT_ATTEMPTS, 0)
                    .putString(KEY_LAST_GOOD_PATH, "")
                    .putInt(KEY_LAST_GOOD_BUILD, 0)
                    .putString(KEY_LAST_GOOD_VERSION, "")
                    .putInt(KEY_FAILED_WEB_BUILD, 0)
                    .apply();
                deleteRecursive(getOtaRootDir(ctx));
                cleanupOldApks(ctx, null);
                Log.d(TAG, "New APK version " + installedCode + " detected — reset OTA bundle and APK cache state");
                return;
            }

            // Promote staged OTA bundle -> active ONLY now that Bridge is actually loading it!
            int stagedBuild = otaPrefs.getInt(KEY_STAGED_WEB_BUILD, 0);
            String stagedVer = otaPrefs.getString(KEY_STAGED_WEB_VERSION, "");
            if (stagedBuild > 0) {
                otaPrefs.edit()
                    .putInt(KEY_ACTIVE_WEB_BUILD, stagedBuild)
                    .putString(KEY_ACTIVE_WEB_VERSION, stagedVer != null ? stagedVer : "")
                    .putInt(KEY_STAGED_WEB_BUILD, 0)
                    .putString(KEY_STAGED_WEB_VERSION, "")
                    .apply();
            }

            int pendingBuild = otaPrefs.getInt(KEY_PENDING_WEB_BUILD, 0);
            if (pendingBuild > 0) {
                int attempts = otaPrefs.getInt(KEY_PENDING_BOOT_ATTEMPTS, 0) + 1;
                if (attempts > 2) {
                    rollbackOtaPrefs(ctx, pendingBuild);
                } else {
                    otaPrefs.edit().putInt(KEY_PENDING_BOOT_ATTEMPTS, attempts).apply();
                }
            }
        } catch (Exception ex) {
            Log.w(TAG, "prepareOtaBeforeBridgeLoad warning: " + ex.getMessage());
        }
    }

    private static void rollbackOtaPrefs(Context ctx, int failedBuild) {
        SharedPreferences otaPrefs = getOtaPrefs(ctx);
        SharedPreferences capPrefs = getCapWebViewPrefs(ctx);

        String lastGoodPath = otaPrefs.getString(KEY_LAST_GOOD_PATH, "");
        int lastGoodBuild = otaPrefs.getInt(KEY_LAST_GOOD_BUILD, 0);
        String lastGoodVersion = otaPrefs.getString(KEY_LAST_GOOD_VERSION, "");

        boolean hasValidLastGood = lastGoodPath != null
            && !lastGoodPath.isEmpty()
            && new File(lastGoodPath, "index.html").exists();

        if (hasValidLastGood) {
            capPrefs.edit().putString(WebView.CAP_SERVER_PATH, lastGoodPath).apply();
            otaPrefs.edit()
                .putInt(KEY_ACTIVE_WEB_BUILD, lastGoodBuild)
                .putString(KEY_ACTIVE_WEB_VERSION, lastGoodVersion != null ? lastGoodVersion : "")
                .apply();
        } else {
            capPrefs.edit().remove(WebView.CAP_SERVER_PATH).apply();
            otaPrefs.edit()
                .putInt(KEY_ACTIVE_WEB_BUILD, 0)
                .putString(KEY_ACTIVE_WEB_VERSION, "")
                .apply();
        }

        otaPrefs.edit()
            .putInt(KEY_PENDING_WEB_BUILD, 0)
            .putInt(KEY_PENDING_BOOT_ATTEMPTS, 0)
            .putInt(KEY_FAILED_WEB_BUILD, failedBuild)
            .apply();

        Log.w(TAG, "Rolled back failed OTA build " + failedBuild + " -> " + (hasValidLastGood ? lastGoodPath : "APK assets"));
    }

    public static void startBootWatchdog(Context rawCtx, Bridge bridge) {
        final Context ctx = rawCtx.getApplicationContext();
        cancelBootWatchdog();

        int pendingBuild = getOtaPrefs(ctx).getInt(KEY_PENDING_WEB_BUILD, 0);
        if (pendingBuild <= 0 || bridge == null) return;

        watchdogRunnable = () -> {
            int stillPending = getOtaPrefs(ctx).getInt(KEY_PENDING_WEB_BUILD, 0);
            if (stillPending <= 0) return;

            Log.w(TAG, "OTA bundle " + stillPending + " did not call notifyOtaReady within timeout — rolling back");
            rollbackOtaPrefs(ctx, stillPending);
            String fallbackPath = getCapWebViewPrefs(ctx).getString(WebView.CAP_SERVER_PATH, null);
            if (fallbackPath != null && !fallbackPath.isEmpty() && new File(fallbackPath, "index.html").exists()) {
                bridge.setServerBasePath(fallbackPath);
            } else {
                bridge.setServerAssetPath(Bridge.DEFAULT_WEB_ASSET_DIR);
            }
        };
        mainHandler.postDelayed(watchdogRunnable, OTA_WATCHDOG_TIMEOUT_MS);
    }

    private static void cancelBootWatchdog() {
        if (watchdogRunnable != null) {
            mainHandler.removeCallbacks(watchdogRunnable);
            watchdogRunnable = null;
        }
    }

    private static JSObject buildOtaStateObject(Context ctx) {
        SharedPreferences otaPrefs = getOtaPrefs(ctx);
        SharedPreferences capPrefs = getCapWebViewPrefs(ctx);
        int activeBuild = otaPrefs.getInt(KEY_ACTIVE_WEB_BUILD, 0);
        String activeVer = otaPrefs.getString(KEY_ACTIVE_WEB_VERSION, "");
        int stagedBuild = otaPrefs.getInt(KEY_STAGED_WEB_BUILD, 0);
        String stagedVer = otaPrefs.getString(KEY_STAGED_WEB_VERSION, "");
        int failedBuild = otaPrefs.getInt(KEY_FAILED_WEB_BUILD, 0);
        String serverPath = capPrefs.getString(WebView.CAP_SERVER_PATH, "");

        JSObject obj = new JSObject();
        obj.put("status", otaStatus);
        obj.put("activeWebBuild", activeBuild);
        obj.put("activeWebVersion", activeVer != null ? activeVer : "");
        obj.put("stagedWebBuild", stagedBuild > 0 ? stagedBuild : otaTargetBuild);
        obj.put("stagedWebVersion", (stagedVer != null && !stagedVer.isEmpty()) ? stagedVer : otaTargetVersion);
        obj.put("failedWebBuild", failedBuild);
        obj.put("installedApkVersionCode", getInstalledApkVersionCode(ctx));
        obj.put("hasCustomServerPath", serverPath != null && !serverPath.isEmpty());
        obj.put("error", otaLastError != null ? otaLastError : "");
        return obj;
    }

    private static void emitOtaStatus(Context ctx) {
        AppUpdatePlugin instance = activeInstance;
        if (instance != null) {
            instance.notifyListeners("otaUpdateStatus", buildOtaStateObject(ctx));
        }
    }

    private static void unzipSafely(File zipFile, File destDir) throws Exception {
        deleteRecursive(destDir);
        //noinspection ResultOfMethodCallIgnored
        destDir.mkdirs();
        String canonicalDest = destDir.getCanonicalPath();

        byte[] buffer = new byte[32 * 1024];
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                String normalized = entry.getName().replace('\\', '/');
                while (normalized.startsWith("/")) {
                    normalized = normalized.substring(1);
                }
                if (normalized.isEmpty()) {
                    zis.closeEntry();
                    continue;
                }

                File target = new File(destDir, normalized);
                String canonicalTarget = target.getCanonicalPath();
                if (!canonicalTarget.equals(canonicalDest)
                    && !canonicalTarget.startsWith(canonicalDest + File.separator)) {
                    throw new SecurityException("Blocked unsafe zip entry path: " + normalized);
                }

                if (entry.isDirectory()) {
                    //noinspection ResultOfMethodCallIgnored
                    target.mkdirs();
                } else {
                    File parent = target.getParentFile();
                    if (parent != null && !parent.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        parent.mkdirs();
                    }
                    try (FileOutputStream fos = new FileOutputStream(target)) {
                        int len;
                        while ((len = zis.read(buffer)) != -1) {
                            fos.write(buffer, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    /**
     * Resolves whether index.html sits directly at bundleDir or inside a single dist/ folder.
     */
    private static File resolveBundleWebRoot(File extractedDir) {
        if (new File(extractedDir, "index.html").exists()) {
            return extractedDir;
        }
        File nestedDist = new File(extractedDir, "dist");
        if (new File(nestedDist, "index.html").exists()) {
            return nestedDist;
        }
        return null;
    }

    @PluginMethod
    public void getOtaStatus(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        call.resolve(buildOtaStateObject(ctx));
    }

    @PluginMethod
    public void notifyOtaReady(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        cancelBootWatchdog();

        SharedPreferences otaPrefs = getOtaPrefs(ctx);
        SharedPreferences capPrefs = getCapWebViewPrefs(ctx);
        int stagedBuild = otaPrefs.getInt(KEY_STAGED_WEB_BUILD, 0);
        String stagedVersion = otaPrefs.getString(KEY_STAGED_WEB_VERSION, "");
        int activeBuild = stagedBuild > 0 ? stagedBuild : otaPrefs.getInt(KEY_ACTIVE_WEB_BUILD, 0);
        String activeVersion = (stagedBuild > 0 && stagedVersion != null && !stagedVersion.isEmpty())
            ? stagedVersion
            : otaPrefs.getString(KEY_ACTIVE_WEB_VERSION, "");
        String currentPath = capPrefs.getString(WebView.CAP_SERVER_PATH, "");

        otaPrefs.edit()
            .putInt(KEY_ACTIVE_WEB_BUILD, activeBuild)
            .putString(KEY_ACTIVE_WEB_VERSION, activeVersion != null ? activeVersion : "")
            .putInt(KEY_STAGED_WEB_BUILD, 0)
            .putString(KEY_STAGED_WEB_VERSION, "")
            .putInt(KEY_PENDING_WEB_BUILD, 0)
            .putInt(KEY_PENDING_BOOT_ATTEMPTS, 0)
            .putString(KEY_LAST_GOOD_PATH, currentPath != null ? currentPath : "")
            .putInt(KEY_LAST_GOOD_BUILD, activeBuild)
            .putString(KEY_LAST_GOOD_VERSION, activeVersion != null ? activeVersion : "")
            .apply();

        // Clear in-memory staged flags so UI immediately knows this bundle is already active
        otaStatus = "idle";
        otaTargetBuild = 0;
        otaTargetVersion = "";

        // Clean up older OTA bundle folders, keeping current path only
        File[] children = getOtaRootDir(ctx).listFiles();
        if (children != null) {
            for (File child : children) {
                if (currentPath == null || currentPath.isEmpty() || !currentPath.equals(child.getAbsolutePath())) {
                    deleteRecursive(child);
                }
            }
        }

        call.resolve(buildOtaStateObject(ctx));
    }

    @PluginMethod
    public void startOtaUpdate(PluginCall call) {
        Context rawCtx = getContext();
        if (rawCtx == null) {
            call.reject("Context unavailable");
            return;
        }
        final Context ctx = rawCtx.getApplicationContext();
        final String bundleUrl = call.getString("webBundleUrl", "");
        final int webBuild = call.getInt("webBuild", 0);
        final String webVersion = call.getString("webVersion", "");
        final int minNativeVersionCode = call.getInt("minNativeVersionCode", 0);

        if (bundleUrl == null || !bundleUrl.trim().startsWith("http") || webBuild <= 0) {
            call.reject("Valid webBundleUrl and positive webBuild are required");
            return;
        }

        int installedApkCode = getInstalledApkVersionCode(ctx);
        if (minNativeVersionCode > 0 && installedApkCode > 0 && installedApkCode < minNativeVersionCode) {
            otaStatus = "incompatible";
            otaLastError = "Requires native APK build " + minNativeVersionCode + "+";
            call.resolve(buildOtaStateObject(ctx));
            return;
        }

        SharedPreferences otaPrefs = getOtaPrefs(ctx);
        int activeBuild = otaPrefs.getInt(KEY_ACTIVE_WEB_BUILD, 0);
        int stagedBuild = otaPrefs.getInt(KEY_STAGED_WEB_BUILD, 0);
        int failedBuild = otaPrefs.getInt(KEY_FAILED_WEB_BUILD, 0);
        if (webBuild <= Math.max(activeBuild, stagedBuild) || webBuild == failedBuild) {
            call.resolve(buildOtaStateObject(ctx));
            return;
        }

        File existingFinalDir = new File(getOtaRootDir(ctx), "bundle_" + webBuild);
        File existingRoot = resolveBundleWebRoot(existingFinalDir);
        if (existingRoot != null) {
            otaStatus = "staged";
            otaTargetBuild = webBuild;
            otaTargetVersion = webVersion != null ? webVersion : "";
            call.resolve(buildOtaStateObject(ctx));
            return;
        }

        if (!isOtaDownloading.compareAndSet(false, true)) {
            call.resolve(buildOtaStateObject(ctx));
            return;
        }

        otaStatus = "downloading";
        otaTargetBuild = webBuild;
        otaTargetVersion = webVersion != null ? webVersion : "";
        otaLastError = null;
        emitOtaStatus(ctx);
        call.resolve(buildOtaStateObject(ctx));

        final String cleanUrl = bundleUrl.trim();
        final String safeVersion = webVersion != null ? webVersion : ("build-" + webBuild);

        otaExecutor.execute(() -> {
            HttpURLConnection conn = null;
            File tmpZip = new File(ctx.getCacheDir(), "ota-bundle-" + webBuild + ".zip.tmp");
            File stagingDir = new File(getOtaRootDir(ctx), "staging_" + webBuild);
            File finalDir = new File(getOtaRootDir(ctx), "bundle_" + webBuild);

            try {
                conn = openFollowingRedirects(cleanUrl);
                String contentType = conn.getContentType();
                if (contentType != null && contentType.toLowerCase().contains("text/html")) {
                    throw new IllegalStateException("OTA bundle URL returned HTML instead of a zip archive");
                }

                byte[] buffer = new byte[32 * 1024];
                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream out = new FileOutputStream(tmpZip)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                    }
                    out.flush();
                }

                unzipSafely(tmpZip, stagingDir);
                File webRoot = resolveBundleWebRoot(stagingDir);
                if (webRoot == null) {
                    throw new IllegalStateException("OTA zip is missing index.html");
                }

                deleteRecursive(finalDir);
                if (webRoot.equals(stagingDir)) {
                    if (!stagingDir.renameTo(finalDir)) {
                        throw new IllegalStateException("Could not finalize extracted OTA bundle");
                    }
                } else {
                    if (!webRoot.renameTo(finalDir)) {
                        throw new IllegalStateException("Could not move nested dist folder");
                    }
                    deleteRecursive(stagingDir);
                }

                // Stage in CapWebViewSettings so next cold launch or applyStagedOtaNow() loads it.
                // Keep KEY_ACTIVE_WEB_* untouched until the WebView actually switches to it!
                getCapWebViewPrefs(ctx)
                    .edit()
                    .putString(WebView.CAP_SERVER_PATH, finalDir.getAbsolutePath())
                    .apply();

                getOtaPrefs(ctx)
                    .edit()
                    .putInt(KEY_STAGED_WEB_BUILD, webBuild)
                    .putString(KEY_STAGED_WEB_VERSION, safeVersion)
                    .putInt(KEY_PENDING_WEB_BUILD, webBuild)
                    .putInt(KEY_PENDING_BOOT_ATTEMPTS, 0)
                    .apply();

                otaStatus = "staged";
                otaTargetBuild = webBuild;
                otaTargetVersion = safeVersion;
                otaLastError = null;
                Log.d(TAG, "Staged OTA web bundle " + safeVersion + " (" + webBuild + ") at " + finalDir.getAbsolutePath());
                emitOtaStatus(ctx);
            } catch (Exception ex) {
                deleteRecursive(stagingDir);
                Log.w(TAG, "OTA bundle download failed: " + ex.getMessage(), ex);
                otaStatus = "error";
                otaLastError = ex.getMessage() != null ? ex.getMessage() : "OTA download failed";
                emitOtaStatus(ctx);
            } finally {
                //noinspection ResultOfMethodCallIgnored
                tmpZip.delete();
                if (conn != null) conn.disconnect();
                isOtaDownloading.set(false);
            }
        });
    }

    @PluginMethod
    public void applyStagedOtaNow(PluginCall call) {
        Context ctx = getContext();
        Bridge bridgeRef = getBridge();
        if (ctx == null || bridgeRef == null) {
            call.reject("Bridge unavailable");
            return;
        }
        String stagedPath = getCapWebViewPrefs(ctx).getString(WebView.CAP_SERVER_PATH, "");
        if (stagedPath == null || stagedPath.isEmpty() || !new File(stagedPath, "index.html").exists()) {
            call.reject("No staged OTA bundle found");
            return;
        }

        SharedPreferences otaPrefs = getOtaPrefs(ctx);
        int stagedBuild = otaPrefs.getInt(KEY_STAGED_WEB_BUILD, 0);
        String stagedVer = otaPrefs.getString(KEY_STAGED_WEB_VERSION, "");
        if (stagedBuild > 0) {
            otaPrefs.edit()
                .putInt(KEY_ACTIVE_WEB_BUILD, stagedBuild)
                .putString(KEY_ACTIVE_WEB_VERSION, stagedVer != null ? stagedVer : "")
                .putInt(KEY_STAGED_WEB_BUILD, 0)
                .putString(KEY_STAGED_WEB_VERSION, "")
                .apply();
        }
        otaStatus = "idle";
        otaTargetBuild = 0;
        otaTargetVersion = "";

        startBootWatchdog(ctx, bridgeRef);
        mainHandler.post(() -> bridgeRef.setServerBasePath(stagedPath));
        call.resolve();
    }

    // =========================================================================
    // Native APK Downloader & Installer (for Native Android / Gradle changes)
    // =========================================================================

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
            conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,application/zip,*/*");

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
        throw new IllegalStateException("Too many redirects while downloading file");
    }

    @PluginMethod
    public void getDownloadStatus(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject());
            return;
        }
        int requestedVersionCode = call.getInt("versionCode", 0);
        int installedCode = getInstalledApkVersionCode(ctx);

        if (!isDownloading.get() && requestedVersionCode > 0 && installedCode >= requestedVersionCode) {
            cleanupOldApks(ctx, null);
            currentStatus = "idle";
            currentVersionCode = 0;
            currentVersionName = "";
            progressPercent = 0;
            bytesDownloaded = 0L;
            totalBytes = 0L;
            downloadedFilePath = null;
            lastErrorMessage = null;
        } else if (!isDownloading.get() && requestedVersionCode > 0) {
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
        if (BuildConfig.IS_PLAY_STORE) {
            try {
                Intent marketIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("market://details?id=" + rawCtx.getPackageName())
                );
                marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                rawCtx.startActivity(marketIntent);
            } catch (Exception ignored) {
                Intent webIntent = new Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + rawCtx.getPackageName())
                );
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                rawCtx.startActivity(webIntent);
            }
            call.resolve(buildStateObject(rawCtx.getApplicationContext()));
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

        int installedCode = getInstalledApkVersionCode(ctx);
        if (versionCode > 0 && installedCode >= versionCode) {
            cleanupOldApks(ctx, null);
            currentStatus = "idle";
            currentVersionCode = 0;
            currentVersionName = "";
            progressPercent = 0;
            bytesDownloaded = 0L;
            totalBytes = 0L;
            downloadedFilePath = null;
            lastErrorMessage = null;
            call.resolve(buildStateObject(ctx));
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
        if (BuildConfig.IS_PLAY_STORE) {
            JSObject res = new JSObject();
            res.put("started", false);
            res.put("needsPermission", false);
            res.put("error", "Updates are managed through Google Play.");
            call.resolve(res);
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
