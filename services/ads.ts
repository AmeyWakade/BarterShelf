import { Platform } from 'react-native';

let initialized = false;
let initializing: Promise<boolean> | null = null;

export function initializeAds(): Promise<boolean> {
  if (Platform.OS === 'web' || initialized) return Promise.resolve(initialized);
  if (initializing) return initializing;
  initializing = (async () => {
    try {
      const Ads = require('react-native-google-mobile-ads') as typeof import('react-native-google-mobile-ads');
      const consent = await Ads.AdsConsent.gatherConsent();
      if (!consent.canRequestAds) return false;
      await Ads.default().initialize();
      initialized = true;
      return true;
    } catch (error) {
      console.warn('Ad initialization skipped:', error instanceof Error ? error.message : 'Native AdMob module is unavailable.');
      return false;
    } finally { initializing = null; }
  })();
  return initializing;
}

export function areAdsInitialized() {
  return initialized;
}
