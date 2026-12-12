import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, colors } from '@/components/ui';
import { UserAvatar } from '@/components/UserAvatar';
import { categoryIcon, SmartImage } from '@/components/SmartImage';
import { blockUser, createChat, fetchListing, getSession, startTransaction } from '@/services/api';
import { ReportModal } from '@/components/ReportModal';
import { formatCurrency, formatLabel, formatResponseTime } from '@/utils/formatters';
import type { Listing, TransactionType } from '@/types';

const modeIcon: Record<TransactionType, React.ComponentProps<typeof Ionicons>['name']> = { buy: 'pricetag', sell: 'pricetag', swap: 'repeat', rent: 'time' };

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<Listing>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reportVisible, setReportVisible] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [zoomVisible, setZoomVisible] = useState(false);
  useEffect(() => { if (id) fetchListing(id).then(setListing).catch(e => setError(e.message)); }, [id]);

  function transact(type: 'sale' | 'rental') {
    if (!listing) return;
    if (listing.ownerId === getSession()?.user.id) return Alert.alert('Your listing', 'This is one of your own items.');
    Alert.alert(type === 'sale' ? 'Request purchase' : 'Request rental', type === 'sale' ? 'Create a pending pickup request? No payment is collected in the app.' : 'Create a one-day rental pickup request? No payment is collected in the app.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', onPress: async () => {
        setBusy(true);
        try { await startTransaction(listing.id, type, type === 'rental' ? 1 : undefined); Alert.alert('Request sent', 'The seller can see this in their pickup dashboard.'); }
        catch (e) { Alert.alert('Could not send request', e instanceof Error ? e.message : 'Please try again.'); }
        finally { setBusy(false); }
      } },
    ]);
  }
  async function messageSeller() {
    if (!listing) return;
    if (listing.ownerId === getSession()?.user.id) return Alert.alert('Your listing', 'This is one of your own items.');
    setBusy(true);
    try { const chat = await createChat(listing.id); router.push(`/chat/${chat.id}`); }
    catch (e) { Alert.alert('Could not open conversation', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  function blockSeller() {
    if (!listing) return;
    Alert.alert('Block this user?', 'Their listings will be hidden from you, and messaging between your accounts will be disabled.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block user', style: 'destructive', onPress: async () => {
        try { await blockUser(listing.ownerId); Alert.alert('User blocked', 'Their listings and messages are now hidden.'); router.back(); }
        catch (e) { Alert.alert('Could not block user', e instanceof Error ? e.message : 'Please try again.'); }
      } },
    ]);
  }
  async function shareListing() {
    if (!listing) return;
    const url = `https://bartershelf.app/listing/${encodeURIComponent(listing.id)}`;
    try { await Share.share({ message: `${listing.title} on BarterShelf\n${url}`, url, title: listing.title }); }
    catch { Alert.alert('Could not share listing', 'Please try again.'); }
  }

  if (error) return <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.surfaceBase }}><Text style={{ color: colors.ink, fontWeight: '800' }}>{error}</Text><Button title="Go back" variant="secondary" onPress={() => router.back()} /></SafeAreaView>;
  if (!listing) return <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceBase }}><Text style={{ color: colors.muted }}>Loading listing…</Text></SafeAreaView>;
  const images = listing.images ?? [];
  const ownerSince = listing.ownerCreatedAt ? new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(new Date(listing.ownerCreatedAt)) : 'Recently joined';
  const rating = listing.ownerAverageRating ?? 0;

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfaceBase }} edges={['top', 'left', 'right']}>
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={{ padding: 8 }}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
      <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: colors.ink, fontSize: 14, fontWeight: '800' }}>Listing details</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Share listing" onPress={() => void shareListing()} style={{ padding: 8 }}><Ionicons name="share-outline" size={20} color={colors.green} /></Pressable>
    </View>
    <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel="Open listing image" onPress={() => images.length > 0 && setZoomVisible(true)}>
        <SmartImage uri={images[activeImage]} category={listing.category} iconSize={72} style={{ height: 300, width: '100%' }} />
        {images.length > 0 && <View style={{ position: 'absolute', right: 14, bottom: 13, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 99, backgroundColor: colors.surfaceElevated }}><Text style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>{activeImage + 1} / {images.length}</Text></View>}
      </Pressable>
      {images.length > 1 && <><View style={{ flexDirection: 'row', justifyContent: 'center', gap: 7, paddingVertical: 10 }}>{images.map((image, index) => <Pressable key={`${image}-${index}`} accessibilityRole="button" accessibilityLabel={`Show image ${index + 1}`} onPress={() => setActiveImage(index)} style={{ width: 8, height: 8, borderRadius: 5, backgroundColor: index === activeImage ? colors.green : colors.line }} />)}</View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingHorizontal: 16, paddingBottom: 5 }}>{images.map((image, index) => <Pressable key={`${image}-thumb`} onPress={() => setActiveImage(index)} style={{ borderWidth: 2, borderColor: index === activeImage ? colors.green : 'transparent', borderRadius: 12, overflow: 'hidden' }}><SmartImage uri={image} category={listing.category} iconSize={20} style={{ width: 66, height: 66 }} /></Pressable>)}</ScrollView></>}
      <View style={{ padding: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}><Text style={{ flex: 1, fontSize: 26, fontWeight: '900', color: colors.ink }}>{listing.title}</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 }}><Ionicons name={categoryIcon(listing.category)} size={16} color={colors.green} /><Text style={{ fontSize: 13, color: colors.muted }}>{listing.category} · {formatLabel(listing.conditionType)} · {listing.location.localityName || 'Nearby'}</Text></View>
        {listing.ownerId !== getSession()?.user.id && <View style={{ flexDirection: 'row', gap: 18, marginTop: 12 }}><Pressable accessibilityRole="button" onPress={() => setReportVisible(true)}><Text style={{ color: colors.green, fontWeight: '800' }}>Report listing</Text></Pressable><Pressable accessibilityRole="button" onPress={blockSeller}><Text style={{ color: colors.alertText, fontWeight: '800' }}>Block user</Text></Pressable></View>}
        <Text style={{ fontSize: 14, color: colors.ink, lineHeight: 22, marginTop: 18 }}>{listing.description || 'No description added.'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 }}>{listing.transactionTypes.map(type => <View key={type} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, backgroundColor: type === 'rent' ? colors.rent : type === 'swap' ? colors.swap : colors.verified }}><Ionicons name={modeIcon[type]} size={15} color={colors.green} /><Text style={{ fontSize: 11, fontWeight: '900', color: colors.green }}>{formatLabel(type)}</Text></View>)}</View>
        {listing.price > 0 && <Text style={{ fontSize: 23, fontWeight: '900', color: colors.green, marginTop: 20 }}>{formatCurrency(listing.price)}</Text>}
        {listing.rentalDetails && <Text style={{ fontSize: 17, fontWeight: '800', color: colors.green, marginTop: 12 }}>{formatCurrency(listing.rentalDetails.pricePerDay)} / day · {formatCurrency(listing.rentalDetails.securityDeposit)} deposit</Text>}

        <View style={{ backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, borderRadius: 18, padding: 15, marginTop: 22 }}>
          <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '900', marginBottom: 12 }}>SELLER CREDIBILITY</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <UserAvatar name={listing.ownerName} imageUrl={listing.ownerAvatarUrl} isVerified={listing.ownerVerified || listing.vendorVerified} size={52} />
            <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 15, fontWeight: '900' }}>{listing.ownerName}</Text><Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Member since {ownerSince}</Text></View>
            {(listing.ownerVerified || listing.vendorVerified) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.verified, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 99 }}><Ionicons name="shield-checkmark" size={15} color={colors.green} /><Text style={{ color: colors.green, fontSize: 10, fontWeight: '900' }}>Verified</Text></View>}
          </View>
          <View style={{ flexDirection: 'row', gap: 18, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: colors.borderSubtle }}>
            <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 13, fontWeight: '900' }}>{rating > 0 ? `★ ${rating.toFixed(1)} (${listing.ownerReviewCount ?? 0})` : 'New seller'}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>Buyer reviews</Text></View>
            <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 13, fontWeight: '900' }}>{formatResponseTime(listing.ownerResponseTimeMinutes)}</Text><Text style={{ color: colors.muted, fontSize: 10, marginTop: 3 }}>{listing.ownerResponseTimeMinutes === undefined ? 'Builds from your first exchanges' : 'Typical reply time from recent chats'}</Text></View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: colors.warning, borderRadius: 14, padding: 13, marginTop: 16 }}><Ionicons name="shield-checkmark-outline" size={20} color={colors.alertText} /><Text style={{ flex: 1, color: colors.ink, fontSize: 11, lineHeight: 17 }}>Meet in a public place, check the item before exchanging, and agree rental deposit terms in chat. BarterShelf does not hold payments or deposits.</Text></View>
        <View style={{ gap: 10, marginTop: 20 }}>
          {listing.transactionTypes.some(type => ['buy', 'sell'].includes(type)) && <Button title="Request purchase pickup" disabled={busy} loading={busy} onPress={() => transact('sale')} />}
          {listing.transactionTypes.includes('rent') && <Button title="Request 1-day rental" variant="secondary" disabled={busy} loading={busy} onPress={() => transact('rental')} />}
          {(listing.transactionTypes.includes('swap') || listing.transactionTypes.includes('rent') || listing.transactionTypes.some(type => ['buy', 'sell'].includes(type))) && <Button title={listing.transactionTypes.includes('swap') ? 'Message to propose a swap' : 'Message seller'} variant="secondary" disabled={busy} loading={busy} onPress={messageSeller} />}
        </View>
      </View>
    </ScrollView>
    <Modal visible={zoomVisible} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setZoomVisible(false)}><View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}><Pressable accessibilityRole="button" accessibilityLabel="Close image preview" onPress={() => setZoomVisible(false)} style={{ position: 'absolute', top: 56, right: 18, zIndex: 2, padding: 10 }}><Ionicons name="close" size={28} color="white" /></Pressable><SmartImage uri={images[activeImage]} category={listing.category} resizeMode="contain" style={{ width: '100%', height: '78%' }} /><View style={{ position: 'absolute', bottom: 45, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22 }}><Pressable accessibilityRole="button" accessibilityLabel="Previous image" disabled={activeImage === 0} onPress={() => setActiveImage(index => Math.max(0, index - 1))}><Ionicons name="chevron-back" size={28} color={activeImage === 0 ? '#777' : 'white'} /></Pressable><Text style={{ color: 'white', fontWeight: '800' }}>{activeImage + 1} / {images.length}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next image" disabled={activeImage >= images.length - 1} onPress={() => setActiveImage(index => Math.min(images.length - 1, index + 1))}><Ionicons name="chevron-forward" size={28} color={activeImage >= images.length - 1 ? '#777' : 'white'} /></Pressable></View></View></Modal>
    <ReportModal visible={reportVisible} targetId={listing.id} targetType="listing" onClose={() => setReportVisible(false)} />
  </SafeAreaView>;
}
