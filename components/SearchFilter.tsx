import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, type TextInputProps } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, Field } from '@/components/ui';
import { getSession } from '@/services/api';
import { useTranslation } from 'react-i18next';

function historyKey() { return `bartershelf.search-history.v1.${getSession()?.user.id ?? 'guest'}`; }
const MAX_HISTORY = 5;

export function SearchFilter({ value, onChangeText, onSubmit, placeholder = 'Try ‘desk lamp’ or ‘novels’', inputStyle }: {
  value: string;
  onChangeText: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder?: string;
  inputStyle?: TextInputProps['style'];
}) {
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [storageError, setStorageError] = useState('');

  const loadHistory = useCallback(async () => {
    try {
      const saved = await AsyncStorage.getItem(historyKey());
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      setHistory(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, MAX_HISTORY) : []);
      setStorageError('');
    } catch { setStorageError('Search history is unavailable on this device.'); }
  }, []);
  useEffect(() => { void loadHistory(); }, [loadHistory]);

  async function search(raw: string) {
    const query = raw.trim().slice(0, 80);
    if (!query) return;
    onChangeText(query);
    onSubmit(query);
    const next = [query, ...history.filter(item => item.toLocaleLowerCase() !== query.toLocaleLowerCase())].slice(0, MAX_HISTORY);
    setHistory(next);
    try { await AsyncStorage.setItem(historyKey(), JSON.stringify(next)); setStorageError(''); }
    catch { setStorageError('Could not save recent searches.'); }
  }

  async function clearHistory() {
    setHistory([]);
    try { await AsyncStorage.removeItem(historyKey()); setStorageError(''); }
    catch { setStorageError('Could not clear search history.'); }
  }

  return <View style={{ flex: 1 }}>
    <Field
      value={value}
      onChangeText={onChangeText}
      onFocus={() => { setFocused(true); void loadHistory(); }}
      onBlur={() => setFocused(false)}
      onSubmitEditing={event => { void search(event.nativeEvent.text); }}
      placeholder={placeholder}
      returnKeyType="search"
      accessibilityLabel="Search neighborhood listings"
      style={[{ marginBottom: 0, minHeight: 47, paddingHorizontal: 0, borderWidth: 0, backgroundColor: 'transparent', fontSize: 12 }, inputStyle]}
    />
    {!!storageError && <Text accessibilityRole="alert" style={{ color: colors.alertText, fontSize: 10, marginTop: 4 }}>{storageError}</Text>}
    {focused && history.length > 0 && <View style={{ marginTop: 8, marginBottom: 8, padding: 10, borderRadius: 14, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}><Text style={{ color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 }}>{t('home.recentSearches')}</Text><Pressable accessibilityRole="button" onPress={() => void clearHistory()}><Text style={{ color: colors.orange, fontSize: 10, fontWeight: '900' }}>{t('home.clearHistory')}</Text></Pressable></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }} keyboardShouldPersistTaps="always">{history.map(query => <Pressable key={query} accessibilityRole="button" onPressIn={() => { void search(query); }} style={{ paddingHorizontal: 11, paddingVertical: 7, borderRadius: 99, backgroundColor: colors.cream }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '700' }}>{query}</Text></Pressable>)}</ScrollView>
    </View>}
  </View>;
}
