import React from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SmartImage } from '@/components/SmartImage';
import { colors } from './ui';

export function ImageUploader({ images, onChange, max = 4 }: { images: string[]; onChange: (images: string[]) => void; max?: number }) {
  async function add(source: 'camera' | 'gallery') {
    if (images.length >= max) return Alert.alert('Photo limit', `Choose up to ${max} photos per listing.`);
    try {
      let result: ImagePicker.ImagePickerResult;
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) return Alert.alert('Camera access needed', 'Allow camera access to take a listing photo.');
        result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.78 });
      } else {
        // Android 13+ uses the system Photo Picker (`PickVisualMedia`), which does not require storage permissions.
        if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
          const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!permission.granted && permission.accessPrivileges !== 'limited') {
            return Alert.alert('Photo library access needed', 'Allow photo library access to choose listing photos.');
          }
        }
        result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: max - images.length, quality: 0.78 });
      }
      if (!result.canceled && result.assets?.length) onChange([...images, ...result.assets.map(asset => asset.uri)].slice(0, max));
    } catch (error) { Alert.alert('Could not add photo', error instanceof Error ? error.message : 'Try again.'); }
  }

  return <View style={{ gap: 10, marginBottom: 22 }}>
    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>Photos · up to {max}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>{images.map((uri, index) => <View key={`${uri}-${index}`} style={{ position: 'relative' }}>
      <SmartImage uri={uri} style={{ height: 78, width: 78, borderRadius: 14 }} iconSize={20} />
      <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => onChange(images.filter((_, i) => i !== index))} style={{ position: 'absolute', right: 3, top: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={16} color={colors.white} /></Pressable>
    </View>)}</ScrollView>
    <View style={{ flexDirection: 'row', gap: 9 }}>
      <Pressable accessibilityRole="button" onPress={() => void add('camera')} style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.lime, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 7 }}><Ionicons name="camera-outline" size={19} color={colors.green} /><Text style={{ fontWeight: '800', color: colors.green }}>Take photo</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => void add('gallery')} style={{ flex: 1, padding: 12, borderRadius: 14, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 7 }}><Ionicons name="images-outline" size={19} color={colors.ink} /><Text style={{ fontWeight: '800', color: colors.ink }}>Choose photos</Text></Pressable>
    </View>
  </View>;
}
