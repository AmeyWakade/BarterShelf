import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Appearance, Pressable, RefreshControl, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors } from '@/components/ui';
import { UserAvatar } from '@/components/UserAvatar';
import { RadiusSlider } from '@/components/RadiusSlider';
import { fetchBlockedUsers, fetchMyListings, fetchSalesSummary, getSession, refreshCurrentUser, signOutSession, unblockUser, updateNeighborhood, updateRadiusPreference } from '@/services/api';
import { unregisterDeviceForPushNotifications } from '@/services/notifications';
import { logOutPurchases } from '@/services/purchases';
import { getCurrentLocation } from '@/services/location';
import type { AppUser } from '@/types';

type Theme = 'system' | 'light' | 'dark';
const appearanceOptions: { value: Theme; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { value: 'system', icon: 'phone-portrait-outline' }, { value: 'light', icon: 'sunny-outline' }, { value: 'dark', icon: 'moon-outline' },
];

export default function Profile() {
  const [user, setUser] = useState<AppUser | undefined>(getSession()?.user);
  const [theme, setTheme] = useState<Theme>('dark');
  const [radius, setRadius] = useState(user?.radiusPreference ?? 3);
  const [locationBusy, setLocationBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [listingCount, setListingCount] = useState(0);
  const [handoffCount, setHandoffCount] = useState(0);
  const [blockedUsers, setBlockedUsers] = useState<{ id: string; username: string }[]>([]);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const settingsTop = useRef(0);

  const refreshAccountData = useCallback(async () => {
    setRefreshing(true);
    setProfileError('');
    const results = await Promise.allSettled([refreshCurrentUser(), fetchMyListings(), fetchSalesSummary(), fetchBlockedUsers()]);
    const [userResult, listingsResult, salesResult, blockedResult] = results;
    if (userResult.status === 'fulfilled' && userResult.value) {
      setUser(userResult.value);
      setRadius(userResult.value.radiusPreference);
    } else if (userResult.status === 'rejected') setProfileError('Some profile details could not be refreshed. Pull down to try again.');
    if (listingsResult.status === 'fulfilled') setListingCount(listingsResult.value.length);
    if (salesResult.status === 'fulfilled') setHandoffCount(salesResult.value.pendingPickup);
    if (blockedResult.status === 'fulfilled') setBlockedUsers(blockedResult.value);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => {
    setUser(getSession()?.user);
    void refreshAccountData();
    AsyncStorage.getItem('bartershelf.theme').then(value => {
      const savedTheme: Theme = value === 'light' || value === 'system' || value === 'dark' ? value : 'dark';
      setTheme(savedTheme);
      Appearance.setColorScheme(savedTheme === 'system' ? 'unspecified' : savedTheme);
    }).catch(() => {});
  }, [refreshAccountData]));

  async function chooseTheme(value: Theme) {
    const previous = theme;
    setTheme(value);
    setThemeBusy(true);
    Appearance.setColorScheme(value === 'system' ? 'unspecified' : value);
    void Haptics.selectionAsync();
    try { await AsyncStorage.setItem('bartershelf.theme', value); }
    catch { setTheme(previous); Appearance.setColorScheme(previous === 'system' ? 'unspecified' : previous); Alert.alert('Theme not saved', 'Please check device storage and try again.'); }
    finally { setThemeBusy(false); }
  }

  async function updateLocation() {
    setLocationBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const location = await getCurrentLocation();
      const updated = await updateNeighborhood(location);
      setUser(updated);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Neighborhood updated', location.localityName);
    } catch (error) {
      Alert.alert('Could not update location', error instanceof Error ? error.message : 'Please try again.');
    } finally { setLocationBusy(false); }
  }

  async function updateRadius(value: number) {
    const previous = radius;
    setRadius(value);
    void Haptics.selectionAsync();
    try { await updateRadiusPreference(value); }
    catch (error) { setRadius(previous); Alert.alert('Could not save radius', error instanceof Error ? error.message : 'Please try again.'); }
  }

  async function signOut() {
    setSigningOut(true);
    try { await unregisterDeviceForPushNotifications(); await signOutSession(); await logOutPurchases().catch(() => {}); router.replace('/auth'); }
    catch (error) { Alert.alert('Could not sign out', error instanceof Error ? error.message : 'Please try again.'); setSigningOut(false); }
  }

  const roleLabel = user?.role === 'vendor' ? 'Local Vendor' : user?.role === 'individual_seller' ? 'Regular Seller' : user?.role === 'admin' ? 'Administrator' : 'Community Member';
  const isVerified = Boolean(user?.isVerified || user?.vendorVerified);
  const rating = (user?.averageRating ?? 0).toFixed(1);

  return <ScrollView ref={scrollRef} style={{ flex: 1, backgroundColor: colors.surfaceBase }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 54, paddingBottom: 132 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refreshAccountData()} tintColor={colors.mint} />}>
    <View pointerEvents="none" style={{ position: 'absolute', right: -90, top: -112, width: 245, height: 245, borderRadius: 130, backgroundColor: colors.glow, opacity: 0.11 }} />

    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="layers" size={18} color={colors.mint} /></View><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900', letterSpacing: -0.3 }}>BarterShelf</Text></View>
      <View style={{ flexDirection: 'row', gap: 9 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Notification preferences" onPress={() => Alert.alert('Notifications', 'Chat updates are delivered through device notifications. Manage saved-search alerts here.', [{ text: 'Saved search alerts', onPress: () => router.push('/search/saved') }, { text: 'Close', style: 'cancel' }])} style={styles.utilityButton}><Ionicons name="notifications-outline" size={18} color={colors.ink} /><View style={{ position: 'absolute', right: 8, top: 7, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mint, borderWidth: 1, borderColor: colors.surfaceCard }} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Scroll to account settings" onPress={() => scrollRef.current?.scrollTo({ y: settingsTop.current, animated: true })} style={styles.utilityButton}><Ionicons name="settings-outline" size={18} color={colors.ink} /></Pressable>
      </View>
    </View>

    <Text style={{ color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: '900', letterSpacing: -0.7, marginTop: 25 }}>A little closer.</Text>
    <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 20 }}>Manage your profile, preferences and BarterShelf experience.</Text>

    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 }}>
      <UserAvatar name={user?.username ?? 'Neighbor'} imageUrl={user?.avatarUrl} isVerified={isVerified} size={78} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ color: colors.ink, fontSize: 17, fontWeight: '900' }}>{user?.username ?? 'Neighbor'}</Text>
        <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{user?.email ?? ' '}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 99, backgroundColor: colors.lime }}><Ionicons name="storefront-outline" size={11} color={colors.mint} /><Text style={{ color: colors.mint, fontSize: 9, fontWeight: '800' }}>{roleLabel}</Text></View>
          <Text accessibilityLabel={`Seller rating ${rating} out of five from ${user?.reviewCount ?? 0} reviews`} style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}><Text style={{ color: colors.mint }}>★</Text> {rating} · {user?.reviewCount ?? 0} reviews</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/settings/profile')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: colors.borderSubtle }}><Ionicons name="pencil-outline" size={12} color={colors.mint} /><Text style={{ color: colors.mint, fontSize: 9, fontWeight: '800' }}>Edit Profile</Text></Pressable>
    </View>

    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20, borderRadius: 19, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, paddingVertical: 15 }}>
      <Stat icon="cube-outline" value={String(listingCount)} label="Listings" onPress={() => router.push('/dashboard/sales')} />
      <View style={styles.statDivider} />
      <Stat icon="hand-left-outline" value={String(handoffCount)} label="Handoffs" onPress={() => router.push('/(tabs)/handoffs')} />
      <View style={styles.statDivider} />
      <Stat icon="star-outline" value={String(user?.reviewCount ?? 0)} label="Reviews" onPress={() => Alert.alert('Reviews', `${user?.reviewCount ?? 0} neighbor reviews · ${rating} average rating.`)} />
    </View>

    {!!profileError && <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/profile')} style={{ marginTop: 12, padding: 11, borderRadius: 13, backgroundColor: colors.warning }}><Text style={{ color: colors.alertText, fontSize: 11 }}>{profileError}</Text></Pressable>}

    <PreferenceCard icon="location-outline" title="MY NEIGHBORHOOD">
      <Pressable accessibilityRole="button" onPress={updateLocation} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}><Text numberOfLines={1} style={{ flex: 1, color: colors.ink, fontSize: 14, fontWeight: '900' }}>{user?.location?.localityName ?? 'Set your neighborhood'}</Text><Ionicons name="chevron-forward" size={17} color={colors.muted} /></Pressable>
      <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 16, marginTop: 7 }}>Your precise coordinates are used for nearby search and are never shown on public listings.</Text>
      <Pressable accessibilityRole="button" disabled={locationBusy} onPress={() => void updateLocation()} style={{ minHeight: 47, borderRadius: 14, backgroundColor: colors.mint, marginTop: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: locationBusy ? 0.7 : 1 }}>{locationBusy ? <ActivityIndicator color={colors.surfaceBase} /> : <Ionicons name="navigate-outline" size={16} color={colors.surfaceBase} />}<Text style={{ color: colors.surfaceBase, fontWeight: '900', fontSize: 12 }}>{locationBusy ? 'Updating location…' : 'Update my location'}</Text></Pressable>
    </PreferenceCard>

    <PreferenceCard icon="moon-outline" title="Appearance" subtitle="Choose a theme or follow your device setting.">
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: colors.surfaceBase, marginTop: 14, borderWidth: 1, borderColor: colors.borderSubtle }}>
        {appearanceOptions.map(option => {
          const active = theme === option.value;
          return <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected: active, disabled: themeBusy }} disabled={themeBusy} onPress={() => void chooseTheme(option.value)} style={{ flex: 1, minHeight: 40, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: active ? colors.mint : 'transparent' }}><Ionicons name={option.icon} size={14} color={active ? colors.surfaceBase : colors.muted} /><Text style={{ color: active ? colors.surfaceBase : colors.muted, fontSize: 10, fontWeight: '900' }}>{option.value[0].toUpperCase() + option.value.slice(1)}</Text></Pressable>;
        })}
      </View>
    </PreferenceCard>

    <PreferenceCard icon="locate-outline" title="Discovery radius" subtitle="Control how far you want to see items from you." trailing={`${radius} km`}>
      <RadiusSlider value={radius} contained onChange={value => void updateRadius(value)} />
    </PreferenceCard>

    <View onLayout={event => { settingsTop.current = event.nativeEvent.layout.y; }} style={{ marginTop: 9, padding: 15, borderRadius: 19, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginBottom: 6 }}>ACCOUNT SETTINGS</Text>
      <AccountRow icon="person-outline" title="Personal information" subtitle="Update your username and profile photo." onPress={() => router.push('/settings/profile')} />
      <AccountRow icon="notifications-outline" title="Notifications" subtitle="Manage saved-search alerts and device notifications." onPress={() => router.push('/search/saved')} />
      <AccountRow icon="shield-checkmark-outline" title="Privacy & Security" subtitle="Control your data, visibility and account safety." onPress={() => router.push('/settings/privacy')} />
      <AccountRow icon="bookmark-outline" title="Saved listings & searches" subtitle="Return to items and searches you have saved." onPress={() => router.push('/(tabs)/saved')} />
      <AccountRow icon="cash-outline" title="Sales & handoffs" subtitle="Manage listings, earnings and pickup requests." onPress={() => router.push('/dashboard/sales')} />
      <AccountRow icon="analytics-outline" title="Seller analytics" subtitle="See how your listings are performing." onPress={() => router.push('/dashboard/analytics')} />
      <AccountRow icon="language-outline" title="Language" subtitle="Choose the language used in BarterShelf." onPress={() => router.push('/settings/language')} />
      {user?.role === 'vendor' && <AccountRow icon="card-outline" title="Vendor subscription" subtitle={user.vendorSubscriptionActive ? 'Manage your annual business plan.' : 'Activate vendor access for ₹150 per year.'} onPress={() => router.push('/vendor/subscription')} />}
      <AccountRow icon="alert-circle-outline" title="Report a transaction issue" subtitle="Get help with a pickup or exchange." onPress={() => router.push('/dispute/create')} />
      {user?.role === 'admin' && <AccountRow icon="shield-outline" title="Admin Moderation Queue" subtitle="Review reports from the community." onPress={() => router.push('/admin/reports')} />}
      {user?.role === 'admin' && <AccountRow icon="trash-outline" title="Account deletion requests" subtitle="Verify and process external deletion requests." onPress={() => router.push('/admin/deletion-requests' as Href)} />}
      {user?.role === 'admin' && <AccountRow icon="documents-outline" title="Review disputes" subtitle="Manage reported transaction disputes." onPress={() => router.push('/admin/disputes' as Href)} />}
      {blockedUsers.length > 0 && <View style={{ marginTop: 6, paddingTop: 13, borderTopWidth: 1, borderTopColor: colors.borderSubtle }}><Text style={{ color: colors.ink, fontWeight: '800', fontSize: 12, marginBottom: 7 }}>Blocked users</Text>{blockedUsers.map(person => <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}><Text style={{ color: colors.muted, fontSize: 11 }}>{person.username}</Text><Pressable accessibilityRole="button" onPress={async () => { try { await unblockUser(person.id); setBlockedUsers(current => current.filter(item => item.id !== person.id)); } catch (error) { Alert.alert('Could not unblock user', error instanceof Error ? error.message : 'Please try again.'); } }}><Text style={{ color: colors.mint, fontWeight: '800', fontSize: 10 }}>Unblock</Text></Pressable></View>)}</View>}
    </View>

    <Pressable accessibilityRole="button" disabled={signingOut} onPress={() => void signOut()} style={{ height: 50, borderRadius: 15, borderWidth: 1, borderColor: colors.borderSubtle, marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: signingOut ? 0.6 : 1 }}>{signingOut ? <ActivityIndicator color={colors.alertText} /> : <Ionicons name="log-out-outline" size={17} color={colors.alertText} />}<Text style={{ color: colors.alertText, fontWeight: '900', fontSize: 12 }}>{signingOut ? 'Logging out…' : 'Log Out'}</Text></Pressable>
  </ScrollView>;
}

function PreferenceCard({ icon, title, subtitle, trailing, children }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; subtitle?: string; trailing?: string; children: React.ReactNode }) {
  return <View style={{ marginTop: 14, padding: 15, borderRadius: 19, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
      <View style={{ width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name={icon} size={19} color={colors.mint} /></View>
      <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 13, fontWeight: '900' }}>{title}</Text>{subtitle && <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 }}>{subtitle}</Text>}</View>
      {!!trailing && <Text style={{ color: colors.mint, fontSize: 12, fontWeight: '900' }}>{trailing}</Text>}
    </View>
    {children}
  </View>;
}

function AccountRow({ icon, title, subtitle, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; subtitle: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, paddingVertical: 9 }}>
    <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={16} color={colors.mint} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '800' }}>{title}</Text><Text numberOfLines={1} style={{ color: colors.muted, fontSize: 9, marginTop: 3 }}>{subtitle}</Text></View>
    <Ionicons name="chevron-forward" size={15} color={colors.muted} />
  </Pressable>;
}

function Stat({ icon, value, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; value: string; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 4 }}><Ionicons name={icon} size={17} color={colors.mint} /><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900' }}>{value}</Text><Text style={{ color: colors.muted, fontSize: 9, fontWeight: '700' }}>{label}</Text></Pressable>;
}

const styles = {
  get utilityButton() { return { width: 37, height: 37, borderRadius: 13, backgroundColor: colors.surfaceCard, borderColor: colors.borderSubtle, borderWidth: 1, alignItems: 'center' as const, justifyContent: 'center' as const }; },
  get statDivider() { return { width: 1, height: 43, backgroundColor: colors.borderSubtle }; },
};
