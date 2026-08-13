package com.karpuztost.makinesi;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.text.TextUtils;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "TekPanelInbox")
public class TekPanelInboxPlugin extends Plugin {
    private static final String TAG = "TekPanelInbox";

    @PluginMethod
    public void readCapturedMessages(PluginCall call) {
        JSONArray messages = TekPanelCaptureStore.read(getContext());
        JSObject result = new JSObject();
        result.put("messages", messages);
        Log.d(TAG, "readCapturedMessages count=" + messages.length());
        call.resolve(result);
    }

    @PluginMethod
    public void clearCapturedMessages(PluginCall call) {
        Log.d(TAG, "clearCapturedMessages");
        TekPanelCaptureStore.clear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void readChannelSettings(PluginCall call) {
        JSONArray channels = TekPanelChannelStore.readChannels(getContext());
        JSObject result = new JSObject();
        result.put("channels", channels);
        call.resolve(result);
    }

    @PluginMethod
    public void scanInstalledChannels(PluginCall call) {
        JSONArray channels = TekPanelChannelStore.scanInstalledChannels(getContext());
        JSObject result = new JSObject();
        result.put("channels", channels);
        call.resolve(result);
    }

    @PluginMethod
    public void saveEnabledChannels(PluginCall call) {
        JSArray packages = call.getArray("packages", new JSArray());
        JSONArray channels = TekPanelChannelStore.saveEnabledPackages(getContext(), packages);
        JSObject result = new JSObject();
        result.put("channels", channels);
        call.resolve(result);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        ComponentName listener = listenerComponent(getContext());
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
        intent.putExtra(
                Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                listener.flattenToString()
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        try {
            getContext().startActivity(intent);
        } catch (Exception exception) {
            openNotificationListenerList();
        }
        call.resolve();
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        openNotificationAccessSettings(call);
    }

    @PluginMethod
    public void isNotificationAccessEnabled(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", isNotificationListenerEnabled(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void readDiagnostics(PluginCall call) {
        JSONObject diagnostics = TekPanelCaptureStore.readDiagnostics(getContext());
        try {
            call.resolve(JSObject.fromJSONObject(diagnostics));
        } catch (JSONException exception) {
            call.resolve(new JSObject());
        }
    }

    @PluginMethod
    public void requestNotificationListenerRebind(PluginCall call) {
        NotificationListenerService.requestRebind(listenerComponent(getContext()));
        call.resolve();
    }

    @PluginMethod
    public void openOriginalNotification(PluginCall call) {
        TekPanelNotificationListener.OpenResult openResult =
                TekPanelNotificationListener.openOriginalNotification(
                        getContext(),
                        call.getString("notificationKey", ""),
                        call.getString("sourcePackage", ""),
                        call.getString("senderName", ""),
                        call.getString("messageText", "")
                );
        JSObject result = new JSObject();
        result.put("opened", openResult.opened);
        result.put("exact", openResult.exact);
        result.put("reason", openResult.reason);
        call.resolve(result);
    }

    private boolean isNotificationListenerEnabled(Context context) {
        String enabledListeners = Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
        );

        if (TextUtils.isEmpty(enabledListeners)) {
            return false;
        }

        ComponentName expected = listenerComponent(context);
        String[] listeners = enabledListeners.split(":");
        for (String listener : listeners) {
            ComponentName actual = ComponentName.unflattenFromString(listener);
            if (expected.equals(actual)) {
                return true;
            }
        }
        return false;
    }

    private ComponentName listenerComponent(Context context) {
        return new ComponentName(context, TekPanelNotificationListener.class);
    }

    private void openNotificationListenerList() {
        try {
            Intent fallback = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(fallback);
        } catch (Exception exception) {
            Intent settings = new Intent(Settings.ACTION_SETTINGS);
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(settings);
        }
    }
}
