import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/EmptyState';
import { SmartImage } from '@/components/SmartImage';
import { UserAvatar } from '@/components/UserAvatar';
import { colors } from '@/components/ui';
import { fetchChats, getSession } from '@/services/api';
import { formatRelativeTime } from '@/utils/formatters';
import type { ChatThread } from '@/types';

export default function Chats() {
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try { setChats(await fetchChats()); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load conversations.'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const currentId = getSession()?.user.id;

  return <FlatList
    data={chats}
    keyExtractor={item => item.id}
    contentContainerStyle={{ padding: 22, paddingTop: 62, paddingBottom: 35, flexGrow: 1, backgroundColor: colors.surfaceBase }}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.green} />}
    ListHeaderComponent={<><Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted }}>YOUR INBOX</Text><Text style={{ fontSize: 29, fontWeight: '900', color: colors.ink, marginTop: 7, marginBottom: 19 }}>Neighborly chats</Text>{!!error && <Text accessibilityRole="alert" style={{ padding: 13, backgroundColor: colors.warning, color: colors.alertText, borderRadius: 14, marginBottom: 12 }}>{error}</Text>}</>}
    renderItem={({ item }) => {
      const other = item.participants.find(person => person.id !== currentId);
      return <Pressable onPress={() => router.push(`/chat/${item.id}`)} style={{ padding: 14, backgroundColor: colors.surfaceCard, borderRadius: 18, marginBottom: 11, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.borderSubtle }}>
        <SmartImage uri={item.listing.images?.[0]} style={{ width: 54, height: 54, borderRadius: 14 }} iconSize={22} />
        <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><UserAvatar name={other?.username ?? 'Neighbor'} imageUrl={other?.avatarUrl} isVerified={Boolean(other?.vendorVerified)} size={24} /><Text style={{ fontSize: 15, color: colors.ink, fontWeight: '900' }}>{other?.username ?? 'Neighbor'}</Text>{other?.vendorVerified && <Ionicons name="shield-checkmark" size={14} color={colors.green} />}</View><Text numberOfLines={1} style={{ fontSize: 11, color: colors.green, fontWeight: '800', marginTop: 5 }}>About {item.listing.title}</Text><Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, marginTop: 3 }}>{item.lastMessage || 'Start the conversation'}</Text></View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}><Text style={{ color: colors.muted, fontSize: 10 }}>{formatRelativeTime(item.updatedAt)}</Text><Ionicons name="chevron-forward" size={18} color={colors.muted} /></View>
      </Pressable>;
    }}
    ListEmptyComponent={!loading ? <EmptyState icon={error ? 'cloud-offline-outline' : 'chatbubbles-outline'} title={error ? 'Chats are unavailable' : 'Your neighborhood, in conversation'} subtitle={error ? error : 'Message a listing owner to ask a question or start an exchange.'} actionLabel={error ? 'Try again' : 'Explore nearby'} onAction={() => error ? void load() : router.replace('/(tabs)')} /> : undefined}
  />;
}
