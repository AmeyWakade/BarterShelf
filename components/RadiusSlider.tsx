import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors } from './ui';

const milestones = new Set([1, 3, 5, 7, 10]);

export function RadiusSlider({ value, onChange, contained = false }: { value: number; onChange: (value: number) => void; contained?: boolean }) {
  const radius = Math.min(10, Math.max(1, Math.round(value)));
  return <View style={{ marginTop: contained ? 12 : 8, marginBottom: contained ? 0 : 18, padding: contained ? 0 : 16, borderRadius: 20, backgroundColor: contained ? 'transparent' : colors.surfaceCard, borderWidth: contained ? 0 : 1, borderColor: colors.borderSubtle }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
      <Text style={{ fontSize: 12, fontWeight: '800', color: colors.ink, letterSpacing: 0.3 }}>Search Radius</Text>
      <Text style={{ fontSize: 13, fontWeight: '900', color: colors.mint, fontVariant: ['tabular-nums'] }}>{radius} km</Text>
    </View>
    <View accessibilityRole="adjustable" accessibilityLabel="Search radius, kilometers" accessibilityValue={{ min: 1, max: 10, now: radius }} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <View pointerEvents="none" style={{ position: 'absolute', left: '5%', right: '5%', top: 6, height: 2, backgroundColor: colors.line }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: '5%', top: 6, width: `${((radius - 1) / 9) * 90}%`, height: 2, backgroundColor: colors.mint }} />
      {Array.from({ length: 10 }, (_, index) => {
        const km = index + 1;
        const active = km <= radius;
        return <Pressable key={km} accessibilityRole="button" accessibilityLabel={`${km} kilometers`} accessibilityState={{ selected: km === radius }} onPress={() => onChange(km)} style={{ flex: 1, alignItems: 'center', paddingTop: 3, minHeight: 38 }}>
          <View style={{ width: 7, height: 7, borderRadius: 5, backgroundColor: active ? colors.mint : colors.line, marginTop: 3 }} />
          {milestones.has(km) && <Text style={{ position: 'absolute', top: 19, fontSize: 9, color: km === radius ? colors.mint : colors.muted, fontWeight: km === radius ? '900' : '600', fontVariant: ['tabular-nums'] }}>{km} km</Text>}
        </Pressable>;
      })}
    </View>
  </View>;
}
