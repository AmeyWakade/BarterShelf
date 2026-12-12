import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './ui';
import { SmartImage, categoryIcon } from './SmartImage';
import { formatCurrency, formatDistance } from '@/utils/formatters';
import type { Listing, TransactionType } from '@/types';

const modeLabel: Record<TransactionType, string> = { buy: 'For Sale', sell: 'For Sale', swap: 'Exchange', rent: 'For Rent' };

export function ListingCard({ listing, onPress, saved = false, onToggleSave }: { listing: Listing; onPress: () => void; saved?: boolean; onToggleSave?: (listing: Listing) => void }) {
  const price = listing.transactionTypes.includes('rent')
    ? `${formatCurrency(listing.rentalDetails?.pricePerDay ?? 0)}/day`
    : listing.price > 0 ? formatCurrency(listing.price) : 'Swap';
  return <Pressable onPress={onPress} style={{ width: 176, backgroundColor: colors.surfaceCard, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderSubtle }}>
    <View style={{ height: 130, overflow: 'hidden' }}>
      <SmartImage uri={listing.images?.[0]} category={listing.category} style={{ height: '100%', width: '100%' }} iconSize={32} />
      {!!listing.distanceKm && <View style={{ position: 'absolute', left: 9, bottom: 9, backgroundColor: '#060b08cc', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 5 }}><Text style={{ fontSize: 9, fontWeight: '800', color: '#ffffff', fontVariant: ['tabular-nums'] }}>{formatDistance(listing.distanceKm).replace(' away', '')}</Text></View>}
      <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved listings' : 'Save listing'} onPress={() => onToggleSave ? onToggleSave(listing) : Alert.alert('Save listing', 'Saved listings are not available here yet.')} style={{ position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 18, backgroundColor: '#060b08cc', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={saved ? 'heart' : 'heart-outline'} size={17} color={saved ? colors.mint : '#ffffff'} /></Pressable>
    </View>
    <View style={{ paddingHorizontal: 11, paddingVertical: 10 }}>
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: colors.ink }}>{listing.title}</Text>
      <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '900', color: colors.mint, marginTop: 4, fontVariant: ['tabular-nums'] }}>{price}</Text>
      <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 6, height: 6, borderRadius: 4, backgroundColor: colors.glow }} />
        <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 9, fontWeight: '700' }}>{modeLabel[listing.transactionTypes.find(type => type === 'rent' || type === 'swap' || type === 'sell' || type === 'buy') ?? 'sell']}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 7 }}><Ionicons name={categoryIcon(listing.category)} size={12} color={colors.muted} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 9, color: colors.muted }}>{listing.location.localityName || listing.ownerName}</Text></View>
    </View>
  </Pressable>;
}
