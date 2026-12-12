import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Field } from '@/components/ui';
import { ImageUploader } from '@/components/ImageUploader';
import { createDispute, fetchMyDisputes, fetchMyTransactions, uploadImages } from '@/services/api';
import { formatCurrency, formatLabel } from '@/utils/formatters';

type TransactionOption = { id: string; title: string; status: string; type: string; amount: number };

export default function CreateDispute() {
  const params = useLocalSearchParams<{ transactionId?: string }>();
  const [transactions, setTransactions] = useState<TransactionOption[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [disputes, setDisputes] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const [transactionResult, disputeResult] = await Promise.all([fetchMyTransactions(), fetchMyDisputes()]);
      const options = transactionResult.transactions.filter(item => ['approved', 'completed'].includes(item.status)).map(item => {
        const listing = item.listingId && typeof item.listingId === 'object' ? item.listingId : {};
        return { id: String(item._id ?? item.id), title: listing.title ?? 'Neighborhood item', status: item.status, type: item.type, amount: item.amount };
      });
      setTransactions(options); setDisputes(disputeResult.disputes);
      setSelectedId(current => options.some(item => item.id === current) ? current : options.find(item => item.id === params.transactionId)?.id ?? '');
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load your transaction history.'); }
    finally { setLoading(false); }
  }, [params.transactionId]);
  useEffect(() => { void load(); }, [load]);

  async function submit() {
    if (!selectedId) return Alert.alert('Select a transaction', 'Choose the approved or completed transaction this dispute concerns.');
    if (reason.trim().length < 10) return Alert.alert('Add more detail', 'Describe the issue in at least 10 characters.');
    setBusy(true);
    try {
      const evidenceImages = await uploadImages(photos);
      await createDispute({ transactionId: selectedId, reason: reason.trim(), evidenceImages });
      setReason(''); setPhotos([]);
      Alert.alert('Dispute opened', 'Your ticket has been sent to the BarterShelf team for review.');
      await load();
    } catch (cause) { Alert.alert('Could not open dispute', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 21, paddingTop: 58, paddingBottom: 40, backgroundColor: colors.cream }}>
    <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 }}><Ionicons name="arrow-back" size={21} color={colors.ink} /><Text style={{ color: colors.ink, fontWeight: '800' }}>Back</Text></Pressable>
    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>HELP & SAFETY</Text>
    <Text style={{ color: colors.ink, fontSize: 27, fontWeight: '900', marginTop: 6 }}>Dispute center</Text>
    <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 7, marginBottom: 18 }}>Open a ticket about rental damage, a meetup, or another issue involving an approved or completed transaction.</Text>
    {loading ? <ActivityIndicator color={colors.green} /> : error ? <View style={{ padding: 12, backgroundColor: colors.alertSurface, borderRadius: 13 }}><Text accessibilityRole="alert" style={{ color: colors.alertText }}>{error}</Text><Pressable onPress={() => { setLoading(true); void load(); }}><Text style={{ color: colors.green, fontWeight: '800', marginTop: 10 }}>Retry</Text></Pressable></View> : <>
      <View style={{ padding: 16, borderRadius: 18, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }}>
        <Text style={{ color: colors.ink, fontWeight: '900', fontSize: 14 }}>Choose a transaction</Text>
        {transactions.length === 0 ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 10 }}>Disputes can be opened after a seller approves a pickup request.</Text> : transactions.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ selected: selectedId === item.id }} onPress={() => setSelectedId(item.id)} style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: selectedId === item.id ? colors.green : colors.line, backgroundColor: selectedId === item.id ? colors.lime : colors.cream, marginTop: 9 }}><Text style={{ color: colors.ink, fontSize: 13, fontWeight: '800' }}>{item.title}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 4 }}>{formatLabel(item.type)} · {formatLabel(item.status)} · {formatCurrency(item.amount)}</Text></Pressable>)}
        <Field label="Describe the issue" value={reason} onChangeText={setReason} placeholder="Explain what happened and what resolution you are seeking…" multiline maxLength={2000} />
        <ImageUploader images={photos} onChange={setPhotos} max={4} />
        <Button title="Open dispute ticket" loading={busy} disabled={busy || transactions.length === 0} onPress={() => void submit()} />
      </View>
      <Text style={{ color: colors.ink, fontSize: 18, fontWeight: '900', marginTop: 24, marginBottom: 9 }}>Your tickets</Text>
      {disputes.length === 0 ? <Text style={{ color: colors.muted, fontSize: 12 }}>You have not opened a dispute.</Text> : disputes.map(item => <View key={String(item._id)} style={{ backgroundColor: colors.white, borderRadius: 14, padding: 13, marginBottom: 8 }}><Text style={{ color: colors.ink, fontWeight: '800' }}>{formatLabel(item.reason)}</Text><Text style={{ color: colors.green, fontSize: 11, fontWeight: '900', marginTop: 6 }}>{formatLabel(item.status).toUpperCase()}</Text>{item.resolutionNote ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>{item.resolutionNote}</Text> : null}</View>)}
    </>}
  </ScrollView>;
}
