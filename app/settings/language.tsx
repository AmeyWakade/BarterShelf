import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { setAppLanguage, type AppLanguage } from '@/services/i18n';
import { ScreenHeader } from '@/components/ScreenHeader';

const languageOptions: { code: AppLanguage; label: string }[] = [
  { code: 'en', label: 'English' }, { code: 'mr', label: 'मराठी' }, { code: 'hi', label: 'हिन्दी' },
];

export default function LanguageSettings() {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  async function choose(code: AppLanguage) {
    if (i18n.language === code) return;
    setBusy(true);
    try { await setAppLanguage(code); }
    catch (error) { Alert.alert('Could not save language', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <View style={{ flex: 1, backgroundColor: colors.surfaceBase }}><ScreenHeader title={t('language.title')} onBack={() => router.back()} /><ScrollView contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: 20, paddingBottom: 35 }}>
    <Text style={{ color: colors.muted, fontSize: 13, marginTop: 7, marginBottom: 20 }}>{t('language.description')}</Text>
    <View style={{ borderRadius: 17, overflow: 'hidden', backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }}>
      {languageOptions.map(option => <Pressable key={option.code} accessibilityRole="radio" accessibilityState={{ selected: i18n.language === option.code }} disabled={busy} onPress={() => void choose(option.code)} style={{ minHeight: 61, paddingHorizontal: 16, borderBottomWidth: option.code === 'hi' ? 0 : 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: colors.ink, fontSize: 15, fontWeight: i18n.language === option.code ? '900' : '600' }}>{option.label}</Text><Ionicons name={i18n.language === option.code ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={i18n.language === option.code ? colors.green : colors.muted} /></Pressable>)}
    </View>
    {busy && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 14 }}>{t('common.loading')}</Text>}
    <View style={{ marginTop: 'auto', paddingTop: 26 }}><Button title={t('language.saved')} variant="secondary" onPress={() => router.back()} /></View>
  </ScrollView></View>;
}
