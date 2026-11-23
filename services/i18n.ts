import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import hi from './locales/hi.json';
import mr from './locales/mr.json';

export type AppLanguage = 'en' | 'mr' | 'hi';
const LANGUAGE_KEY = 'bartershelf.language.v1';
const supported: AppLanguage[] = ['en', 'mr', 'hi'];

const initialized = i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, mr: { translation: mr }, hi: { translation: hi } },
  lng: 'en', fallbackLng: 'en', supportedLngs: supported,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export async function initializeI18n(): Promise<void> {
  await initialized;
  let language: AppLanguage | undefined;
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (saved && supported.includes(saved as AppLanguage)) language = saved as AppLanguage;
  } catch (error) { console.warn('Could not read saved app language:', error); }
  if (!language) {
    const deviceCode = Localization.getLocales()[0]?.languageCode;
    language = supported.includes(deviceCode as AppLanguage) ? deviceCode as AppLanguage : 'en';
  }
  if (i18n.language !== language) await i18n.changeLanguage(language);
}

export async function setAppLanguage(language: AppLanguage): Promise<void> {
  if (!supported.includes(language)) throw new Error('Unsupported BarterShelf language.');
  await i18n.changeLanguage(language);
  await AsyncStorage.setItem(LANGUAGE_KEY, language);
}

export default i18n;
