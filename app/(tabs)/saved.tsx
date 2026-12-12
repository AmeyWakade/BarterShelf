import React, { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/EmptyState';
import { ListingCard } from '@/components/ListingCard';
import { colors } from '@/components/ui';
import { fetchSavedListings, toggleSavedListing } from '@/services/savedListings';
import type { Listing } from '@/types';

export default function SavedListings() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setListings(await fetchSavedListings()); }
    catch (error) { Alert.alert('Could not load saved listings', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setLoading(false); }
  }, []);
  useFocusEffect(React.useCallback(() => { void load(); }, [load]));

  async function remove(listing: Listing) {
    try { await toggleSavedListing(listing); setListings(current => current.filter(item => item.id !== listing.id)); }
    catch { Alert.alert('Could not update saved listings', 'Please try again.'); }
  }

  return <ScrollView style={{ flex: 1, backgroundColor: colors.surfaceBase }} contentContainerStyle={{ flexGrow: 1, paddingTop: 58, paddingBottom: 34 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={colors.mint} />}>
    <View style={{ paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}><View><Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>YOUR COLLECTION</Text><Text style={{ color: colors.ink, fontSize: 26, fontWeight: '900', marginTop: 5 }}>Saved listings</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Back to profile" onPress={() => router.back()}><Ionicons name="arrow-back" size={21} color={colors.mint} /></Pressable></View>
    {listings.length === 0 && !loading ? <EmptyState icon="bookmark-outline" title="Keep the good ones close" subtitle="Tap the heart on a nearby listing to save it here." actionLabel="Explore nearby" onAction={() => router.replace('/(tabs)')} /> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20 }}>{listings.map(listing => <ListingCard key={listing.id} listing={listing} saved onToggleSave={() => void remove(listing)} onPress={() => router.push(`/listing/${listing.id}`)} />)}</View>}
  </ScrollView>;
}
