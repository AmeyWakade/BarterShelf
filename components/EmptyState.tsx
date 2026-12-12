import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';

export function EmptyState({ icon, title, subtitle, actionLabel, onAction }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; subtitle: string; actionLabel?: string; onAction?: () => void }) {
  return <View style={{ flex: 1, minHeight: 250, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
    <View style={{ width: 76, height: 76, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.verified, marginBottom: 17 }}><Ionicons name={icon} size={34} color={colors.green} /></View>
    <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '900', textAlign: 'center' }}>{title}</Text>
    <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 6, maxWidth: 290 }}>{subtitle}</Text>
    {!!actionLabel && !!onAction && <View style={{ marginTop: 17, minWidth: 180 }}><Button title={actionLabel} variant="secondary" onPress={onAction} /></View>}
  </View>;
}
