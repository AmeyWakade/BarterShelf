import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/EmptyState';
import { Button, colors } from '@/components/ui';
import { approveTransaction, completeTransaction, fetchSalesSummary } from '@/services/api';
import type { SalesTransaction } from '@/types';
import { formatCurrency, formatLabel, formatRelativeTime } from '@/utils/formatters';

export default function HandoffsScreen() {
  const [transactions, setTransactions] = useState<SalesTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const summary = await fetchSalesSummary();
      setTransactions(summary.transactions.filter(item => item.status === 'pending_pickup' || item.status === 'approved'));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your handoffs.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(React.useCallback(() => { void load(); }, [load]));

  async function update(transaction: SalesTransaction, action: 'approve' | 'complete') {
    setBusyId(transaction.id);
    try {
      if (action === 'approve') await approveTransaction(transaction.id);
      else await completeTransaction(transaction.id);
      await load();
    } catch (cause) {
      Alert.alert('Could not update handoff', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  }

  const awaitingApproval = transactions.filter(item => item.status === 'pending_pickup').length;
  const readyForPickup = transactions.filter(item => item.status === 'approved').length;

  return <ScrollView style={{ flex: 1, backgroundColor: colors.surfaceBase }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 58, paddingBottom: 38 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.mint} />}>
    <Text style={{ fontSize: 10, fontWeight: '900', color: colors.muted, letterSpacing: 1.4 }}>PICKUP COORDINATION</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 }}><View><Text style={{ fontSize: 28, fontWeight: '900', color: colors.ink }}>Handoffs</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>Keep each neighborhood exchange on track.</Text></View><View style={{ width: 43, height: 43, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name="hand-left" size={20} color={colors.mint} /></View></View>

    <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
      <QueueMetric label="Needs approval" value={awaitingApproval} icon="time-outline" />
      <QueueMetric label="Ready to meet" value={readyForPickup} icon="checkmark-circle-outline" />
    </View>

    <View style={{ flexDirection: 'row', gap: 10, padding: 14, backgroundColor: colors.surfaceCard, borderRadius: 17, borderWidth: 1, borderColor: colors.borderSubtle, marginTop: 12, marginBottom: 23 }}><Ionicons name="shield-checkmark-outline" size={19} color={colors.mint} /><Text style={{ flex: 1, color: colors.muted, fontSize: 10, lineHeight: 16 }}>Confirm pickup details in chat, meet somewhere safe, then mark the handoff complete.</Text></View>

    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 11 }}><View><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900' }}>Open pickups</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{transactions.length} {transactions.length === 1 ? 'request' : 'requests'} in progress</Text></View><Pressable accessibilityRole="button" onPress={() => { setRefreshing(true); void load(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingBottom: 3 }}><Ionicons name="refresh" size={13} color={colors.mint} /><Text style={{ color: colors.mint, fontSize: 10, fontWeight: '800' }}>Refresh</Text></Pressable></View>

    {error ? <View style={{ padding: 14, borderRadius: 15, backgroundColor: colors.alertSurface, marginTop: 8 }}><Text style={{ color: colors.alertText, fontSize: 12 }}>{error}</Text><Pressable onPress={() => void load()} style={{ paddingTop: 8 }}><Text style={{ color: colors.mint, fontWeight: '800' }}>Try again</Text></Pressable></View>
      : loading ? <View style={{ alignItems: 'center', paddingVertical: 32 }}><ActivityIndicator color={colors.mint} /><Text style={{ color: colors.muted, fontSize: 12, marginTop: 9 }}>Loading pickup requests…</Text></View>
        : transactions.length === 0 ? <EmptyState icon="checkmark-circle-outline" title="All caught up" subtitle="New pickup requests will appear here. You can arrange details with the other person in chat." />
          : transactions.map(transaction => <HandoffCard key={transaction.id} transaction={transaction} busy={busyId === transaction.id} onAction={action => void update(transaction, action)} />)}
  </ScrollView>;
}

function QueueMetric({ label, value, icon }: { label: string; value: number; icon: React.ComponentProps<typeof Ionicons>['name'] }) {
  return <View style={{ flex: 1, padding: 14, borderRadius: 17, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>{label}</Text><Ionicons name={icon} size={15} color={colors.mint} /></View><Text style={{ color: colors.ink, fontSize: 25, fontWeight: '900', marginTop: 8 }}>{value}</Text></View>;
}

function HandoffCard({ transaction, busy, onAction }: { transaction: SalesTransaction; busy: boolean; onAction: (action: 'approve' | 'complete') => void }) {
  const listing = typeof transaction.listingId === 'object' ? transaction.listingId : null;
  const pending = transaction.status === 'pending_pickup';
  return <View style={{ backgroundColor: colors.surfaceCard, borderRadius: 19, borderWidth: 1, borderColor: colors.borderSubtle, padding: 15, marginBottom: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}>
      <View style={{ width: 43, height: 43, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime }}><Ionicons name={pending ? 'time-outline' : 'hand-left-outline'} size={19} color={colors.mint} /></View>
      <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: colors.ink, fontSize: 14, fontWeight: '900' }}>{listing?.title ?? 'Listing pickup'}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{formatLabel(transaction.type)} · {formatRelativeTime(transaction.createdAt)}</Text></View>
      <View style={{ backgroundColor: pending ? colors.warning : colors.lime, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 6 }}><Text style={{ color: pending ? colors.alertText : colors.mint, fontSize: 9, fontWeight: '900' }}>{pending ? 'REQUESTED' : 'APPROVED'}</Text></View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.borderSubtle, marginTop: 14, paddingTop: 12 }}><View><Text style={{ color: colors.muted, fontSize: 9, fontWeight: '700' }}>BUYER</Text><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '800', marginTop: 3 }}>{transaction.buyerId?.username ?? 'Neighbor'}</Text></View><View style={{ alignItems: 'flex-end' }}><Text style={{ color: colors.muted, fontSize: 9, fontWeight: '700' }}>AGREED AMOUNT</Text><Text style={{ color: colors.mint, fontSize: 13, fontWeight: '900', marginTop: 3 }}>{formatCurrency(transaction.amount)}</Text></View></View>
    <View style={{ marginTop: 13 }}><Button title={pending ? 'Approve pickup' : 'Mark handoff complete'} loading={busy} disabled={busy} onPress={() => onAction(pending ? 'approve' : 'complete')} /></View>
  </View>;
}
