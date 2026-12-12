import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, colors, Field } from '@/components/ui';
import { resendVerificationCode, verifyEmailCode } from '@/services/api';
import { registerDeviceForPushNotifications } from '@/services/notifications';
import { ScreenHeader } from '@/components/ScreenHeader';
import { configurePurchases } from '@/services/purchases';

export default function VerifyOtpScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const email = String(params.email ?? '').trim().toLowerCase();
  const [otp, setOtp] = useState('');
  const [seconds, setSeconds] = useState(60);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const timer = setInterval(() => setSeconds(current => Math.max(0, current - 1)), 1000); return () => clearInterval(timer); }, []);

  async function submit() {
    if (!/^\d{6}$/.test(otp)) return Alert.alert('Enter the code', 'Enter all six digits from the email.');
    setBusy(true);
    try {
      const user = await verifyEmailCode(email, otp);
      void configurePurchases(user.id).catch(error => console.warn('Subscription setup skipped:', error));
      router.replace(user.role === 'vendor' && !user.vendorSubscriptionActive ? '/vendor/subscription' : '/(tabs)');
      void registerDeviceForPushNotifications();
    }
    catch (error) { Alert.alert('Could not verify email', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try { await resendVerificationCode(email); setSeconds(60); Alert.alert('Check your email', 'If that account still needs verification, a new code has been sent.'); }
    catch (error) { Alert.alert('Could not resend code', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }

  return <View style={{ flex: 1, backgroundColor: colors.surfaceBase }}><ScreenHeader title="Verify your email" onBack={() => router.replace('/auth')} /><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
    <View style={{ backgroundColor: colors.white, borderRadius: 24, padding: 22 }}>
      <Text style={{ fontSize: 27, fontWeight: '900', color: colors.ink }}>Verify your email</Text>
      <Text style={{ fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 9, marginBottom: 23 }}>Enter the six-digit code sent to {email || 'your email address'}. The code expires in 10 minutes.</Text>
      <Field label="6-digit code" value={otp} onChangeText={value => setOtp(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholder="000000" autoComplete="one-time-code" textContentType="oneTimeCode" />
      <Button title="Verify email" loading={busy} onPress={submit} disabled={busy || !email} />
      <View style={{ alignItems: 'center', marginTop: 18 }}><Pressable accessibilityRole="button" disabled={busy || seconds > 0} onPress={resend}><Text style={{ color: seconds > 0 ? colors.muted : colors.green, fontWeight: '800' }}>{seconds > 0 ? `Resend code in ${seconds}s` : 'Resend code'}</Text></Pressable></View>
    </View>
  </ScrollView></KeyboardAvoidingView></View>;
}
