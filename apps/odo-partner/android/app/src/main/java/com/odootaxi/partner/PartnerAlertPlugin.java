package com.odootaxi.partner;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PartnerAlert")
public class PartnerAlertPlugin extends Plugin {
    private static final String CHANNEL_ID = "odo_partner_ride_alert_v1";
    private static final int NOTIFICATION_ID = 43001;
    private static final long DEFAULT_RING_MS = 30_000L;

    private static final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static MediaPlayer mediaPlayer;
    private static Ringtone fallbackRingtone;
    private static PowerManager.WakeLock wakeLock;
    private static AudioFocusRequest audioFocusRequest;
    private static Runnable autoStopRunnable;
    private static String activeAssignmentId;
    private static String lastError = "";

    private static boolean isAudioPlaying() {
        try {
            if (mediaPlayer != null && mediaPlayer.isPlaying()) return true;
            if (fallbackRingtone != null && fallbackRingtone.isPlaying()) return true;
        } catch (Exception ignored) {
        }
        return false;
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Incoming ODOO Taxi Rides",
            NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Loud incoming ride alert bell & full-screen takeover");
        ch.enableVibration(true);
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        Uri soundUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.alrm_bell);
        ch.setSound(
            soundUri,
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        nm.createNotificationChannel(ch);
    }

    private static Vibrator resolveVibrator(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    private static void startVibration(Context ctx) {
        try {
            Vibrator vib = resolveVibrator(ctx);
            if (vib == null || !vib.hasVibrator()) return;
            long[] pattern = new long[] { 0, 650, 350, 650, 350 };
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createWaveform(pattern, 0));
            } else {
                vib.vibrate(pattern, 0);
            }
        } catch (Exception ignored) {
        }
    }

    private static void stopAudioAndVibration(Context ctx) {
        if (autoStopRunnable != null) {
            mainHandler.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        try {
            if (mediaPlayer != null) {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.reset();
                mediaPlayer.release();
                mediaPlayer = null;
            }
        } catch (Exception ignored) {
            mediaPlayer = null;
        }
        try {
            if (fallbackRingtone != null) {
                fallbackRingtone.stop();
                fallbackRingtone = null;
            }
        } catch (Exception ignored) {
            fallbackRingtone = null;
        }
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                am.abandonAudioFocusRequest(audioFocusRequest);
                audioFocusRequest = null;
            }
        } catch (Exception ignored) {
        }
        try {
            Vibrator vib = resolveVibrator(ctx);
            if (vib != null) vib.cancel();
        } catch (Exception ignored) {
        }
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
            wakeLock = null;
        } catch (Exception ignored) {
        }
    }

    private static void postNotification(
        Context ctx,
        String orderNumber,
        String pickupName,
        String pickupCity,
        String payoutText
    ) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return;
        }
        try {
            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent fullPi = PendingIntent.getActivity(
                ctx,
                NOTIFICATION_ID,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            String title = "New Ride Request #" + orderNumber + (payoutText.isEmpty() ? "" : " · " + payoutText);
            String body = "Pickup: " + pickupName + (pickupCity.isEmpty() ? "" : " (" + pickupCity + ")");

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true);

            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
        }
    }

    private static void startNativeRing(
        Context ctx,
        String assignmentId,
        String orderNumber,
        String pickupName,
        String pickupCity,
        String payoutText,
        long durationMs
    ) {
        final Context appCtx = ctx.getApplicationContext();
        final long effectiveMs = Math.max(5_000L, Math.min(60_000L, durationMs > 0 ? durationMs : DEFAULT_RING_MS));

        mainHandler.post(() -> {
            if (assignmentId != null && !assignmentId.isEmpty() && assignmentId.equals(activeAssignmentId) && isAudioPlaying()) {
                return;
            }
            stopAudioAndVibration(appCtx);
            activeAssignmentId = assignmentId;
            lastError = "";

            ensureChannel(appCtx);
            postNotification(appCtx, orderNumber, pickupName, pickupCity, payoutText);

            try {
                PowerManager pm = (PowerManager) appCtx.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "odotaxi:RideAlertWake");
                    wakeLock.setReferenceCounted(false);
                    wakeLock.acquire(effectiveMs + 3000L);
                }
            } catch (Exception ignored) {
            }

            try {
                AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
                if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        )
                        .build();
                    am.requestAudioFocus(audioFocusRequest);
                }
            } catch (Exception ignored) {
            }

            boolean started = false;
            try {
                AssetFileDescriptor afd = appCtx.getResources().openRawResourceFd(R.raw.alrm_bell);
                if (afd != null) {
                    MediaPlayer mp = new MediaPlayer();
                    mp.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                    mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                    mp.setLooping(true);
                    mp.setVolume(1.0f, 1.0f);
                    mp.prepare();
                    mp.start();
                    mediaPlayer = mp;
                    started = true;
                }
            } catch (Exception ex) {
                lastError = ex.getMessage() != null ? ex.getMessage() : "MediaPlayer failed";
            }

            if (!started) {
                try {
                    Uri fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                    if (fallbackUri == null) fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                    if (fallbackUri == null) fallbackUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                    if (fallbackUri != null) {
                        Ringtone rt = RingtoneManager.getRingtone(appCtx, fallbackUri);
                        if (rt != null) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) rt.setLooping(true);
                            rt.play();
                            fallbackRingtone = rt;
                        }
                    }
                } catch (Exception ex) {
                    lastError = ex.getMessage() != null ? ex.getMessage() : "Fallback ringtone failed";
                }
            }

            startVibration(appCtx);

            autoStopRunnable = () -> {
                activeAssignmentId = null;
                stopAudioAndVibration(appCtx);
            };
            mainHandler.postDelayed(autoStopRunnable, effectiveMs);
        });
    }

    @PluginMethod
    public void startRinging(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject res = new JSObject();
            res.put("playingAudio", false);
            res.put("error", "Context unavailable");
            call.resolve(res);
            return;
        }
        startNativeRing(
            ctx,
            call.getString("assignmentId", ""),
            call.getString("orderNumber", ""),
            call.getString("pickupName", "Passenger Pickup"),
            call.getString("pickupCity", ""),
            call.getString("payoutText", ""),
            call.getInt("durationMs", (int) DEFAULT_RING_MS)
        );
        mainHandler.postDelayed(() -> {
            JSObject res = new JSObject();
            res.put("playingAudio", isAudioPlaying());
            res.put("error", lastError != null ? lastError : "");
            call.resolve(res);
        }, 120L);
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            final Context appCtx = ctx.getApplicationContext();
            mainHandler.post(() -> {
                activeAssignmentId = null;
                stopAudioAndVibration(appCtx);
                try {
                    NotificationManagerCompat.from(appCtx).cancel(NOTIFICATION_ID);
                } catch (Exception ignored) {
                }
            });
        }
        call.resolve();
    }
}
