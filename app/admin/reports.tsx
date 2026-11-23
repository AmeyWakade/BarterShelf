import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors } from '@/components/ui';
import { fetchPendingAdminReports, getSession, moderateReport, type AdminReport } from '@/services/api';

export default function AdminReports() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const result = await fetchPendingAdminReports(); setReports(result.reports); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load the moderation queue.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(report: AdminReport, action: { status?: 'reviewed' | 'dismissed'; banUser?: boolean }) {
    setBusyId(report.id);
    try { await moderateReport(report.id, action); setReports(previous => previous.filter(item => item.id !== report.id)); }
    catch (cause) { Alert.alert('Moderation action failed', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyId(''); }
  }
  function ban(report: AdminReport) {
    const user = report.targetType === 'listing' ? report.target?.ownerId : report.target?.senderId;
    const username = user?.username ?? 'this user';
    Alert.alert('Ban user and remove listings?', `This suspends ${username}, removes all their active listings, and deletes the listing photos. This cannot be automatically undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ban & remove', style: 'destructive', onPress: () => void act(report, { banUser: true }) },
    ]);
  }
  const isAdmin = getSession()?.user.isAdmin === true;
  if (!isAdmin) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 26, backgroundColor: colors.cream }}><Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900' }}>Administrator access required</Text><Text style={{ color: colors.muted, marginTop: 8, textAlign: 'center' }}>This moderation page is available only to approved BarterShelf administrators.</Text><Button title="Go back" variant="secondary" onPress={() => router.back()} /></View>;

  return <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: 58 }}>
    <View style={{ paddingHorizontal: 20, paddingBottom: 15, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <View style={{ flex: 1 }}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>ADMIN TOOLS</Text><Text style={{ color: colors.ink, fontSize: 23, fontWeight: '900', marginTop: 3 }}>Report queue</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh report queue" onPress={() => { setLoading(true); void load(); }} style={{ padding: 8 }}><Ionicons name="refresh" size={20} color={colors.green} /></Pressable>
    </View>
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.alertText, marginHorizontal: 20, padding: 12, backgroundColor: colors.alertSurface, borderRadius: 12 }}>{error}</Text>}
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 38 }} /> : <FlatList
      data={reports}
      keyExtractor={item => item.id}
      contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 32, flexGrow: 1 }}
      renderItem={({ item }) => <ReportCard report={item} busy={busyId === item.id} onDismiss={() => void act(item, { status: 'dismissed' })} onReview={() => void act(item, { status: 'reviewed' })} onBan={() => ban(item)} />}
      ListEmptyComponent={error ? <View style={{ alignItems: 'center', padding: 35 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>The report queue could not be loaded.</Text><View style={{ marginTop: 12 }}><Button title="Retry" variant="secondary" onPress={() => { setLoading(true); void load(); }} /></View></View> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 35 }}><Ionicons name="shield-checkmark-outline" size={42} color={colors.green} /><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 14 }}>Queue is clear</Text><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>New reports will appear here for administrator review.</Text></View>}
    />}
  </View>;
}

function ReportCard({ report, busy, onDismiss, onReview, onBan }: { report: AdminReport; busy: boolean; onDismiss: () => void; onReview: () => void; onBan: () => void }) {
  const targetUser = report.targetType === 'listing' ? report.target?.ownerId : report.target?.senderId;
  const targetTitle = report.targetType === 'listing' ? report.target?.title : report.target?.text;
  const reason = report.reason.replaceAll('_', ' ');
  return <View style={{ backgroundColor: colors.white, borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1, borderColor: colors.line }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><Text style={{ color: colors.orange, fontSize: 10, fontWeight: '900', textTransform: 'uppercase' }}>{report.targetType.replace('_', ' ')} · {reason}</Text><Text style={{ color: colors.muted, fontSize: 10 }}>{new Date(report.createdAt).toLocaleDateString()}</Text></View>
    <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '900', marginTop: 10 }} numberOfLines={3}>{targetTitle || 'Reported content no longer available'}</Text>
    {!!report.target?.description && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }} numberOfLines={3}>{report.target.description}</Text>}
    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 9 }}>Reported by {report.reporter?.username ?? 'unknown user'} · Account: {targetUser?.username ?? 'unavailable'}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15 }}>
      <ActionButton label="Dismiss" disabled={busy} onPress={onDismiss} />
      <ActionButton label="Mark reviewed" disabled={busy} onPress={onReview} />
      <Pressable disabled={busy || !targetUser} onPress={onBan} style={{ backgroundColor: colors.alertSurface, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: busy || !targetUser ? 0.5 : 1 }}><Text style={{ color: colors.alertText, fontSize: 11, fontWeight: '900' }}>{busy ? 'Saving…' : 'Ban & remove listings'}</Text></Pressable>
    </View>
  </View>;
}

function ActionButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return <Pressable disabled={disabled} onPress={onPress} style={{ backgroundColor: colors.lime, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, opacity: disabled ? 0.55 : 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '900' }}>{label}</Text></Pressable>;
}
