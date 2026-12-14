import React from 'react';
import { Linking, Pressable, ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { colors } from '@/components/ui';
import { ScreenHeader } from '@/components/ScreenHeader';
import { getPublicWebUrl } from '@/services/api';

const sections = [
  ['Information collected', 'BarterShelf stores account details such as username, email, role, and a password hash; listings and photos; messages and offers; reports; and transaction requests.'],
  ['Notifications and activity', 'If you allow notifications, BarterShelf stores your Expo push token to deliver account, message, offer, and transaction alerts. The service also records listing views, saved searches, blocks, reports, reviews, and transaction activity to provide and protect marketplace features.'],
  ['Advertising and subscriptions', 'BarterShelf displays small banner ads from Google AdMob on Android. Ad requests may use device and advertising identifiers and ad interaction data; consent is collected before ads are requested, and non-personalized ads are requested. Vendor annual subscriptions are purchased and managed through Google Play. RevenueCat processes purchase receipts and subscription status so BarterShelf can activate vendor access.'],
  ['Location', 'With your permission, device location helps find listings in your selected neighborhood radius. Coordinates are used for nearby search and are not shown on public listing cards. You can revoke permission in device settings.'],
  ['Camera and photos', 'Camera or photo library permission is requested when you choose to take or select listing photos. Selected images are uploaded to our image storage provider and shown with your listing.'],
  ['How information is used', 'We use information to provide local discovery, listings, conversations, safety reporting, and pickup or rental requests. Other users can see your profile name, listing details, approximate locality, and listing photos.'],
  ['Retention and deletion', 'Account data is retained while your account is active. You can delete your account in Settings. This removes your profile, listings and photos, conversations, and related records. If you submit a web deletion request, the email you provide is stored in BarterShelf’s database and sent to support so the operator can verify and process it. Submitting a request does not delete an account automatically. Limited information may be retained where law or security obligations require it. Deleting your BarterShelf account does not cancel a Google Play subscription; cancel it separately in Google Play under Payments & subscriptions → Subscriptions.'],
  ['Security and contact', 'We use access controls and secure connections where supported. For privacy questions, contact the BarterShelf service operator using the support details published with the app.'],
] as const;

export default function PrivacyScreen() {
  const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  return <><ScreenHeader title="Privacy policy" onBack={() => router.back()} /><ScrollView contentContainerStyle={{ padding: 24, paddingTop: 22, backgroundColor: colors.surfaceBase }}>
    <Text style={{ color: colors.muted, marginTop: 6 }}>Last updated December 15, 2026</Text>
    {sections.map(([heading, content]) => <React.Fragment key={heading}><Text style={{ color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 22 }}>{heading}</Text><Text style={{ color: colors.muted, lineHeight: 22, marginTop: 7 }}>{heading === 'Security and contact' && supportEmail ? `We use access controls and secure connections where supported. For privacy questions, email ${supportEmail}.` : content}</Text></React.Fragment>)}
    {supportEmail ? <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`mailto:${supportEmail}`)} style={{ paddingVertical: 12 }}><Text style={{ color: colors.green, fontWeight: '800' }}>Email BarterShelf support</Text></Pressable> : null}
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(getPublicWebUrl('/privacy-policy'))} style={{ paddingVertical: 22 }}><Text style={{ color: colors.green, fontWeight: '800' }}>Open public privacy policy</Text></Pressable>
  </ScrollView></>;
}
