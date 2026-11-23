import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '@/components/ui';
import { getSession } from '@/services/api';

export default function TabLayout() {
  const { t } = useTranslation();
  if (!getSession()) return <Redirect href="/auth" />;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: String(colors.green), tabBarInactiveTintColor: '#9ba69f', tabBarStyle: { height: 82, paddingTop: 9, paddingBottom: 23, borderTopColor: colors.line, backgroundColor: colors.white }, tabBarLabelStyle: { fontSize: 9, fontWeight: '700' } }}>
    <Tabs.Screen name="index" options={{ title: t('tabs.explore'), tabBarIcon: ({ color, size }) => <Ionicons name="compass-outline" size={size} color={String(color)} /> }} />
    <Tabs.Screen name="bundle" options={{ title: t('tabs.bundle'), tabBarIcon: ({ color, size }) => <Ionicons name="layers-outline" size={size} color={String(color)} /> }} />
    <Tabs.Screen name="sales" options={{ title: t('tabs.sales'), tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart-outline" size={size} color={String(color)} /> }} />
    <Tabs.Screen name="chats" options={{ title: t('tabs.inbox'), tabBarIcon: ({ color, size }) => <Ionicons name="chatbubble-ellipses-outline" size={size} color={String(color)} /> }} />
    <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={String(color)} /> }} />
    <Tabs.Screen name="saved" options={{ href: null }} />
  </Tabs>;
}
