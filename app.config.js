const app = require('./app.json').expo;
const apiUrl = process.env.EXPO_PUBLIC_API_URL || '';
const easProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || app.extra?.eas?.projectId || 'c706f926-636c-40e6-b706-ff5d64eef975';
const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || '';
const admobAndroidAppId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || '';
const admobIosAppId = process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID || '';
const admobAndroidBannerId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID || '';
const admobIosBannerId = process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_ID || '';
const revenueCatAndroidKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY || '';
const revenueCatIosKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY || '';
const isProductionBuild = process.env.EAS_BUILD_PROFILE === 'production';
const testAdmobAndroidAppId = 'ca-app-pub-3940256099942544~3347511713';
const testAdmobIosAppId = 'ca-app-pub-3940256099942544~1458002511';
const testAdmobAndroidBannerId = 'ca-app-pub-3940256099942544/6300978111';
const testAdmobIosBannerId = 'ca-app-pub-3940256099942544/2934735716';

if (isProductionBuild) {
  if (!apiUrl.startsWith('https://')) {
    throw new Error('Production builds require EXPO_PUBLIC_API_URL to be a public HTTPS API URL.');
  }
  if (!easProjectId) {
    throw new Error('Production builds require EXPO_PUBLIC_EAS_PROJECT_ID. Run `npx eas init` and save the project ID.');
  }
  if (!supportEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
    throw new Error('Production builds require a valid EXPO_PUBLIC_SUPPORT_EMAIL.');
  }
  if (!admobAndroidAppId || !admobIosAppId || !admobAndroidBannerId || !admobIosBannerId) {
    throw new Error('Production builds require Android and iOS AdMob app IDs and banner unit IDs.');
  }
  if (!revenueCatAndroidKey || !revenueCatIosKey) {
    throw new Error('Production builds require EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY and EXPO_PUBLIC_REVENUECAT_IOS_API_KEY.');
  }
}

module.exports = {
  ...app,
  plugins: [
    ...(app.plugins || []),
    ['react-native-google-mobile-ads', {
      androidAppId: admobAndroidAppId || testAdmobAndroidAppId,
      iosAppId: admobIosAppId || testAdmobIosAppId,
      delayAppMeasurementInit: true,
      optimizeInitialization: true,
      optimizeAdLoading: true,
    }],
  ],
  extra: {
    ...app.extra,
    eas: {
      ...(app.extra?.eas || {}),
      projectId: easProjectId || 'c706f926-636c-40e6-b706-ff5d64eef975',
    },
    apiUrl,
    supportEmail,
    ads: {
      androidBannerId: admobAndroidBannerId || (isProductionBuild ? '' : testAdmobAndroidBannerId),
      iosBannerId: admobIosBannerId || (isProductionBuild ? '' : testAdmobIosBannerId),
    },
    revenueCat: {
      androidApiKey: revenueCatAndroidKey,
      iosApiKey: revenueCatIosKey,
    },
    eas: easProjectId ? { ...(app.extra?.eas || {}), projectId: easProjectId } : app.extra?.eas,
    googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
    googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
    googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '',
  },
};
