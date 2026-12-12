import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { colors } from '@/components/ui';
import { areAdsInitialized, initializeAds } from '@/services/ads';

export function AdBanner() {
  const [ready, setReady] = useState(areAdsInitialized());
  useEffect(() => { void initializeAds().then(setReady); }, []);
  if (!ready) return null;
  let ads: typeof import('react-native-google-mobile-ads');
  try { ads = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads'); }
  catch { return null; }
  const ids = Constants.expoConfig?.extra?.ads as { androidBannerId?: string; iosBannerId?: string } | undefined;
  const unitId = Platform.OS === 'ios' ? ids?.iosBannerId : ids?.androidBannerId;
  if (!unitId) return null;
  const { BannerAd, BannerAdSize } = ads;
  return <View accessibilityLabel="Advertisement" style={{ alignItems: 'center', marginTop: 16, marginBottom: 6, paddingVertical: 8, borderRadius: 14, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}>
    <Text style={{ alignSelf: 'flex-start', marginLeft: 10, marginBottom: 4, color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8 }}>SPONSORED</Text>
    <BannerAd unitId={unitId} size={BannerAdSize.BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: true }} onAdFailedToLoad={error => console.warn('Banner ad failed to load:', error.message)} />
  </View>;
}
