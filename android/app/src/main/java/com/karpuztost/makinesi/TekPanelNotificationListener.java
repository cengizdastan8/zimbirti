package com.karpuztost.makinesi;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.ActivityOptions;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

public class TekPanelNotificationListener extends NotificationListenerService {
    private static final String TAG = "TekPanelListener";
    private static volatile TekPanelNotificationListener activeInstance;

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        activeInstance = this;
        Log.d(TAG, "connected");

        StatusBarNotification[] activeNotifications = getActiveNotifications();
        if (activeNotifications == null) {
            return;
        }

        for (StatusBarNotification activeNotification : activeNotifications) {
            processNotification(activeNotification);
        }
    }

    @Override
    public void onListenerDisconnected() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.onListenerDisconnected();
    }

    public static OpenResult openOriginalNotification(
            Context context,
            String notificationKey,
            String sourcePackage,
            String senderName,
            String messageText
    ) {
        TekPanelNotificationListener listener = activeInstance;
        if (listener != null) {
            OpenResult result = listener.openActiveNotification(
                    notificationKey,
                    sourcePackage,
                    senderName,
                    messageText
            );
            if (result.opened) {
                return result;
            }
        }

        String safePackage = safeStatic(sourcePackage);
        if (!safePackage.isEmpty()) {
            try {
                Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(safePackage);
                if (launchIntent != null) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(launchIntent);
                    return new OpenResult(true, false, "package_fallback");
                }
            } catch (Exception exception) {
                Log.w(TAG, "package fallback failed package=" + safePackage, exception);
            }
        }
        return new OpenResult(false, false, "notification_unavailable");
    }

    private OpenResult openActiveNotification(
            String notificationKey,
            String sourcePackage,
            String senderName,
            String messageText
    ) {
        StatusBarNotification[] activeNotifications;
        try {
            activeNotifications = getActiveNotifications();
        } catch (Exception exception) {
            return new OpenResult(false, false, "listener_unavailable");
        }
        if (activeNotifications == null) {
            return new OpenResult(false, false, "notification_unavailable");
        }

        StatusBarNotification bestMatch = null;
        int bestScore = 0;
        for (StatusBarNotification candidate : activeNotifications) {
            if (candidate == null || candidate.getNotification() == null) {
                continue;
            }
            if (!safeStatic(sourcePackage).isEmpty() && !safeStatic(sourcePackage).equals(candidate.getPackageName())) {
                continue;
            }
            int score = matchScore(candidate, notificationKey, senderName, messageText);
            if (score > bestScore) {
                bestScore = score;
                bestMatch = candidate;
            }
        }

        if (bestMatch == null || bestScore <= 0) {
            return new OpenResult(false, false, "notification_unavailable");
        }
        PendingIntent contentIntent = bestMatch.getNotification().contentIntent;
        if (contentIntent == null) {
            return new OpenResult(false, false, "content_intent_missing");
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                ActivityOptions options = ActivityOptions.makeBasic();
                if (Build.VERSION.SDK_INT >= 36) {
                    options.setPendingIntentBackgroundActivityStartMode(
                            ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOW_IF_VISIBLE
                    );
                } else {
                    options.setPendingIntentBackgroundActivityStartMode(
                            ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
                    );
                }
                contentIntent.send(this, 0, null, null, null, null, options.toBundle());
            } else {
                contentIntent.send();
            }
            return new OpenResult(true, true, "content_intent");
        } catch (PendingIntent.CanceledException exception) {
            Log.w(TAG, "content intent canceled key=" + bestMatch.getKey(), exception);
            return new OpenResult(false, false, "content_intent_canceled");
        }
    }

    private int matchScore(StatusBarNotification candidate, String notificationKey, String senderName, String messageText) {
        if (!safeStatic(notificationKey).isEmpty() && safeStatic(notificationKey).equals(candidate.getKey())) {
            return 100;
        }
        Bundle extras = candidate.getNotification().extras;
        if (extras == null) {
            return 0;
        }
        String title = charSequenceToString(extras.getCharSequence(Notification.EXTRA_TITLE));
        String text = firstNonEmpty(
                charSequenceToString(extras.getCharSequence(Notification.EXTRA_BIG_TEXT)),
                textLinesToString(extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)),
                charSequenceToString(extras.getCharSequence(Notification.EXTRA_TEXT))
        );
        int score = 0;
        if (!safeStatic(senderName).isEmpty() && normalized(title).contains(normalized(senderName))) {
            score += 20;
        }
        if (!safeStatic(messageText).isEmpty() &&
                (normalized(text).contains(normalized(messageText)) || normalized(messageText).contains(normalized(text)))) {
            score += 10;
        }
        return score;
    }

    private static String normalized(String value) {
        return safeStatic(value).trim().toLowerCase(java.util.Locale.ROOT);
    }

    private static String safeStatic(String value) {
        return value == null ? "" : value;
    }

    public static final class OpenResult {
        public final boolean opened;
        public final boolean exact;
        public final String reason;

        OpenResult(boolean opened, boolean exact, String reason) {
            this.opened = opened;
            this.exact = exact;
            this.reason = reason;
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        processNotification(sbn);
    }

    private void processNotification(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) {
            return;
        }

        String packageName = sbn.getPackageName();
        Notification notification = sbn.getNotification();
        Bundle extras = notification.extras;
        if (extras == null) {
            TekPanelCaptureStore.recordRejected(this, packageName, "", "", "Bildirim verisi bos");
            return;
        }

        String title = charSequenceToString(extras.getCharSequence(Notification.EXTRA_TITLE));
        String text = charSequenceToString(extras.getCharSequence(Notification.EXTRA_TEXT));
        String bigText = charSequenceToString(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        String textLines = textLinesToString(extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES));
        String messageText = firstNonEmpty(bigText, textLines, text);

        TekPanelCaptureStore.recordSeen(this, packageName, title, messageText);

        if (title.trim().isEmpty() && messageText.trim().isEmpty()) {
            TekPanelCaptureStore.recordRejected(this, packageName, title, messageText, "Baslik ve metin bos");
            Log.d(TAG, "rejected empty package=" + packageName);
            return;
        }

        if (isLowSignalNotification(title, messageText)) {
            TekPanelCaptureStore.recordRejected(this, packageName, title, messageText, "Mesaj metni teknik veya anlamsiz");
            Log.d(TAG, "rejected low signal package=" + packageName + " title=" + title);
            return;
        }

        // Icerikli bir bildirim geldi: uygulamayi kanal listesine dusur ki
        // kullanici isterse acabilsin. Bilinen kanallar zaten listede.
        TekPanelChannelStore.recordDiscoveredPackage(
            this,
            packageName,
            TekPanelChannelStore.resolveAppLabel(this, packageName)
        );

        String sourceApp = TekPanelChannelStore.sourceAppForPackage(packageName);

        if (!TekPanelChannelStore.isPackageAllowed(this, packageName)) {
            TekPanelCaptureStore.recordRejected(this, packageName, title, messageText, "Kanal kullanici tarafindan kapali");
            Log.d(TAG, "rejected disabled channel package=" + packageName);
            return;
        }

        String fingerprint = notificationFingerprint(sbn, title, messageText);
        if (TekPanelCaptureStore.hasFingerprint(this, fingerprint)) {
            TekPanelCaptureStore.recordRejected(this, packageName, title, messageText, "Duplicate bildirim");
            Log.d(TAG, "rejected duplicate package=" + packageName);
            return;
        }
        TekPanelCaptureStore.rememberFingerprint(this, fingerprint);

        TekPanelCaptureStore.add(
                this,
                sourceApp,
                packageName,
                title.trim().isEmpty() ? "Yakalanan mesaj" : title,
                messageText,
                java.time.Instant.ofEpochMilli(sbn.getPostTime()).toString(),
                "notification",
                sbn.getKey()
        );
        Log.d(TAG, "accepted package=" + packageName + " title=" + title);
    }

    private boolean isLowSignalNotification(String title, String text) {
        String normalized = (safe(title) + " " + safe(text)).trim().toLowerCase();
        if (normalized.isEmpty()) {
            return true;
        }

        String[] blockedFragments = new String[] {
                "checking for new messages",
                "whatsapp web is currently active",
                "backup in progress",
                "syncing",
                "running in the background",
                "bildirim yok",
                "yeni mesajlar kontrol ediliyor",
                "yedekleniyor",
                "senkronize ediliyor",
                "mesaj bekleniyor",
                "bu biraz zaman alabilir",
                "aranıyor",
                "araniyor",
                "cevapsız sesli arama",
                "cevapsiz sesli arama",
                "missed voice call",
                "incoming voice call",
                "calling"
        };

        for (String fragment : blockedFragments) {
            if (normalized.contains(fragment)) {
                return true;
            }
        }
        return false;
    }

    private String notificationFingerprint(StatusBarNotification sbn, String title, String text) {
        String key = sbn.getKey();
        if (key != null && !key.trim().isEmpty()) {
            return safe(sbn.getPackageName()) + "|" + key + "|" + safe(title) + "|" + safe(text);
        }

        return safe(sbn.getPackageName()) + "|" + safe(title) + "|" + safe(text) + "|" + sbn.getPostTime();
    }

    private String textLinesToString(CharSequence[] lines) {
        if (lines == null || lines.length == 0) {
            return "";
        }

        StringBuilder builder = new StringBuilder();
        for (CharSequence line : lines) {
            String text = charSequenceToString(line);
            if (text.isEmpty()) {
                continue;
            }
            if (builder.length() > 0) {
                builder.append("\n");
            }
            builder.append(text);
        }
        return builder.toString();
    }

    private String firstNonEmpty(String... values) {
        for (String value : values) {
            if (!safe(value).trim().isEmpty()) {
                return value;
            }
        }
        return "";
    }

    private String charSequenceToString(CharSequence value) {
        return value == null ? "" : value.toString();
    }

    private String safe(String value) {
        return value == null ? "" : value;
    }
}
