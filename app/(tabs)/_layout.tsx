import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors } from '@/components/ui';
import { getSession } from '@/services/api';
import * as Haptics from 'expo-haptics';

const icons = {
  index: { active: 'compass', inactive: 'compass-outline' },
  bundle: { active: 'layers', inactive: 'layers-outline' },
  chats: { active: 'chatbubbles', inactive: 'chatbubbles-outline' },
  handoffs: { active: 'hand-left', inactive: 'hand-left-outline' },
  profile: { active: 'person', inactive: 'person-outline' },
} as const;

export default function TabLayout() {
  const { t } = useTranslation();
  if (!getSession()) return <Redirect href="/auth" />;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: String(colors.green), tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 82, paddingTop: 7, paddingBottom: 22, borderTopColor: colors.borderSubtle, backgroundColor: colors.surfaceCard }, tabBarLabelStyle: { fontSize: 9, fontWeight: '700' }, tabBarIconStyle: { width: 23, height: 23 } }}>
    <Tabs.Screen name="index" options={{ title: t('tabs.explore'), tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icons.index.active : icons.index.inactive} size={24} color={String(color)} /> }} listeners={{ tabPress: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }} />
    <Tabs.Screen name="bundle" options={{ title: t('tabs.bundle'), tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icons.bundle.active : icons.bundle.inactive} size={24} color={String(color)} /> }} listeners={{ tabPress: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }} />
    <Tabs.Screen name="chats" options={{ title: t('tabs.inbox'), tabBarBadge: ' ', tabBarBadgeStyle: { backgroundColor: colors.mint, color: colors.mint, minWidth: 6, height: 6, fontSize: 1, lineHeight: 6 }, tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icons.chats.active : icons.chats.inactive} size={24} color={String(color)} /> }} listeners={{ tabPress: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }} />
    <Tabs.Screen name="handoffs" options={{ title: 'Handoffs', tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icons.handoffs.active : icons.handoffs.inactive} size={23} color={String(color)} /> }} listeners={{ tabPress: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }} />
    <Tabs.Screen name="profile" options={{ title: 'You', tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icons.profile.active : icons.profile.inactive} size={24} color={String(color)} /> }} listeners={{ tabPress: () => { void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } }} />
    <Tabs.Screen name="sales" options={{ href: null }} />
    <Tabs.Screen name="saved" options={{ href: null }} />
  </Tabs>;
}
