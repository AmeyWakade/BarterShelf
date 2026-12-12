import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '@/components/ui';

export function ScreenHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) {
  return <SafeAreaView edges={['top']} style={{ backgroundColor: colors.surfaceCard }}><View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, backgroundColor: colors.surfaceCard, paddingHorizontal: 15 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} hitSlop={8} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-back" size={21} color={colors.ink} /></Pressable>
    <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: colors.ink, fontSize: 15, fontWeight: '900' }}>{title}</Text>
    <View style={{ minWidth: 38, alignItems: 'flex-end' }}>{right}</View>
  </View></SafeAreaView>;
}
