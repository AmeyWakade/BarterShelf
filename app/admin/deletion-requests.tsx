import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { ApiError, fetchAdminDeletionRequests, getSession, resolveAdminDeletionRequest, type AdminDeletionAction, type AdminDeletionRequest, type AdminDeletionRequestStatus } from '@/services/api';

const filters: { label: string; value: AdminDeletionRequestStatus }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Verified', value: 'verified' },
  { label: 'All', value: 'all' },
];

export default function AdminDeletionRequests() {
  const [requests, setRequests] = useState<AdminDeletionRequest[]>([]);
  const [status, setStatus] = useState<AdminDeletionRequestStatus>('pending');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(getSession()?.user.role !== 'admin');
  const isAdmin = getSession()?.user.role === 'admin';

  const load = useCallback(async (filter = status, refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await fetchAdminDeletionRequests(filter);
      setRequests(result.requests);
      setError('');
      setAccessDenied(false);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setAccessDenied(true);
        setRequests([]);
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not load deletion requests.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [status]);

  useEffect(() => {
    if (!isAdmin) {
      setAccessDenied(true);
      setLoading(false);
      return;
    }
    void load(status);
  }, [isAdmin, load, status]);

  async function act(item: AdminDeletionRequest, action: AdminDeletionAction) {
    setBusyId(item.id);
    try {
      await resolveAdminDeletionRequest(item.id, action);
      await load(status, true);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) setAccessDenied(true);
      Alert.alert('Request action failed', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  }

  function confirmVerify(item: AdminDeletionRequest) {
    Alert.alert(
      'Verify requester identity?',
      `Only continue after confirming that ${item.email} controls the BarterShelf account email. Contacting the address and receiving a reply is one verification option. This step does not delete the account.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Identity verified', onPress: () => void act(item, 'verify') },
      ],
    );
  }

  function confirmDelete(item: AdminDeletionRequest) {
    Alert.alert(
      'Permanently delete this account?',
      `This removes ${item.email}'s BarterShelf profile, listings and photos, messages, and related account records. Before continuing, verify the requester identity and remind them that deleting BarterShelf does not cancel Google Play billing; confirm they canceled any vendor subscription in Play Store.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: () => void act(item, 'complete') },
      ],
    );
  }

  function confirmReject(item: AdminDeletionRequest) {
    Alert.alert('Reject this request?', `Reject the deletion request for ${item.email}? Use this only if the request is invalid or the requester cannot be verified.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject request', style: 'destructive', onPress: () => void act(item, 'reject') },
    ]);
  }

  if (accessDenied || !isAdmin) {
    return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 26, backgroundColor: colors.cream }}>
      <Ionicons name="lock-closed-outline" size={42} color={colors.orange} />
      <Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900', marginTop: 12 }}>Access Denied</Text>
      <Text style={{ color: colors.muted, marginTop: 8, textAlign: 'center' }}>Deletion requests contain private account details and are available only to administrators.</Text>
      <View style={{ marginTop: 16 }}><Button title="Back to home" variant="secondary" onPress={() => router.replace('/(tabs)')} /></View>
    </View>;
  }

  return <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: 58 }}>
    <View style={{ paddingHorizontal: 20, paddingBottom: 15, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>ADMIN TOOLS</Text><Text style={{ color: colors.ink, fontSize: 23, fontWeight: '900', marginTop: 3 }}>Deletion requests</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh deletion requests" onPress={() => void load(status, true)} style={{ padding: 8 }}><Ionicons name="refresh" size={20} color={colors.green} /></Pressable>
    </View>
    <View style={{ flexDirection: 'row', paddingHorizontal: 16, gap: 7, paddingBottom: 12 }}>
      {filters.map(filter => <Pressable key={filter.value} accessibilityRole="tab" accessibilityState={{ selected: status === filter.value }} onPress={() => setStatus(filter.value)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: status === filter.value ? colors.green : colors.white, borderWidth: 1, borderColor: status === filter.value ? colors.green : colors.line }}><Text style={{ color: status === filter.value ? colors.white : colors.ink, fontSize: 11, fontWeight: '900' }}>{filter.label}</Text></Pressable>)}
    </View>
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.alertText, marginHorizontal: 20, padding: 12, backgroundColor: colors.alertSurface, borderRadius: 12 }}>{error}</Text>}
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 38 }} /> : <FlatList
      data={requests}
      keyExtractor={item => item.id}
      contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 32, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(status, true)} tintColor={colors.green} />}
      renderItem={({ item }) => <DeletionRequestCard item={item} busy={busyId === item.id} onVerify={() => confirmVerify(item)} onReject={() => confirmReject(item)} onDelete={() => confirmDelete(item)} />}
      ListEmptyComponent={error ? <View style={{ alignItems: 'center', padding: 35 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>The deletion queue could not be loaded.</Text><View style={{ marginTop: 12 }}><Button title="Retry" variant="secondary" onPress={() => void load(status)} /></View></View> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}><Ionicons name="checkmark-done-circle-outline" size={42} color={colors.green} /><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 14 }}>No requests in this view</Text><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Pull down to refresh.</Text></View>}
    />}
  </View>;
}

function DeletionRequestCard({ item, busy, onVerify, onReject, onDelete }: { item: AdminDeletionRequest; busy: boolean; onVerify: () => void; onReject: () => void; onDelete: () => void }) {
  const pending = item.status === 'pending';
  const verified = item.status === 'verified';
  return <View style={{ backgroundColor: colors.white, borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1, borderColor: colors.line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={{ color: item.status === 'pending' ? colors.orange : colors.green, fontSize: 10, fontWeight: '900', textTransform: 'uppercase' }}>{item.status}</Text><Text style={{ color: colors.muted, fontSize: 10 }}>{new Date(item.createdAt).toLocaleDateString()}</Text></View>
    <Text selectable style={{ color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 11 }}>{item.email}</Text>
    {item.verifiedAt && <Text style={{ color: colors.muted, fontSize: 11, marginTop: 6 }}>Identity marked verified {new Date(item.verifiedAt).toLocaleString()}</Text>}
    {item.resolvedAt && <Text style={{ color: colors.muted, fontSize: 11, marginTop: 6 }}>Resolved {new Date(item.resolvedAt).toLocaleString()}</Text>}
    {(pending || verified) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 }}>
      {pending && <ActionButton label="Verify identity" disabled={busy} onPress={onVerify} />}
      {verified && <Pressable disabled={busy} onPress={onDelete} style={{ backgroundColor: colors.alertSurface, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: busy ? 0.55 : 1 }}><Text style={{ color: colors.alertText, fontSize: 11, fontWeight: '900' }}>{busy ? 'Processing…' : 'Delete account'}</Text></Pressable>}
      <Pressable disabled={busy} onPress={onReject} style={{ backgroundColor: colors.surfaceBase, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: busy ? 0.55 : 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '900' }}>Reject</Text></Pressable>
    </View>}
  </View>;
}

function ActionButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable disabled={disabled} onPress={onPress} style={{ backgroundColor: colors.lime, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: disabled ? 0.55 : 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '900' }}>{label}</Text></Pressable>;
}
