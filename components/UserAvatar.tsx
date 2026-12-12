import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/components/ui';

const tints = [colors.lime, colors.photo, colors.verified, colors.surfaceElevated];
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
}

export function UserAvatar({ name, imageUrl, isVerified = false, size = 48 }: { name: string; imageUrl?: string; isVerified?: boolean; size?: number }) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [imageUrl]);
  const tintIndex = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % tints.length;
  return <View style={{ width: size, height: size }}>
    {imageUrl && !imageFailed ? <Image source={{ uri: imageUrl }} onError={() => setImageFailed(true)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.photo }} /> : <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: tints[tintIndex], borderWidth: 1, borderColor: colors.borderSubtle }}><Text style={{ color: colors.green, fontSize: size * 0.34, fontWeight: '900' }}>{initials(name)}</Text></View>}
    {isVerified && <View style={{ position: 'absolute', right: -1, bottom: -1, width: size * 0.36, height: size * 0.36, borderRadius: size, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.verified, borderWidth: 1, borderColor: colors.surfaceCard }}><Ionicons name="checkmark-circle" size={size * 0.34} color={colors.green} /></View>}
  </View>;
}
