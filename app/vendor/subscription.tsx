import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, Loading } from '@/components/ui';
import { fetchVendorSubscriptionStatus, refreshCurrentUser, signOutSession } from '@/services/api';
import { configurePurchases, getAnnualVendorPackage, hasVendorEntitlement, logOutPurchases, purchaseVendorPackage, restoreStorePurchases } from '@/services/purchases';
import { getSession } from '@/services/api';
import type { PurchasesPackage } from 'react-native-purchases';

export default function VendorSubscriptionScreen() {
  const userId = getSession()?.user.id;
  const [vendorPackage, setVendorPackage] = useState<PurchasesPackage | null>(null);
  const [subscriptionActive, setSubscriptionActive] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const checkActivation = useCallback(async (showWaitingMessage = true) => {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const status = await fetchVendorSubscriptionStatus();
      if (status.active) {
        await refreshCurrentUser();
        router.replace('/(tabs)');
        return true;
      }
      if (attempt < 7) await new Promise(resolve => setTimeout(resolve, 2500));
    }
    if (showWaitingMessage) setMessage('Your store purchase is confirmed. Vendor access will appear as soon as the secure receipt confirmation reaches BarterShelf. You can tap “Check purchase” in a moment.');
    return false;
  }, []);

  const loadPlan = useCallback(async () => {
    const currentUser = getSession()?.user;
    if (!userId) { router.replace('/auth'); return; }
    if (currentUser?.role !== 'vendor') { router.replace('/(tabs)'); return; }
    setLoading(true);
    setMessage('');
    try {
      const ready = await configurePurchases(userId);
      if (!ready) throw new Error('Subscription store keys are not configured for this build. Use the signed BarterShelf test build.');
      const status = await fetchVendorSubscriptionStatus();
      setSubscriptionActive(status.active);
      setExpiresAt(status.expiresAt);
      setVendorPackage(await getAnnualVendorPackage());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load the vendor plan. Try again.');
    } finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void loadPlan(); }, [loadPlan]);

  async function subscribe() {
    if (!vendorPackage) return;
    setBusy(true);
    setMessage('');
    try {
      const customerInfo = await purchaseVendorPackage(vendorPackage);
      if (!hasVendorEntitlement(customerInfo)) throw new Error('The store did not activate the vendor subscription. Contact support if you were charged.');
      await checkActivation();
    } catch (error) {
      const cancelled = typeof error === 'object' && error !== null && 'userCancelled' in error && Boolean(error.userCancelled);
      if (!cancelled) Alert.alert('Purchase not completed', error instanceof Error ? error.message : 'Please try again.');
    } finally { setBusy(false); }
  }

  async function restore() {
    setBusy(true);
    setMessage('');
    try {
      const customerInfo = await restoreStorePurchases();
      if (!hasVendorEntitlement(customerInfo)) {
        setMessage('No active BarterShelf Vendor subscription was found for this store account.');
        return;
      }
      await checkActivation();
    } catch (error) { Alert.alert('Could not restore purchases', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function checkNow() {
    setBusy(true);
    try { const status = await fetchVendorSubscriptionStatus(); if (status.active) { await refreshCurrentUser(); router.replace('/(tabs)'); } else setMessage('No active vendor subscription is confirmed yet. If you just purchased, wait a moment and check again.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Could not check the subscription.'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    try { await signOutSession(); await logOutPurchases().catch(() => {}); router.replace('/auth'); }
    catch (error) { Alert.alert('Could not sign out', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  if (loading) return <Loading />;
  const price = vendorPackage?.product.priceString ?? '₹150';

  return <View style={{ flex: 1, backgroundColor: colors.surfaceBase }}>
    <View style={{ paddingTop: 58, paddingHorizontal: 24, paddingBottom: 8 }}><Text style={{ color: colors.mint, fontSize: 12, fontWeight: '900', letterSpacing: 1 }}>BARTERSHELF · VENDOR</Text></View>
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, paddingBottom: 40 }}>
      <View style={{ alignSelf: 'center', width: 74, height: 74, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime, borderWidth: 1, borderColor: colors.borderSubtle }}><Ionicons name="storefront-outline" size={34} color={colors.mint} /></View>
      <Text style={{ color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '900', textAlign: 'center', marginTop: 21 }}>Put your business on the shelf.</Text>
      <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 9 }}>A simple annual plan for local businesses to publish listings and reach nearby customers.</Text>

      <View style={{ marginTop: 24, padding: 20, borderRadius: 20, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View><Text style={{ color: colors.ink, fontSize: 16, fontWeight: '900' }}>Vendor annual</Text><Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>Billed once a year through your app store</Text></View>
          <Text style={{ color: colors.mint, fontSize: 20, fontWeight: '900' }}>{price}<Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}> / year</Text></Text>
        </View>
        <View style={{ height: 1, backgroundColor: colors.borderSubtle, marginVertical: 17 }} />
        {['Publish business listings', 'Reach nearby BarterShelf members', 'Manage listings and seller analytics'].map(item => <View key={item} style={{ flexDirection: 'row', gap: 9, alignItems: 'center', marginVertical: 6 }}><Ionicons name="checkmark-circle" size={17} color={colors.mint} /><Text style={{ color: colors.ink, fontSize: 13 }}>{item}</Text></View>)}
      </View>

      {!!message && <View accessibilityRole="alert" style={{ marginTop: 17, padding: 13, borderRadius: 14, backgroundColor: colors.warning }}><Text style={{ color: colors.alertText, fontSize: 12, lineHeight: 19 }}>{message}</Text></View>}
      {subscriptionActive && <View style={{ marginTop: 14, padding: 13, borderRadius: 14, backgroundColor: colors.completed }}><Text style={{ color: colors.ink, fontSize: 12, fontWeight: '800' }}>Vendor plan active{expiresAt ? ` until ${new Date(expiresAt).toLocaleDateString()}` : ''}</Text></View>}
      <View style={{ marginTop: 20 }}><Button title={subscriptionActive ? 'Subscription active' : vendorPackage ? `Subscribe for ${price} / year` : 'Plan not available'} loading={busy} disabled={busy || !vendorPackage || subscriptionActive} onPress={() => void subscribe()} /></View>
      {subscriptionActive && <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions')} style={{ alignItems: 'center', padding: 14 }}><Text style={{ color: colors.mint, fontWeight: '800' }}>Manage subscription in your app store</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void restore()} style={{ alignItems: 'center', padding: 16 }}><Text style={{ color: colors.mint, fontWeight: '800' }}>Restore purchases</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void checkNow()} style={{ alignItems: 'center', paddingBottom: 12 }}><Text style={{ color: colors.muted, fontWeight: '700' }}>Check purchase</Text></Pressable>
      <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5 }}>The plan renews annually unless canceled in your Google Play or Apple account settings. Price and renewal terms are shown by the store before purchase. Manage or cancel at any time through your store account.</Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL('mailto:bartershelfworks@gmail.com')} style={{ alignItems: 'center', padding: 14 }}><Text style={{ color: colors.mint, fontSize: 12, fontWeight: '800' }}>Questions? Contact support</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={{ alignItems: 'center', padding: 10 }}><Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>Sign out</Text></Pressable>
    </ScrollView>
  </View>;
}
