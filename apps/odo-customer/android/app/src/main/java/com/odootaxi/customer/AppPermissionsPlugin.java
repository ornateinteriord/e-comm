package com.odootaxi.customer;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "AppPermissions",
    permissions = {
        @Permission(
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            },
            alias = "location"
        ),
        @Permission(strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }, alias = "backgroundLocation"),
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notifications"),
        @Permission(strings = { Manifest.permission.CAMERA }, alias = "camera"),
        @Permission(
            strings = { Manifest.permission.READ_MEDIA_IMAGES },
            alias = "mediaImages"
        ),
        @Permission(
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE },
            alias = "legacyStorage"
        )
    }
)
public class AppPermissionsPlugin extends Plugin {
    private boolean isGranted(Context ctx, String perm) {
        return ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED;
    }

    private JSObject buildReport(Context ctx) {
        boolean gps =
            isGranted(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ||
            isGranted(ctx, Manifest.permission.ACCESS_COARSE_LOCATION);
        boolean bgLocation =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
            isGranted(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION);
        boolean notifications =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            isGranted(ctx, Manifest.permission.POST_NOTIFICATIONS);
        boolean camera = isGranted(ctx, Manifest.permission.CAMERA);
        boolean files =
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? isGranted(ctx, Manifest.permission.READ_MEDIA_IMAGES)
                : isGranted(ctx, Manifest.permission.READ_EXTERNAL_STORAGE);

        boolean gpsHardwareOn = false;
        LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
        if (lm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                gpsHardwareOn = lm.isLocationEnabled();
            } else {
                gpsHardwareOn =
                    lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                    lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
            }
        }

        boolean batteryOk = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                batteryOk = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
            }
        }

        JSObject obj = new JSObject();
        obj.put("gps", gps ? "granted" : "denied");
        obj.put("gpsEnabled", gpsHardwareOn);
        obj.put("backgroundLocation", bgLocation ? "granted" : "denied");
        obj.put("notifications", notifications ? "granted" : "denied");
        obj.put("backgroundRun", batteryOk ? "granted" : "denied");
        obj.put("camera", camera ? "granted" : "denied");
        obj.put("files", files ? "granted" : "denied");
        return obj;
    }

    @PluginMethod
    public void checkAllPermissions(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        call.resolve(buildReport(ctx));
    }

    @PluginMethod
    public void requestLocationPermission(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (
            isGranted(ctx, Manifest.permission.ACCESS_FINE_LOCATION) ||
            isGranted(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
        ) {
            call.resolve(buildReport(ctx));
            return;
        }
        requestPermissionForAlias("location", call, "permissionsCallback");
    }

    @PluginMethod
    public void requestBackgroundLocation(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
            isGranted(ctx, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        ) {
            call.resolve(buildReport(ctx));
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            openAppSettingsInternal(ctx);
            call.resolve(buildReport(ctx));
            return;
        }
        requestPermissionForAlias("backgroundLocation", call, "permissionsCallback");
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            getPermissionState("notifications") == PermissionState.GRANTED
        ) {
            call.resolve(buildReport(ctx));
            return;
        }
        requestPermissionForAlias("notifications", call, "permissionsCallback");
    }

    @PluginMethod
    public void requestBatteryOptimization(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) {
                    Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                }
            } catch (Exception ignored) {
                openAppSettingsInternal(ctx);
            }
        }
        call.resolve(buildReport(ctx));
    }

    @PluginMethod
    public void requestMediaPermissions(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(
                new String[] { "camera", "mediaImages" },
                call,
                "permissionsCallback"
            );
        } else {
            requestPermissionForAliases(
                new String[] { "camera", "legacyStorage" },
                call,
                "permissionsCallback"
            );
        }
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        Context ctx = getContext();
        call.resolve(ctx != null ? buildReport(ctx) : new JSObject());
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS));
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) openAppSettingsInternal(ctx);
        call.resolve();
    }

    private void openAppSettingsInternal(Context ctx) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", ctx.getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception ignored) {
        }
    }
}
