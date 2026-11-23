import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { removeExpoPushToken, saveExpoPushToken } from '@/services/api';

let registering: Promise<string | null> | null = null;
let registeredToken: string | null = null;

/** Request notification permission after sign-in, then sync this device's token to the API. */
export function registerDeviceForPushNotifications(): Promise<string | null> {
  if (registering) return registering;
  registering = (async () => {
    if (Platform.OS === 'web') return null;
    const existing = await Notifications.getPermissionsAsync();
    const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'BarterShelf alerts', importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250], lightColor: '#236b52',
      });
    }

    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) {
      console.warn('Push registration skipped: set the EAS projectId before enabling Expo push tokens.');
      return null;
    }
    const result = await Notifications.getExpoPushTokenAsync({ projectId });
    await saveExpoPushToken(result.data);
    registeredToken = result.data;
    return result.data;
  })().catch(error => {
    console.warn('Could not register push notifications:', error instanceof Error ? error.message : 'Unknown error');
    return null;
  }).finally(() => { registering = null; });
  return registering;
}

/** Remove this device token before clearing the signed-in account. */
export async function unregisterDeviceForPushNotifications(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  try { await removeExpoPushToken(token); }
  catch (error) { console.warn('Could not unregister this device push token:', error instanceof Error ? error.message : 'Unknown error'); }
}
