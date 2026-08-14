package com.karpuztost.makinesi;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import com.getcapacitor.JSArray;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.util.Base64;
import androidx.palette.graphics.Palette;
import java.io.ByteArrayOutputStream;
import java.util.Locale;

public final class TekPanelChannelStore {
    private static final String PREFS_NAME = "tekpanel_channel_store";
    private static final String KEY_ENABLED_PACKAGES = "enabled_packages";
    private static final String KEY_DISCOVERED = "discovered_packages_v2";
    private static final String KEY_ACCENT_COLORS = "accent_colors_v1";

    // Bilinen mesajlasma uygulamalari: ozel kaynak temasi alir ve varsayilan acik gelir.
    private static final Channel[] KNOWN_CHANNELS = new Channel[] {
        new Channel("WhatsApp", "WhatsApp", "com.whatsapp"),
        new Channel("WhatsApp Business", "WhatsApp", "com.whatsapp.w4b"),
        new Channel("Instagram", "Instagram", "com.instagram.android"),
        new Channel("TikTok", "TikTok", "com.zhiliaoapp.musically"),
        new Channel("TikTok", "TikTok", "com.ss.android.ugc.trill"),
        new Channel("X / Twitter", "X / Twitter", "com.twitter.android"),
        new Channel("X", "X / Twitter", "com.x.android"),
        new Channel("Messenger", "Facebook", "com.facebook.orca"),
        new Channel("Facebook", "Facebook", "com.facebook.katana"),
        new Channel("Facebook Pages", "Facebook", "com.facebook.pages.app"),
        new Channel("Google Mesajlar", "SMS", "com.google.android.apps.messaging"),
        new Channel("Samsung Mesajlar", "SMS", "com.samsung.android.messaging"),
        new Channel("Android SMS", "SMS", "com.android.mms"),
        new Channel("MIUI SMS", "SMS", "com.miui.mms")
    };

    private TekPanelChannelStore() {}

    public static synchronized boolean isPackageAllowed(Context context, String packageName) {
        String safePackage = safe(packageName);
        if (safePackage.isEmpty()) {
            return false;
        }
        return enabledPackages(context).contains(safePackage);
    }

    public static synchronized String sourceAppForPackage(String packageName) {
        String safePackage = safe(packageName);
        for (Channel channel : KNOWN_CHANNELS) {
            if (channel.packageName.equals(safePackage)) {
                return channel.sourceApp;
            }
        }
        // Bilinmeyen uygulamalar genel "Diger" kaynagi olarak gosterilir.
        return safePackage.isEmpty() ? "" : "Diger";
    }

    // Icerikli bildirim gonderen her uygulamayi kanal listesine dusurur.
    public static synchronized void recordDiscoveredPackage(
        Context context,
        String packageName,
        String label
    ) {
        String pkg = safe(packageName);
        if (pkg.isEmpty() || pkg.equals(context.getPackageName()) || isKnownPackage(pkg)) {
            return;
        }

        JSONObject discovered = readDiscovered(context);
        if (discovered.has(pkg)) {
            return;
        }

        try {
            String resolved = (label == null || label.trim().isEmpty())
                ? prettyName(pkg)
                : label.trim();
            discovered.put(pkg, resolved);
            prefs(context).edit().putString(KEY_DISCOVERED, discovered.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    public static String resolveAppLabel(Context context, String packageName) {
        String pkg = safe(packageName);
        if (pkg.isEmpty()) {
            return "Uygulama";
        }
        try {
            PackageManager packageManager = context.getPackageManager();
            ApplicationInfo info = packageManager.getApplicationInfo(pkg, 0);
            CharSequence label = packageManager.getApplicationLabel(info);
            if (label != null && label.length() > 0) {
                return label.toString();
            }
        } catch (Exception ignored) {
        }
        return prettyName(pkg);
    }

    public static synchronized JSONArray readChannels(Context context) {
        Set<String> enabled = enabledPackages(context);
        JSONArray channels = new JSONArray();
        PackageManager packageManager = context.getPackageManager();
        Set<String> seen = new HashSet<>();
        JSONObject accentColors = readAccentColors(context);

        // Once bilinen, kurulu kanallar.
        for (Channel channel : KNOWN_CHANNELS) {
            if (seen.contains(channel.packageName) || !isInstalled(packageManager, channel.packageName)) {
                continue;
            }
            seen.add(channel.packageName);
            putChannel(context, channels, channel.label, channel.sourceApp, channel.packageName,
                enabled.contains(channel.packageName), accentColors);
        }

        // Sonra bildirim gondermis bilinmeyen uygulamalar.
        JSONObject discovered = readDiscovered(context);
        Iterator<String> keys = discovered.keys();
        while (keys.hasNext()) {
            String pkg = keys.next();
            if (seen.contains(pkg) || !isInstalled(packageManager, pkg)) {
                continue;
            }
            seen.add(pkg);
            String label = discovered.optString(pkg, prettyName(pkg));
            putChannel(context, channels, label, "Diger", pkg, enabled.contains(pkg), accentColors);
        }

        prefs(context).edit().putString(KEY_ACCENT_COLORS, accentColors.toString()).apply();
        return channels;
    }

    public static synchronized JSONArray scanInstalledChannels(Context context) {
        PackageManager packageManager = context.getPackageManager();
        Set<String> launcherPackages = launcherPackages(packageManager);
        List<ApplicationInfo> apps;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            apps = packageManager.getInstalledApplications(
                PackageManager.ApplicationInfoFlags.of(PackageManager.MATCH_ALL)
            );
        } else {
            apps = packageManager.getInstalledApplications(PackageManager.MATCH_ALL);
        }

        apps = new ArrayList<>(apps);
        apps.sort(Comparator.comparing(
            app -> applicationLabel(packageManager, app),
            String.CASE_INSENSITIVE_ORDER
        ));

        JSONObject discovered = readDiscovered(context);
        for (ApplicationInfo app : apps) {
            if (app == null || !isSelectableApplication(app, launcherPackages)) {
                continue;
            }

            String packageName = safe(app.packageName);
            if (packageName.isEmpty()
                    || packageName.equals(context.getPackageName())
                    || isKnownPackage(packageName)
                    || discovered.has(packageName)) {
                continue;
            }

            try {
                discovered.put(packageName, applicationLabel(packageManager, app));
            } catch (JSONException ignored) {
            }
        }

        prefs(context).edit().putString(KEY_DISCOVERED, discovered.toString()).apply();
        return readChannels(context);
    }

    private static Set<String> launcherPackages(PackageManager packageManager) {
        Intent launcherIntent = new Intent(Intent.ACTION_MAIN);
        launcherIntent.addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> launchers = packageManager.queryIntentActivities(launcherIntent, 0);
        Set<String> packages = new HashSet<>();
        for (ResolveInfo launcher : launchers) {
            if (launcher != null && launcher.activityInfo != null) {
                packages.add(safe(launcher.activityInfo.packageName));
            }
        }
        return packages;
    }

    private static boolean isSelectableApplication(
        ApplicationInfo app,
        Set<String> launcherPackages
    ) {
        boolean systemApp = (app.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
        boolean updatedSystemApp = (app.flags & ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0;
        return !systemApp || updatedSystemApp || launcherPackages.contains(app.packageName);
    }

    private static String applicationLabel(PackageManager packageManager, ApplicationInfo app) {
        CharSequence label = app.loadLabel(packageManager);
        return label == null || label.length() == 0
            ? prettyName(app.packageName)
            : label.toString();
    }

    public static synchronized JSONArray saveEnabledPackages(Context context, JSArray packages) {
        JSONArray next = new JSONArray();
        if (packages != null) {
            for (int index = 0; index < packages.length(); index++) {
                String packageName = packages.optString(index, "");
                if (!safe(packageName).isEmpty()) {
                    next.put(packageName);
                }
            }
        }

        prefs(context).edit().putString(KEY_ENABLED_PACKAGES, next.toString()).apply();
        return readChannels(context);
    }

    public static synchronized JSONArray defaultEnabledPackages() {
        // Yalnizca bilinen kanallar varsayilan acik gelir; bilinmeyenleri kullanici acar.
        JSONArray packages = new JSONArray();
        for (Channel channel : KNOWN_CHANNELS) {
            packages.put(channel.packageName);
        }
        return packages;
    }

    private static void putChannel(
        Context context,
        JSONArray channels,
        String label,
        String sourceApp,
        String packageName,
        boolean enabled,
        JSONObject accentColors
    ) {
        JSONObject item = new JSONObject();
        try {
            item.put("label", label);
            item.put("sourceApp", sourceApp);
            item.put("packageName", packageName);
            item.put("installed", true);
            item.put("enabled", enabled);

            AppVisual visual = getAppVisual(context, packageName, enabled, accentColors);
            if (visual.iconBase64 != null) {
                item.put("iconBase64", visual.iconBase64);
            }
            if (visual.accentColor != null) {
                item.put("accentColor", visual.accentColor);
            }

            channels.put(item);
        } catch (JSONException ignored) {
        }
    }

    private static AppVisual getAppVisual(
        Context context,
        String packageName,
        boolean enabled,
        JSONObject accentColors
    ) {
        try {
            PackageManager pm = context.getPackageManager();
            Drawable icon = pm.getApplicationIcon(packageName);
            Bitmap bitmap;

            if (icon instanceof BitmapDrawable) {
                bitmap = ((BitmapDrawable) icon).getBitmap();
            } else {
                int width = Math.max(icon.getIntrinsicWidth(), 1);
                int height = Math.max(icon.getIntrinsicHeight(), 1);
                if (width > 128) width = 128;
                if (height > 128) height = 128;

                bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                icon.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
                icon.draw(canvas);
            }

            if (bitmap != null) {
                if (bitmap.getWidth() > 128 || bitmap.getHeight() > 128) {
                    bitmap = Bitmap.createScaledBitmap(bitmap, 128, 128, true);
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, baos);
                byte[] b = baos.toByteArray();
                String iconBase64 = Base64.encodeToString(b, Base64.NO_WRAP);
                String accentColor = accentColors.optString(packageName, "");
                if (!isHexColor(accentColor) && enabled) {
                    accentColor = extractAccentColor(bitmap);
                    accentColors.put(packageName, accentColor);
                }
                return new AppVisual(
                    iconBase64,
                    isHexColor(accentColor) ? accentColor : null
                );
            }
        } catch (Exception ignored) {
        }
        return new AppVisual(null, null);
    }

    private static String extractAccentColor(Bitmap bitmap) {
        int missing = Integer.MIN_VALUE;
        Palette palette = Palette.from(bitmap).maximumColorCount(16).generate();
        int color = palette.getVibrantColor(missing);
        if (color == missing) {
            color = palette.getDarkVibrantColor(missing);
        }
        if (color == missing) {
            color = palette.getDominantColor(Color.rgb(148, 163, 184));
        }

        float[] hsv = new float[3];
        Color.colorToHSV(color, hsv);
        if (hsv[2] < 0.55f) {
            hsv[2] = 0.65f;
            color = Color.HSVToColor(hsv);
        }
        return String.format(Locale.US, "#%06X", color & 0xFFFFFF);
    }

    private static boolean isHexColor(String value) {
        return value != null && value.matches("^#[0-9A-Fa-f]{6}$");
    }

    private static boolean isKnownPackage(String packageName) {
        for (Channel channel : KNOWN_CHANNELS) {
            if (channel.packageName.equals(packageName)) {
                return true;
            }
        }
        return false;
    }

    private static JSONObject readDiscovered(Context context) {
        String raw = prefs(context).getString(KEY_DISCOVERED, "");
        if (raw == null || raw.trim().isEmpty()) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static JSONObject readAccentColors(Context context) {
        String raw = prefs(context).getString(KEY_ACCENT_COLORS, "");
        if (raw == null || raw.trim().isEmpty()) {
            return new JSONObject();
        }
        try {
            return new JSONObject(raw);
        } catch (JSONException ignored) {
            return new JSONObject();
        }
    }

    private static Set<String> enabledPackages(Context context) {
        JSONArray raw = readEnabledPackages(context);
        Set<String> packages = new HashSet<>();
        for (int index = 0; index < raw.length(); index++) {
            String packageName = raw.optString(index, "");
            if (!packageName.isEmpty()) {
                packages.add(packageName);
            }
        }
        return packages;
    }

    private static JSONArray readEnabledPackages(Context context) {
        String raw = prefs(context).getString(KEY_ENABLED_PACKAGES, "");
        if (raw == null || raw.trim().isEmpty()) {
            return defaultEnabledPackages();
        }

        try {
            return new JSONArray(raw);
        } catch (JSONException ignored) {
            return defaultEnabledPackages();
        }
    }

    private static boolean isInstalled(PackageManager packageManager, String packageName) {
        try {
            packageManager.getPackageInfo(packageName, 0);
            return true;
        } catch (PackageManager.NameNotFoundException ignored) {
            return false;
        }
    }

    private static String prettyName(String packageName) {
        String pkg = safe(packageName);
        if (pkg.isEmpty()) {
            return "Uygulama";
        }
        String[] parts = pkg.split("\\.");
        String last = parts[parts.length - 1];
        if (last.isEmpty()) {
            return pkg;
        }
        return last.substring(0, 1).toUpperCase() + last.substring(1);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }

    private static final class Channel {
        private final String label;
        private final String sourceApp;
        private final String packageName;

        private Channel(String label, String sourceApp, String packageName) {
            this.label = label;
            this.sourceApp = sourceApp;
            this.packageName = packageName;
        }
    }

    private static final class AppVisual {
        private final String iconBase64;
        private final String accentColor;

        private AppVisual(String iconBase64, String accentColor) {
            this.iconBase64 = iconBase64;
            this.accentColor = accentColor;
        }
    }
}
