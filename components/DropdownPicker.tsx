import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './ui';

export function DropdownPicker({ label, value, options, onChange, placeholder = 'Select' }: { label: string; value: string; options: string[]; onChange: (value: string) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  return <View style={{ marginBottom: 16, gap: 8 }}>
    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={{ minHeight: 52, borderRadius: 15, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: value ? colors.ink : colors.muted, fontSize: 15 }}>{value || placeholder}</Text><Ionicons name="chevron-down" size={18} color={colors.muted} /></Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}><Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'center', padding: 24 }}><View style={{ maxHeight: '65%', backgroundColor: colors.surfaceCard, borderRadius: 22, padding: 18 }}><Text style={{ fontSize: 16, fontWeight: '900', color: colors.ink, marginBottom: 12 }}>{label}</Text><ScrollView>{options.map(option => <Pressable key={option} onPress={() => { onChange(option); setOpen(false); }} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}><Text style={{ fontSize: 15, color: option === value ? colors.green : colors.ink, fontWeight: option === value ? '800' : '500' }}>{option}</Text></Pressable>)}</ScrollView></View></Pressable></Modal>
  </View>;
}
