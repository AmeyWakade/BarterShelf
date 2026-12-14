import React, { useEffect, useRef, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Href, router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { Loading } from '@/components/ui';
import { colors } from '@/components/ui';
import { getSession, restoreSession } from '@/services/api';
import { registerDeviceForPushNotifications } from '@/services/notifications';
import { initializeI18n } from '@/services/i18n';
import { initializeAds } from '@/services/ads';
import { configurePurchases } from '@/services/purchases';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: true, shouldShowBanner: true, shouldShowList: true }),
});

function openNotificationDestination(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data as Record<string, unknown>;
  const chatId = typeof data.chatId === 'string' && /^[0-9a-f]{24}$/i.test(data.chatId) ? data.chatId : null;
  const transactionId = typeof data.transactionId === 'string' && /^[0-9a-f]{24}$/i.test(data.transactionId) ? data.transactionId : null;
  const listingId = typeof data.listingId === 'string' && /^[0-9a-f]{24}$/i.test(data.listingId) ? data.listingId : null;
  if (chatId) router.push(`/chat/${chatId}`);
  else if (transactionId) router.push({ pathname: '/transaction/[id]', params: { id: transactionId } } as unknown as Href);
  else if (listingId) router.push({ pathname: '/listing/[id]', params: { id: listingId } } as unknown as Href);
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const handledResponseId = useRef<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void initializeAds();
    const restoredSession = restoreSession().then(restored => {
      if (restored) void configurePurchases(restored.user.id).catch(error => console.warn('Subscription setup skipped:', error));
      return restored;
    });
    Promise.all([restoredSession, initializeI18n(), AsyncStorage.getItem('bartershelf.theme').then(value => { Appearance.setColorScheme(value === 'light' || value === 'dark' ? value : value === 'system' ? 'unspecified' : 'dark'); })]).catch(error => console.warn('App startup initialization failed:', error)).finally(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (getSession()) void registerDeviceForPushNotifications();
    const onResponse = (response: Notifications.NotificationResponse) => {
      const requestId = response.notification.request.identifier;
      if (handledResponseId.current === requestId) return;
      handledResponseId.current = requestId;
      openNotificationDestination(response);
    };
    const received = Notifications.addNotificationReceivedListener(() => {
      // Foreground display is controlled by the NotificationHandler above.
    });
    const responseListener = Notifications.addNotificationResponseReceivedListener(onResponse);
    Notifications.getLastNotificationResponseAsync().then(response => { if (response) onResponse(response); }).catch(() => {});
    return () => { received.remove(); responseListener.remove(); };
  }, [ready]);

  if (!ready) return <Loading />;
  return <>
    <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surfaceBase } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="auth/index" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="auth/verify-otp" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="auth/forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="vendor/subscription" options={{ gestureEnabled: false }} />
      <Stack.Screen name="listing/create" options={{ presentation: 'modal' }} />
      <Stack.Screen name="listing/[id]" />
      <Stack.Screen name="bundle/index" />
      <Stack.Screen name="dashboard/sales" />
      <Stack.Screen name="dashboard/analytics" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="settings/privacy" />
      <Stack.Screen name="settings/profile" />
      <Stack.Screen name="settings/language" />
      <Stack.Screen name="settings/delete-account" />
      <Stack.Screen name="admin/reports" options={{ presentation: 'modal' }} />
      <Stack.Screen name="admin/deletion-requests" options={{ presentation: 'modal' }} />
      <Stack.Screen name="admin/disputes" options={{ presentation: 'modal' }} />
      <Stack.Screen name="search/saved" />
      <Stack.Screen name="dispute/create" />
      <Stack.Screen name="radar" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
      <Stack.Screen name="transaction/[id]" options={{ presentation: 'modal' }} />
    </Stack>
  </>;
}
