import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Field } from '@/components/ui';
import { fetchMyTransactionReview, getSession, getTransaction, setRentalDepositState, submitReview } from '@/services/api';
import type { SalesTransaction } from '@/types';

export default function TransactionDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [transaction, setTransaction] = useState<SalesTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [existingReview, setExistingReview] = useState<{ rating: number; comment: string } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!id) return;
    try {
      const result = await getTransaction(id);
      const nextTransaction = result.transaction as unknown as SalesTransaction;
      setTransaction(nextTransaction); setError('');
      const rawBuyer = nextTransaction.buyerId as unknown as { _id?: string } | string;
      const buyerId = typeof rawBuyer === 'string' ? rawBuyer : rawBuyer?._id;
      if (nextTransaction.status === 'completed' && buyerId === getSession()?.user.id) {
        const reviewResult = await fetchMyTransactionReview(id);
        setExistingReview(reviewResult.review);
      }
    }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load transaction.'); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  async function updateDeposit(state: 'held_in_escrow' | 'refunded_to_buyer' | 'deducted_for_damage') {
    if (!id) return;
    setBusy(true);
    try { const result = await setRentalDepositState(id, state); setTransaction(result.transaction as unknown as SalesTransaction); }
    catch (e) { Alert.alert('Deposit update failed', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function sendReview() {
    if (!id) return;
    setBusy(true);
    try {
      const result = await submitReview(id, rating, comment.trim());
      setExistingReview(result.review);
      Alert.alert('Review submitted', 'Your rating has updated the seller’s trust score.');
    } catch (e) { Alert.alert('Could not submit review', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  if (loading) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}><ActivityIndicator color={colors.green} /></View>;
  const currentId = getSession()?.user.id;
  const sellerId = typeof transaction?.sellerId === 'string' ? transaction.sellerId : (transaction?.sellerId as { _id?: string } | undefined)?._id;
  const rawBuyer = transaction?.buyerId as unknown as { _id?: string } | string | undefined;
  const buyerId = typeof rawBuyer === 'string' ? rawBuyer : rawBuyer?._id;
  const listing = transaction?.listingId as { title?: string; status?: string };
  const state = transaction?.depositState ?? 'not_applicable';
  return <ScrollView style={{ flex: 1, backgroundColor: colors.cream }} contentContainerStyle={{ padding: 20, paddingTop: 58, paddingBottom: 40 }}>
    <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 25 }}><Ionicons name="arrow-back" size={21} color={colors.ink} /><Text style={{ color: colors.ink, fontWeight: '800' }}>Back</Text></Pressable>
    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>TRANSACTION</Text>
    <Text style={{ color: colors.ink, fontSize: 25, fontWeight: '900', marginTop: 5 }}>{listing?.title ?? 'Neighborhood item'}</Text>
    {!!error && <Text accessibilityRole="alert" style={{ marginTop: 14, color: colors.alertText }}>{error}</Text>}
    {transaction && <View style={{ marginTop: 18, padding: 17, borderRadius: 18, backgroundColor: colors.white, gap: 12 }}>
      <Row label="Type" value={transaction.type.toUpperCase()} />
      <Row label="Amount" value={`₹${transaction.amount.toLocaleString('en-IN')}`} />
      <Row label="Status" value={transaction.status.replaceAll('_', ' ').toUpperCase()} />
      <Row label="Listing status" value={(listing?.status ?? 'active').toUpperCase()} />
      {transaction.type === 'rental' && <>
        <Row label="Security deposit" value={`₹${(transaction.depositAmount ?? 0).toLocaleString('en-IN')}`} />
        <Row label="Deposit tracking" value={state.replaceAll('_', ' ').toUpperCase()} />
      </>}
    </View>}
    {transaction?.type === 'rental' && (transaction.depositAmount ?? 0) > 0 && currentId === sellerId && <View style={{ marginTop: 18, gap: 9 }}>
      <Text style={{ fontSize: 14, fontWeight: '900', color: colors.ink }}>Update deposit tracking</Text>
      {state === 'not_collected' && <Button title={busy ? 'Updating…' : 'Mark held in escrow'} disabled={busy} onPress={() => void updateDeposit('held_in_escrow')} />}
      {state === 'held_in_escrow' && <>
        <Button title={busy ? 'Updating…' : 'Mark refunded to renter'} disabled={busy} onPress={() => void updateDeposit('refunded_to_buyer')} />
        <Button title="Record deduction for damage" disabled={busy} onPress={() => void updateDeposit('deducted_for_damage')} />
      </>}
      <Text style={{ color: colors.muted, fontSize: 11 }}>This records the deposit state. It does not move money or provide payment escrow.</Text>
    </View>}
    {transaction?.status === 'completed' && currentId === buyerId && <View style={{ marginTop: 20, padding: 17, borderRadius: 18, backgroundColor: colors.white, gap: 12 }}>
      <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '900' }}>{existingReview ? 'Your seller review' : 'Rate this seller'}</Text>
      {existingReview ? <Text style={{ color: colors.green, fontWeight: '800' }}>{'★'.repeat(existingReview.rating)}{'☆'.repeat(5 - existingReview.rating)}  {existingReview.rating}/5{existingReview.comment ? ` · ${existingReview.comment}` : ''}</Text> : <>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>{[1, 2, 3, 4, 5].map(value => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: rating === value }} accessibilityLabel={`${value} stars`} onPress={() => setRating(value)}><Text style={{ color: value <= rating ? colors.orange : colors.line, fontSize: 30 }}>★</Text></Pressable>)}</View>
        <Field label="Optional note" value={comment} onChangeText={setComment} placeholder="How did the handoff go?" multiline maxLength={1000} />
        <Button title={busy ? 'Submitting…' : 'Submit review'} disabled={busy} onPress={() => void sendReview()} />
      </>}
    </View>}
  </ScrollView>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text><Text style={{ color: colors.ink, fontSize: 12, fontWeight: '900', flexShrink: 1, textAlign: 'right' }}>{value}</Text></View>;
}
