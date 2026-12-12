import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, type StyleProp, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/components/ui';

export function categoryIcon(category = ''): React.ComponentProps<typeof Ionicons>['name'] {
  const value = category.toLowerCase();
  if (value.includes('elect')) return 'laptop-outline';
  if (value.includes('book')) return 'book-outline';
  if (value.includes('furn') || value.includes('home') || value.includes('chair')) return 'bed-outline';
  if (value.includes('vehicle') || value.includes('cycle') || value.includes('gear')) return 'bicycle-outline';
  if (value.includes('tool')) return 'construct-outline';
  if (value.includes('sport') || value.includes('fitness')) return 'fitness-outline';
  return 'pricetag-outline';
}

type Props = { uri?: string | null; category?: string; style?: StyleProp<ViewStyle>; iconSize?: number; resizeMode?: 'cover' | 'contain' };

export function SmartImage({ uri, category, style, iconSize = 42, resizeMode = 'cover' }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!uri);
  const shimmer = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    setLoaded(false);
    setFailed(!uri);
  }, [uri]);
  useEffect(() => {
    if (loaded || failed) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(shimmer, { toValue: 0.9, duration: 700, useNativeDriver: true }),
      Animated.timing(shimmer, { toValue: 0.45, duration: 700, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [failed, loaded, shimmer]);

  return <View style={[{ overflow: 'hidden', backgroundColor: colors.photo, alignItems: 'center', justifyContent: 'center' }, style]}>
    {!failed && !!uri && <Image source={{ uri }} resizeMode={resizeMode} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} style={{ width: '100%', height: '100%' }} />}
    {!loaded && !failed && <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: colors.lime, opacity: shimmer }} />}
    {failed && <View style={{ flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.photo }}><Ionicons name={categoryIcon(category)} size={iconSize} color={colors.green} /></View>}
  </View>;
}
