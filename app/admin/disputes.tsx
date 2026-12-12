import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Field } from '@/components/ui';
import { fetchAdminDisputes, getSession, moderateDispute } from '@/services/api';
import { SmartImage } from '@/components/SmartImage';
import { formatLabel } from '@/utils/formatters';

export default function AdminDisputes() {
  const [disputes, setDisputes] = useState<Record<string, any>[]>([]);
  const [selected, setSelected] = useState<Record<string, any> | null>(null);
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const currentUser = getSession()?.user;
  const isAdmin = currentUser?.role === 'admin' || currentUser?.isAdmin === true;
  const load = useCallback(async () => {
    try { const result = await fetchAdminDisputes(); setDisputes(result.disputes); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load disputes.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { if (isAdmin) void load(); else setLoading(false); }, [isAdmin, load]);

  async function update(id: string, status: 'under_review' | 'resolved', resolutionNote = '') {
    setBusyId(id);
    try { await moderateDispute(id, status, resolutionNote); setDisputes(current => status === 'resolved' ? current.filter(item => String(item._id) !== id) : current.map(item => String(item._id) === id ? { ...item, status } : item)); setSelected(null); setNote(''); }
    catch (cause) { Alert.alert('Could not update dispute', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusyId(''); }
  }
  function resolve(item: Record<string, any>) {
    setSelected(item); setNote('');
  }
  if (!isAdmin) return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 25, backgroundColor: colors.cream }}><Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900' }}>Administrator access required</Text><View style={{ marginTop: 14 }}><Button title="Go back" variant="secondary" onPress={() => router.back()} /></View></View>;
  return <View style={{ flex: 1, backgroundColor: colors.cream, paddingTop: 58 }}>
    <View style={{ paddingHorizontal: 20, paddingBottom: 15, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Pressable onPress={() => router.back()}><Ionicons name="arrow-back" size={21} color={colors.ink} /></Pressable><View style={{ flex: 1 }}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>ADMIN TOOLS</Text><Text style={{ color: colors.ink, fontSize: 23, fontWeight: '900', marginTop: 3 }}>Dispute tickets</Text></View><Pressable accessibilityLabel="Refresh disputes" onPress={() => { setLoading(true); void load(); }}><Ionicons name="refresh" size={20} color={colors.green} /></Pressable></View>
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.alertText, padding: 12, marginHorizontal: 20, backgroundColor: colors.alertSurface, borderRadius: 12 }}>{error}</Text>}
    {loading ? <ActivityIndicator color={colors.green} style={{ marginTop: 35 }} /> : <ScrollView contentContainerStyle={{ padding: 17, paddingBottom: 35 }}>
      {disputes.length === 0 && !error ? <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 40 }}>No open disputes.</Text> : disputes.map(item => {
        const transaction = item.transactionId ?? {};
        const listing = transaction.listingId ?? {};
        const id = String(item._id);
        return <View key={id} style={{ padding: 15, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, marginBottom: 11 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.orange, fontSize: 10, fontWeight: '900' }}>{formatLabel(item.status).toUpperCase()}</Text><Text style={{ color: colors.muted, fontSize: 10 }}>{new Date(item.createdAt).toLocaleDateString()}</Text></View>
          <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '900', marginTop: 8 }}>{listing.title ?? 'Transaction dispute'}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>From {item.complainantId?.username ?? 'Neighbor'} · About {item.accusedId?.username ?? 'Neighbor'} · {transaction.type ?? 'transaction'}</Text>
          <Text style={{ color: colors.ink, fontSize: 13, lineHeight: 19, marginTop: 11 }}>{item.reason}</Text>
          {item.evidenceImages?.length > 0 && <ScrollView horizontal style={{ marginTop: 11 }} contentContainerStyle={{ gap: 8 }}>{item.evidenceImages.map((uri: string, index: number) => <SmartImage key={`${uri}-${index}`} uri={uri} style={{ width: 72, height: 72, borderRadius: 10 }} iconSize={20} />)}</ScrollView>}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 13 }}>
            {item.status === 'open' && <Button title={busyId === id ? 'Updating…' : 'Mark under review'} variant="secondary" disabled={Boolean(busyId)} onPress={() => void update(id, 'under_review')} />}
            <Pressable disabled={Boolean(busyId)} onPress={() => resolve(item)} style={{ flex: 1, minHeight: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.green, paddingHorizontal: 10 }}><Text style={{ color: colors.white, fontWeight: '900', fontSize: 12 }}>Resolve</Text></Pressable>
          </View>
        </View>;
      })}
    </ScrollView>}
    <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}><View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 22 }}><View style={{ padding: 20, borderRadius: 19, backgroundColor: colors.white }}><Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900' }}>Resolve dispute</Text><Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 }}>Write a brief resolution note visible to the transaction participants.</Text><Field label="Resolution note" value={note} onChangeText={setNote} placeholder="Summarize the outcome…" multiline maxLength={2000} /><View style={{ gap: 8 }}><Button title={busyId ? 'Saving…' : 'Resolve ticket'} disabled={Boolean(busyId) || note.trim().length < 10} onPress={() => selected && void update(String(selected._id), 'resolved', note.trim())} /><Button title="Cancel" variant="secondary" onPress={() => setSelected(null)} /></View></View></View></Modal>
  </View>;
}
