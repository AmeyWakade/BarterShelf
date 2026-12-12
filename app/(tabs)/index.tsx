import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/components/ui';
import { ListingCard } from '@/components/ListingCard';
import { EmptyState } from '@/components/EmptyState';
import { RadiusSlider } from '@/components/RadiusSlider';
import { SearchFilter } from '@/components/SearchFilter';
import { createSavedSearch, fetchNearbyListingsPage, getSession, updateNeighborhood, updateRadiusPreference } from '@/services/api';
import { fetchSavedListings, toggleSavedListing } from '@/services/savedListings';
import { getCurrentLocation } from '@/services/location';
import type { Listing, NeighborhoodLocation, TransactionType } from '@/types';
import { AdBanner } from '@/components/AdBanner';

type Filter = 'all' | 'buy' | 'rent' | 'swap';
type ViewMode = 'feed' | 'map';
const categories = [
  { label: 'Electronics', icon: 'laptop-outline' }, { label: 'Furniture', icon: 'bed-outline' },
  { label: 'Books', icon: 'book-outline' }, { label: 'Fashion', icon: 'shirt-outline' },
  { label: 'Sports', icon: 'fitness-outline' }, { label: 'More', icon: 'grid-outline' },
] as const;
const quickActions = [
  { label: 'Buy', icon: 'pricetag-outline', filter: 'buy' as const },
  { label: 'Sell', icon: 'add-circle-outline', filter: 'sell' as const },
  { label: 'Rent', icon: 'time-outline', filter: 'rent' as const },
  { label: 'Exchange', icon: 'swap-horizontal-outline', filter: 'swap' as const },
] as const;

export default function Explore() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [location, setLocation] = useState<NeighborhoodLocation | undefined>(getSession()?.user.location);
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [radius, setRadius] = useState(getSession()?.user.radiusPreference ?? 3);
  const [view, setView] = useState<ViewMode>('feed');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [nextSkip, setNextSkip] = useState(0);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);

  const load = useCallback(async (loc = location, skip = 0, append = false) => {
    const version = ++requestVersion.current;
    if (!loc) { setLoading(false); return; }
    setError('');
    try {
      const transactionType: TransactionType | undefined = filter === 'rent' ? 'rent' : filter === 'swap' ? 'swap' : filter === 'buy' ? 'sell' : undefined;
      const page = await fetchNearbyListingsPage(loc, radius, { transactionType, category: category || undefined, q: search.trim() || undefined }, 20, skip);
      if (version !== requestVersion.current) return;
      setListings(previous => append ? [...previous, ...page.listings.filter(item => !previous.some(existing => existing.id === item.id))] : page.listings);
      setNextSkip(page.nextSkip ?? skip + page.listings.length);
      setHasMore(page.hasMore);
    } catch (cause) {
      if (version === requestVersion.current) setError(cause instanceof Error ? cause.message : 'Could not load nearby listings.');
    } finally {
      if (version === requestVersion.current) { setLoading(false); setRefreshing(false); setLoadingMore(false); }
    }
  }, [location, filter, radius, category, search]);

  useEffect(() => {
    if (!location) {
      getCurrentLocation().then(loc => { setLocation(loc); updateNeighborhood(loc).catch(() => {}); })
        .catch(cause => { setError(cause instanceof Error ? cause.message : 'Enable location to browse nearby items.'); setLoading(false); });
      return;
    }
    const timer = setTimeout(() => { setLoading(true); setHasMore(true); setNextSkip(0); void load(location, 0, false); }, 250);
    return () => clearTimeout(timer);
  }, [location, filter, radius, category, search, load]);

  useEffect(() => { fetchSavedListings().then(saved => setSavedIds(new Set(saved.map(item => item.id)))).catch(() => {}); }, []);

  const loadMore = () => {
    if (!loading && !loadingMore && hasMore && location) { setLoadingMore(true); void load(location, nextSkip, true); }
  };
  const refresh = async () => {
    setRefreshing(true);
    try { const next = await getCurrentLocation(); setLocation(next); await updateNeighborhood(next); if (next.latitude === location?.latitude && next.longitude === location?.longitude) await load(next); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not refresh location.'); setRefreshing(false); }
  };
  const saveSearch = async () => {
    if (!location) return Alert.alert('Location needed', 'Set your neighborhood before saving a search.');
    if (search.trim().length < 2) return router.push('/search/saved');
    try { await createSavedSearch({ query: search.trim(), category, maxDistance: radius, location }); Alert.alert('Search saved', 'We’ll alert you when a matching item is listed nearby.'); }
    catch (cause) { Alert.alert('Could not save search', cause instanceof Error ? cause.message : 'Please try again.'); }
  };
  const toggleSave = async (listing: Listing) => {
    try { const nowSaved = await toggleSavedListing(listing); setSavedIds(previous => { const next = new Set(previous); if (nowSaved) next.add(listing.id); else next.delete(listing.id); return next; }); }
    catch { Alert.alert('Could not save listing', 'Please try again.'); }
  };
  const startBundle = () => {
    if (!selected.length) return router.push('/(tabs)/bundle');
    router.push({ pathname: '/(tabs)/bundle', params: { requested: JSON.stringify(selected) } });
  };
  const suggestions = search.trim() ? listings.filter(item => !selected.includes(item.title)).slice(0, 4) : [];
  const openRadar = () => {
    if (!location) return Alert.alert('Location needed', 'Set your neighborhood location to start the radar.');
    router.push({ pathname: '/radar', params: { radius: String(radius), lat: String(location.latitude), lng: String(location.longitude), locality: location.localityName, transactionType: filter === 'rent' ? 'rent' : filter === 'swap' ? 'swap' : '', q: search.trim() } } as unknown as Href);
  };

  return <View style={{ flex: 1, backgroundColor: colors.surfaceBase }}>
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 56, paddingBottom: 128 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.mint} />} keyboardShouldPersistTaps="handled">
      <View style={{ position: 'absolute', right: -85, top: -100, width: 240, height: 240, borderRadius: 140, backgroundColor: colors.glow, opacity: 0.10 }} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 23 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose your neighborhood" onPress={async () => { try { const next = await getCurrentLocation(); setLocation(next); await updateNeighborhood(next); } catch (cause) { Alert.alert('Location unavailable', cause instanceof Error ? cause.message : 'Please try again.'); } }} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 }}>
          <View style={{ height: 38, width: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="location" size={18} color={colors.mint} /></View>
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>{location?.localityName || 'Choose your neighborhood'}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>Within {radius} km · Pune, MH</Text></View>
          <Ionicons name="chevron-down" size={15} color={colors.muted} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => Alert.alert('Notifications', 'You’re all caught up.')} style={{ width: 38, height: 38, borderRadius: 20, backgroundColor: colors.surfaceCard, alignItems: 'center', justifyContent: 'center', borderColor: colors.borderSubtle, borderWidth: 1 }}><Ionicons name="notifications-outline" size={18} color={colors.ink} /><View style={{ position: 'absolute', right: 9, top: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mint, borderWidth: 1, borderColor: colors.surfaceCard }} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={() => router.push('/(tabs)/profile')}><View style={{ width: 38, height: 38, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.surfaceBase, fontWeight: '900', fontSize: 15 }}>{(getSession()?.user.username ?? 'A').slice(0, 1).toUpperCase()}</Text></View></Pressable>
        </View>
      </View>

      <Text style={{ color: colors.ink, fontSize: 29, lineHeight: 35, fontWeight: '900', letterSpacing: -0.6 }}>Find, Buy, Sell, Rent{ '\n' }or Exchange <Text style={{ color: colors.mint }}>Locally</Text></Text>
      <Text style={{ fontSize: 12, color: colors.muted, marginTop: 7, marginBottom: 17 }}>Things, people and deals around you.</Text>

      <View style={{ minHeight: 52, borderRadius: 17, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', paddingLeft: 13, paddingRight: 6, marginBottom: 16 }}>
        <Ionicons name="search-outline" size={19} color={colors.muted} />
        <View style={{ flex: 1, marginLeft: 7 }}><SearchFilter value={search} onChangeText={setSearch} onSubmit={setSearch} placeholder="Search for items, brands or categories..." inputStyle={{ color: colors.ink }} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Visual search" onPress={openRadar} style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="scan-outline" size={18} color={colors.mint} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {quickActions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={() => action.filter === 'sell' ? router.push('/listing/create') : setFilter(action.filter)} style={{ flexGrow: 1, flexBasis: '22%', minWidth: 70, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 16, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}><Ionicons name={action.icon} size={20} color={colors.mint} /><Text style={{ fontSize: 10, color: colors.ink, fontWeight: '800', marginTop: 6 }}>{action.label}</Text></Pressable>)}
      </View>

      <RadiusSlider value={radius} onChange={value => { setRadius(value); updateRadiusPreference(value).catch(cause => setError(cause.message)); }} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingVertical: 2, marginBottom: 18 }}>
        {categories.map(item => {
          const active = item.label !== 'More' && category === item.label;
          return <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => item.label === 'More' ? Alert.alert('More categories', 'Search by typing a category or item name.') : setCategory(active ? '' : item.label)} style={{ width: 62, alignItems: 'center' }}>
            <View style={{ width: 48, height: 48, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.mint : colors.surfaceCard, borderColor: active ? colors.mint : colors.borderSubtle, borderWidth: 1 }}><Ionicons name={item.icon} size={20} color={active ? colors.surfaceBase : colors.ink} /></View>
            <Text numberOfLines={1} style={{ marginTop: 7, fontSize: 9, fontWeight: '700', color: active ? colors.mint : colors.muted }}>{item.label}</Text>
          </Pressable>;
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row', borderRadius: 16, backgroundColor: colors.surfaceCard, padding: 4, borderWidth: 1, borderColor: colors.borderSubtle, marginBottom: 20 }}>
        {(['feed', 'map'] as ViewMode[]).map(mode => <Pressable key={mode} accessibilityRole="tab" accessibilityState={{ selected: view === mode }} onPress={() => setView(mode)} style={{ flex: 1, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: view === mode ? colors.mint : 'transparent' }}><Text style={{ fontSize: 11, fontWeight: '900', color: view === mode ? colors.surfaceBase : colors.muted }}>{mode === 'feed' ? 'Feed' : 'Map'}</Text></Pressable>)}
        <Pressable accessibilityRole="tab" accessibilityLabel="AR Radar" onPress={openRadar} style={{ flex: 1, height: 39, borderRadius: 12, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="scan-outline" size={14} color={colors.muted} /><Text style={{ fontSize: 11, fontWeight: '800', color: colors.muted }}>AR Radar</Text></Pressable>
      </View>

      {suggestions.length > 0 && <View style={{ backgroundColor: colors.surfaceCard, borderRadius: 15, borderWidth: 1, borderColor: colors.borderSubtle, marginBottom: 14, overflow: 'hidden' }}>{suggestions.map(item => <Pressable key={item.id} onPress={() => { setSelected(previous => previous.includes(item.title) ? previous : [...previous, item.title]); setSearch(''); }} style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Ionicons name="search-outline" size={15} color={colors.muted} /><View style={{ flex: 1 }}><Text style={{ fontSize: 13, fontWeight: '800', color: colors.ink }}>{item.title}</Text><Text style={{ fontSize: 10, color: colors.muted, marginTop: 2 }}>{item.category} · {item.location.localityName}</Text></View><Text style={{ fontSize: 11, color: colors.mint, fontWeight: '900' }}>ADD</Text></Pressable>)}</View>}

      {selected.length > 0 && <View style={{ padding: 13, backgroundColor: colors.lime, borderRadius: 15, marginBottom: 14 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontSize: 12, fontWeight: '900', color: colors.ink }}>Your exchange set · {selected.length}</Text><Pressable onPress={startBundle}><Text style={{ fontSize: 12, fontWeight: '900', color: colors.mint }}>Find a match →</Text></Pressable></View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 }}>{selected.map(name => <Pressable key={name} onPress={() => setSelected(previous => previous.filter(item => item !== name))} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 99, backgroundColor: colors.surfaceCard, flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ fontSize: 11, color: colors.ink }}>{name}</Text><Ionicons name="close-circle" size={14} color={colors.muted} /></Pressable>)}</View></View>}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 }}><View><Text style={{ fontSize: 18, fontWeight: '900', color: colors.ink }}>Around the Corner</Text><Text style={{ fontSize: 10, color: colors.muted, marginTop: 4 }}>Items within {radius} km of you</Text></View><Pressable accessibilityRole="button" onPress={() => { setFilter('all'); setCategory(''); setView('feed'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Text style={{ color: colors.mint, fontSize: 11, fontWeight: '800' }}>View all</Text><Ionicons name="arrow-forward" size={13} color={colors.mint} /></Pressable></View>

      {!!error && <View style={{ padding: 12, backgroundColor: colors.alertSurface, borderRadius: 13, marginBottom: 12 }}><Text style={{ fontSize: 12, color: colors.alertText }}>{error}</Text><Pressable onPress={() => void load()} style={{ paddingTop: 7 }}><Text style={{ color: colors.mint, fontWeight: '800' }}>Try again</Text></Pressable></View>}
      {loading && listings.length === 0 ? <View style={{ padding: 30, alignItems: 'center' }}><ActivityIndicator color={colors.mint} /><Text style={{ color: colors.muted, marginTop: 10 }}>Finding nearby listings…</Text></View>
        : listings.length === 0 ? <EmptyState icon="search-outline" title={search.trim() ? 'No matching listings' : 'Nothing nearby yet'} subtitle={search.trim() ? 'Try another search or category.' : 'Try a wider radius or list the first item in your neighborhood.'} actionLabel={search.trim() ? 'Clear search' : 'List an item'} onAction={() => search.trim() ? setSearch('') : router.push('/listing/create')} />
            : view === 'map' && location ? <NearbyMap listings={listings} location={location} radius={radius} onSelect={id => router.push(`/listing/${id}`)} />
            : <FlatList horizontal data={listings} keyExtractor={item => item.id} renderItem={({ item }) => <ListingCard listing={item} saved={savedIds.has(item.id)} onToggleSave={toggleSave} onPress={() => router.push(`/listing/${item.id}`)} />} ItemSeparatorComponent={() => <View style={{ width: 11 }} />} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 6 }} />}
      {hasMore && listings.length > 0 && <Pressable accessibilityRole="button" onPress={loadMore} disabled={loadingMore} style={{ alignSelf: 'center', marginTop: 14, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard }}><Text style={{ color: colors.mint, fontSize: 11, fontWeight: '800' }}>{loadingMore ? 'Loading…' : 'Load more nearby'}</Text></Pressable>}
      {view === 'feed' && listings.length >= 8 && <AdBanner />}
    </ScrollView>
    <Pressable accessibilityRole="button" accessibilityLabel="Create a listing" onPress={() => router.push('/listing/create')} style={{ position: 'absolute', bottom: 94, right: 18, width: 54, height: 54, borderRadius: 18, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', elevation: 5, shadowColor: colors.glow, shadowOpacity: 0.3, shadowRadius: 12 }}><Ionicons name="add" size={27} color={colors.surfaceBase} /></Pressable>
  </View>;
}

function NearbyMap({ listings, location, radius, onSelect }: { listings: Listing[]; location: NeighborhoodLocation; radius: number; onSelect: (id: string) => void }) {
  return <View style={{ height: 260, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surfaceCard, borderColor: colors.borderSubtle, borderWidth: 1 }}>
    <View pointerEvents="none" style={{ position: 'absolute', left: -10, right: -10, top: 52, height: 24, backgroundColor: colors.surfaceElevated, transform: [{ rotate: '-17deg' }] }} />
    <View pointerEvents="none" style={{ position: 'absolute', left: '31%', top: -25, height: 330, width: 22, backgroundColor: colors.surfaceElevated, transform: [{ rotate: '24deg' }] }} />
    <View pointerEvents="none" style={{ position: 'absolute', left: '68%', top: -25, height: 330, width: 14, backgroundColor: colors.surfaceElevated, transform: [{ rotate: '24deg' }] }} />
    <View style={{ position: 'absolute', left: '44%', top: '42%', width: 42, height: 42, borderRadius: 24, backgroundColor: colors.mint, borderWidth: 4, borderColor: colors.surfaceBase, alignItems: 'center', justifyContent: 'center', zIndex: 4 }}><Ionicons name="location" size={18} color={colors.surfaceBase} /></View>
    {listings.slice(0, 12).map((listing, index) => {
      const longitudeDelta = listing.location.longitude - location.longitude;
      const latitudeDelta = listing.location.latitude - location.latitude;
      const x = Math.max(7, Math.min(88, 50 + longitudeDelta * 111 * 50 / Math.max(1, radius)));
      const y = Math.max(9, Math.min(83, 50 - latitudeDelta * 111 * 50 / Math.max(1, radius)));
      return <Pressable key={listing.id} accessibilityRole="button" accessibilityLabel={`Open ${listing.title} on map`} onPress={() => onSelect(listing.id)} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, zIndex: 5, width: 29, height: 29, borderRadius: 16, backgroundColor: colors.surfaceBase, borderWidth: 2, borderColor: colors.mint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={index % 2 ? 'pricetag' : 'home'} size={13} color={colors.mint} /></Pressable>;
    })}
    <View style={{ position: 'absolute', left: 13, bottom: 12, backgroundColor: colors.surfaceBase, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7 }}><Text style={{ fontSize: 10, fontWeight: '800', color: colors.ink }}>{location.localityName} · {listings.length} nearby</Text></View>
  </View>;
}
