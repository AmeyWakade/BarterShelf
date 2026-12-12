import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { formatLabel } from '@/utils/formatters';
import { ApiError, fetchAdminReports, getSession, moderateReport, type AdminReport, type AdminReportAction, type AdminReportStatus } from '@/services/api';

const filters: { label: string; value: AdminReportStatus }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Reviewed', value: 'reviewed' },
  { label: 'Dismissed', value: 'dismissed' },
  { label: 'All', value: 'all' },
];

export default function AdminReports() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [status, setStatus] = useState<AdminReportStatus>('pending');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const sessionUser = getSession()?.user;
  const isAdmin = sessionUser?.role === 'admin';

  const load = useCallback(async (filter = status, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const result = await fetchAdminReports(filter);
      setReports(result.reports);
      setError('');
      setAccessDenied(false);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
        setAccessDenied(true);
        setReports([]);
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not load the moderation queue.');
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

  async function act(report: AdminReport, action: AdminReportAction) {
    setBusyId(report.id);
    try {
      await moderateReport(report.id, action);
      await load(status, true);
    } catch (cause) {
      if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) setAccessDenied(true);
      Alert.alert('Moderation action failed', cause instanceof Error ? cause.message : 'Please try again.');
    } finally {
      setBusyId('');
    }
  }

  function confirmBan(report: AdminReport) {
    const user = report.targetType === 'listing' ? report.target?.ownerId : report.target?.senderId;
    Alert.alert(
      'Ban user and remove listing?',
      `This suspends ${user?.username ?? 'this user'}${report.targetType === 'listing' ? ' and deactivates their active listings' : ''}. This action cannot be automatically undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Ban & remove', style: 'destructive', onPress: () => void act(report, 'ban_user_and_remove_listing') },
      ],
    );
  }

  if (accessDenied || !isAdmin) {
    return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 26, backgroundColor: colors.cream }}>
      <Ionicons name="lock-closed-outline" size={42} color={colors.orange} />
      <Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900', marginTop: 12 }}>Access Denied</Text>
      <Text style={{ color: colors.muted, marginTop: 8, textAlign: 'center' }}>This moderation page is available only to administrators.</Text>
      <View style={{ marginTop: 16 }}><Button title="Back to home" variant="secondary" onPress={() => router.replace('/(tabs)')} /></View>
    </View>;
  }

  return <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: 58 }}>
    <View style={{ paddingHorizontal: 20, paddingBottom: 15, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>ADMIN TOOLS</Text><Text style={{ color: colors.ink, fontSize: 23, fontWeight: '900', marginTop: 3 }}>Report queue</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh report queue" onPress={() => void load(status, true)} style={{ padding: 8 }}><Ionicons name="refresh" size={20} color={colors.green} /></Pressable>
    </View>
    <View style={{ flexDirection: 'row', paddingHorizontal: 16, gap: 7, paddingBottom: 12 }}>
      {filters.map(filter => <Pressable key={filter.value} accessibilityRole="tab" accessibilityState={{ selected: status === filter.value }} onPress={() => setStatus(filter.value)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: status === filter.value ? colors.green : colors.white, borderWidth: 1, borderColor: status === filter.value ? colors.green : colors.line }}><Text style={{ color: status === filter.value ? colors.white : colors.ink, fontSize: 11, fontWeight: '900' }}>{filter.label}</Text></Pressable>)}
    </View>
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.alertText, marginHorizontal: 20, padding: 12, backgroundColor: colors.alertSurface, borderRadius: 12 }}>{error}</Text>}
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 38 }} /> : <FlatList
      data={reports}
      keyExtractor={item => item.id}
      contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 32, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(status, true)} tintColor={colors.green} />}
      renderItem={({ item }) => <ReportCard report={item} busy={busyId === item.id} onDismiss={() => void act(item, 'dismiss')} onReview={() => void act(item, 'review')} onBan={() => confirmBan(item)} />}
      ListEmptyComponent={error ? <View style={{ alignItems: 'center', padding: 35 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>The report queue could not be loaded.</Text><View style={{ marginTop: 12 }}><Button title="Retry" variant="secondary" onPress={() => void load(status)} /></View></View> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}><Ionicons name="shield-checkmark-outline" size={42} color={colors.green} /><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 14 }}>No reports in this view</Text><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Pull down to refresh the moderation queue.</Text></View>}
    />}
  </View>;
}

function ReportCard({ report, busy, onDismiss, onReview, onBan }: { report: AdminReport; busy: boolean; onDismiss: () => void; onReview: () => void; onBan: () => void }) {
  const targetUser = report.targetType === 'listing' ? report.target?.ownerId : report.target?.senderId;
  const targetTitle = report.targetType === 'listing' ? report.target?.title : report.target?.text;
  const reason = formatLabel(report.reason);
  const canResolve = report.status === 'pending';
  return <View style={{ backgroundColor: colors.white, borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1, borderColor: colors.line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={{ color: colors.orange, fontSize: 10, fontWeight: '900', textTransform: 'uppercase', flex: 1 }}>{report.targetType.replace('_', ' ')} · {report.status} · {reason}</Text><Text style={{ color: colors.muted, fontSize: 10 }}>{new Date(report.createdAt).toLocaleDateString()}</Text></View>
    <Text style={{ color: colors.ink, fontSize: 12, marginTop: 8 }}>Target ID: {report.targetId}</Text>
    <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '900', marginTop: 8 }} numberOfLines={3}>{targetTitle || 'Reported content no longer available'}</Text>
    {!!report.target?.description && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }} numberOfLines={3}>{report.target.description}</Text>}
    {!!report.details && <Text style={{ color: colors.ink, fontSize: 12, lineHeight: 18, marginTop: 8 }}>Reporter details: {report.details}</Text>}
    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 9 }}>Reporter: {report.reporter?.username ?? 'unknown'} · {report.reporter?.email ?? 'email unavailable'} · {report.reporter?.role ?? 'role unavailable'}</Text>
    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>Reported account: {targetUser?.username ?? 'unavailable'}{targetUser?.email ? ` · ${targetUser.email}` : ''}</Text>
    {canResolve && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 }}>
      <ActionButton label="Dismiss" disabled={busy} onPress={onDismiss} />
      <ActionButton label="Mark Reviewed" disabled={busy} onPress={onReview} />
      <Pressable disabled={busy || !targetUser} onPress={onBan} style={{ backgroundColor: colors.alertSurface, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: busy || !targetUser ? 0.5 : 1 }}><Text style={{ color: colors.alertText, fontSize: 11, fontWeight: '900' }}>{busy ? 'Saving…' : 'Ban & Remove'}</Text></Pressable>
    </View>}
  </View>;
}

function ActionButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable disabled={disabled} onPress={onPress} style={{ backgroundColor: colors.lime, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: disabled ? 0.55 : 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '900' }}>{label}</Text></Pressable>;
}
