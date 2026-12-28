// Expo push: ask permission, get this device's token, send it to the backend.
// Not available (returns null, never throws) on:
//  - web, simulators/emulators
//  - Expo Go on Android (removed in SDK 53): use the EAS APK or an iPhone with Expo Go
//  - builds without an EAS projectId (run `eas init` once, it writes it to app.json)
// The in-app notifications list works everywhere, so the app never depends on push.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { savePushToken } from '../api/notifications';
import { DEMO_MODE } from '../config/demo';

const isExpoGo = Constants.executionEnvironment === 'storeClient';
export const pushSupported = Platform.OS !== 'web' && !(Platform.OS === 'android' && isExpoGo);

// expo-notifications is loaded only where push works, so Expo Go on Android
// never loads it (it logs an error there).
let N = null;
function notificationsModule() {
  if (!pushSupported) return null;
  if (!N) {
    N = require('expo-notifications');
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }
  return N;
}

function projectId() {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

export async function registerForPush() {
  try {
    const Notifications = notificationsModule();
    if (!Notifications || DEMO_MODE || !Device.isDevice) return null;
    const id = projectId();
    if (!id) {
      console.log('Push disabled: no EAS projectId (run `eas init` in mobile/).');
      return null;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Khidmat',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
    await savePushToken(token);
    return token;
  } catch (err) {
    console.log('Push registration failed:', err.message || err);
    return null;
  }
}

// Calls onReceive(data) when a push arrives while the app is open, and
// onTap(data) when the user taps one. Returns an unsubscribe function.
export function listenForPush({ onReceive, onTap }) {
  const Notifications = notificationsModule();
  if (!Notifications) return () => {};
  const subs = [
    Notifications.addNotificationReceivedListener((n) => onReceive && onReceive(n.request.content.data || {})),
    Notifications.addNotificationResponseReceivedListener((r) => onTap && onTap(r.notification.request.content.data || {})),
  ];
  return () => subs.forEach((s) => s.remove());
}
