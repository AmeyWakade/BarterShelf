import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Field } from '@/components/ui';
import { DropdownPicker } from '@/components/DropdownPicker';
import { RadiusSlider } from '@/components/RadiusSlider';
import { createSavedSearch, deleteSavedSearch, fetchSavedSearches, getSession, setSavedSearchActive, type SavedSearchRecord } from '@/services/api';
import { getCurrentLocation } from '@/services/location';

const categories = ['Any category', 'Books', 'Electronics', 'Tools', 'Fashion', 'Home', 'Kids', 'Sports'];

export default function SavedSearches() {
  const { t } = useTranslation();
  const [searches, setSearches] = useState<SavedSearchRecord[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Any category');
  const [radius, setRadius] = useState(getSession()?.user.radiusPreference ?? 3);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const result = await fetchSavedSearches(); setSearches(result.searches); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load saved searches.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (query.trim().length < 2 && category === 'Any category') return Alert.alert('Add a filter', 'Enter at least two characters or choose a category.');
    setBusy(true);
    try {
      const location = await getCurrentLocation();
      const result = await createSavedSearch({ query: query.trim(), category: category === 'Any category' ? '' : category, maxDistance: radius, location });
      setSearches(previous => [result.search, ...previous.filter(item => item.id !== result.search.id)]);
      setQuery(''); setCategory('Any category');
      Alert.alert('Search saved', 'We’ll alert you when a matching item is listed nearby.');
    } catch (cause) { Alert.alert('Could not save search', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function toggle(item: SavedSearchRecord) {
    try { const result = await setSavedSearchActive(item.id, !item.active); setSearches(list => list.map(current => current.id === item.id ? result.search : current)); }
    catch (cause) { Alert.alert('Could not update alert', cause instanceof Error ? cause.message : 'Please try again.'); }
  }
  function remove(item: SavedSearchRecord) {
    Alert.alert('Delete saved search?', 'This will stop alerts for this search.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await deleteSavedSearch(item.id); setSearches(list => list.filter(current => current.id !== item.id)); }
        catch (cause) { Alert.alert('Could not delete search', cause instanceof Error ? cause.message : 'Please try again.'); }
      } },
    ]);
  }

  return <ScrollView contentContainerStyle={{ padding: 21, paddingTop: 58, paddingBottom: 42, backgroundColor: colors.cream }}>
    <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 }}><Ionicons name="arrow-back" size={21} color={colors.ink} /><Text style={{ color: colors.ink, fontWeight: '800' }}>{t('common.back')}</Text></Pressable>
    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>{t('saved.eyebrow')}</Text>
    <Text style={{ color: colors.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }}>{t('saved.title')}</Text>
    <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 7, marginBottom: 18 }}>{t('saved.description')}</Text>
    <View style={{ padding: 16, borderRadius: 18, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }}>
      <Field label={t('saved.what')} value={query} onChangeText={setQuery} placeholder={t('saved.placeholder')} maxLength={80} />
      <DropdownPicker label={t('saved.category')} value={category === 'Any category' ? '' : category} options={categories} onChange={value => setCategory(value || 'Any category')} placeholder={t('saved.anyCategory')} />
      <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 13, marginTop: 3 }}>{t('saved.radius', { radius })}</Text>
      <RadiusSlider value={radius} onChange={setRadius} />
      <Button title={busy ? t('saved.saving') : t('saved.save')} disabled={busy} onPress={() => void save()} />
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 26, marginBottom: 9 }}><Text style={{ color: colors.ink, fontSize: 18, fontWeight: '900' }}>{t('saved.alerts')}</Text><Text style={{ color: colors.muted, fontSize: 11 }}>{t('saved.active', { count: searches.filter(item => item.active).length })}</Text></View>
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 22 }} /> : error ? <View><Text accessibilityRole="alert" style={{ color: colors.alertText }}>{error}</Text><Pressable onPress={() => { setLoading(true); void load(); }}><Text style={{ color: colors.green, fontWeight: '800', paddingVertical: 12 }}>{t('common.retry')}</Text></Pressable></View> : searches.length === 0 ? <Text style={{ padding: 20, borderRadius: 15, backgroundColor: colors.white, color: colors.muted, textAlign: 'center' }}>{t('saved.empty')}</Text> : searches.map(item => <View key={item.id} style={{ padding: 15, backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, marginBottom: 9 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 15, fontWeight: '900' }}>{item.query || item.category}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>{item.query && item.category ? `${item.category} · ` : ''}{t('saved.nearby', { radius: item.maxDistance })}</Text></View><Pressable accessibilityRole="switch" accessibilityState={{ checked: item.active }} onPress={() => void toggle(item)} style={{ padding: 8 }}><Ionicons name={item.active ? 'notifications' : 'notifications-off-outline'} size={21} color={item.active ? colors.green : colors.muted} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Delete saved search" onPress={() => remove(item)} style={{ padding: 7 }}><Ionicons name="trash-outline" size={19} color={colors.alertText} /></Pressable></View>
    </View>)}
  </ScrollView>;
}
