import React, { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { EmptyState } from '@/components/EmptyState';
import { SmartImage } from '@/components/SmartImage';
import { fetchMyListings, fetchSalesSummary, updateListingStatus } from '@/services/api';
import { formatCurrency, formatLabel, formatRelativeTime } from '@/utils/formatters';
import type { Listing, SalesSummary } from '@/types';

export default function SalesDashboard() {
  const [summary, setSummary] = useState<SalesSummary>();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [sales, mine] = await Promise.all([fetchSalesSummary(), fetchMyListings()]);
      setSummary(sales);
      setListings(mine);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(React.useCallback(() => { void load(); }, [load]));

  async function changeStatus(listing: Listing) {
    const status = listing.status === 'active' || listing.status === 'sold' ? 'inactive' : 'active';
    setBusyId(listing.id);
    try { await updateListingStatus(listing.id, status); await load(); }
    catch (cause) { Alert.alert('Could not update listing', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyId(''); }
  }

  const activeCount = listings.filter(item => item.status === 'active').length;
  const completedCount = summary?.transactions.filter(item => item.status === 'completed').length ?? 0;
  const recentSales = summary?.transactions.filter(item => item.status === 'completed').slice(0, 3) ?? [];

  return <ScrollView style={{ flex: 1, backgroundColor: colors.surfaceBase }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 58, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.mint} />}>
    <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 }}>SELLER SPACE</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 }}><View><Text style={{ color: colors.ink, fontSize: 28, fontWeight: '900' }}>Sales</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>Your listings and earnings at a glance.</Text></View><View style={{ width: 43, height: 43, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="stats-chart" size={20} color={colors.mint} /></View></View>

    <View style={{ backgroundColor: colors.surfaceCard, borderRadius: 23, padding: 19, marginTop: 21, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -28, top: -43, width: 130, height: 130, borderRadius: 70, backgroundColor: colors.glow, opacity: 0.12 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>COMPLETED EARNINGS</Text><Ionicons name="wallet-outline" size={18} color={colors.mint} /></View>
      <Text style={{ color: colors.mint, fontSize: 34, fontWeight: '900', marginTop: 8, fontVariant: ['tabular-nums'] }}>{formatCurrency(summary?.earnings ?? 0)}</Text>
      <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginVertical: 15 }} />
      <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/handoffs')} style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <View style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="hand-left-outline" size={18} color={colors.mint} /></View>
        <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>Pickup handoffs</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>Requests that need your attention</Text></View>
        <View style={{ minWidth: 28, height: 28, paddingHorizontal: 8, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Text style={{ color: colors.mint, fontSize: 12, fontWeight: '900' }}>{summary?.pendingPickup ?? 0}</Text></View>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Pressable>
    </View>

    <View style={{ flexDirection: 'row', gap: 10, marginTop: 11 }}>
      <Metric icon="pricetag-outline" label="Active listings" value={String(activeCount)} />
      <Metric icon="checkmark-circle-outline" label="Completed sales" value={String(completedCount)} />
    </View>

    <SectionHeader title="Your listings" subtitle={`${listings.length} total`} action="Add item" onAction={() => router.push('/listing/create')} />
    {error ? <View style={{ padding: 15, borderRadius: 16, backgroundColor: colors.alertSurface, marginTop: 12 }}><Text style={{ color: colors.alertText, fontSize: 12 }}>{error}</Text><Pressable onPress={() => void load()} style={{ paddingTop: 8 }}><Text style={{ color: colors.mint, fontWeight: '800' }}>Try again</Text></Pressable></View>
      : loading ? <View style={{ paddingVertical: 28, alignItems: 'center' }}><ActivityIndicator color={colors.mint} /><Text style={{ color: colors.muted, marginTop: 9, fontSize: 12 }}>Loading your seller space…</Text></View>
        : listings.length === 0 ? <View style={{ marginTop: 8 }}><EmptyState icon="pricetag-outline" title="Your shelf is ready" subtitle="Create your first listing and start trading with neighbors." actionLabel="Create a listing" onAction={() => router.push('/listing/create')} /></View>
          : listings.map(listing => <ListingRow key={listing.id} listing={listing} busy={busyId === listing.id} onStatusChange={() => void changeStatus(listing)} />)}

    {recentSales.length > 0 && <><SectionHeader title="Recent sales" subtitle="Your latest completed transactions" />{recentSales.map(sale => {
      const listing = typeof sale.listingId === 'object' ? sale.listingId : undefined;
      return <View key={sale.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12, borderRadius: 16, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, marginBottom: 8 }}>
        <View style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="checkmark" size={20} color={colors.mint} /></View>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>{listing?.title ?? 'Completed sale'}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{sale.buyerId?.username ?? 'Neighbor'} · {formatRelativeTime(sale.createdAt)}</Text></View>
        <Text style={{ color: colors.mint, fontSize: 12, fontWeight: '900' }}>{formatCurrency(sale.amount)}</Text>
      </View>;
    })}</>}
  </ScrollView>;
}

function Metric({ icon, label, value }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: string }) {
  return <View style={{ flex: 1, minHeight: 93, padding: 14, borderRadius: 17, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}><Ionicons name={icon} size={16} color={colors.mint} /><Text style={{ color: colors.ink, fontSize: 22, fontWeight: '900', marginTop: 7 }}>{value}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 2 }}>{label}</Text></View>;
}

function SectionHeader({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 25, marginBottom: 11 }}><View><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900' }}>{title}</Text>{subtitle && <Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{subtitle}</Text>}</View>{action && onAction && <Pressable accessibilityRole="button" onPress={onAction} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={{ color: colors.mint, fontSize: 11, fontWeight: '800' }}>{action}</Text><Ionicons name="add" size={14} color={colors.mint} /></Pressable>}</View>;
}

function ListingRow({ listing, busy, onStatusChange }: { listing: Listing; busy: boolean; onStatusChange: () => void }) {
  const active = listing.status === 'active';
  const price = listing.transactionTypes.includes('rent') ? `${formatCurrency(listing.rentalDetails?.pricePerDay ?? 0)}/day` : listing.price > 0 ? formatCurrency(listing.price) : 'Exchange';
  return <View style={{ flexDirection: 'row', gap: 11, padding: 10, borderRadius: 17, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, marginBottom: 9 }}>
    <SmartImage uri={listing.images[0]} category={listing.category} style={{ width: 66, height: 66, borderRadius: 13 }} iconSize={23} />
    <View style={{ flex: 1, justifyContent: 'center' }}>
      <Text numberOfLines={1} style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>{listing.title}</Text>
      <Text style={{ color: colors.mint, fontSize: 11, fontWeight: '900', marginTop: 4 }}>{price}</Text>
      <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 9, marginTop: 3 }}>{listing.category} · {listing.transactionTypes.map(formatLabel).join(' / ')}</Text>
    </View>
    <View style={{ alignItems: 'flex-end', justifyContent: 'center', gap: 9 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 6, height: 6, borderRadius: 4, backgroundColor: active ? colors.mint : colors.muted }} /><Text style={{ color: active ? colors.mint : colors.muted, fontSize: 9, fontWeight: '800' }}>{formatLabel(listing.status)}</Text></View>
      {(active || listing.status === 'inactive' || listing.status === 'sold') && <Pressable accessibilityRole="button" disabled={busy} onPress={onStatusChange} style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: colors.lime, opacity: busy ? 0.55 : 1 }}><Text style={{ color: colors.ink, fontSize: 9, fontWeight: '800' }}>{busy ? 'Saving…' : active ? 'Pause' : listing.status === 'sold' ? 'Archive' : 'Relist'}</Text></Pressable>}
    </View>
  </View>;
}
