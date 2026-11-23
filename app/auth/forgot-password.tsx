import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, colors, Field } from '@/components/ui';
import { requestPasswordReset, resetPassword } from '@/services/api';

type Step = 'email' | 'reset';
export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(String(params.email ?? ''));
  const [step, setStep] = useState<Step>('email');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const timer = setInterval(() => setSeconds(current => Math.max(0, current - 1)), 1000); return () => clearInterval(timer); }, []);

  async function sendCode() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert('Check your email', 'Enter a valid email address.');
    setBusy(true);
    try { await requestPasswordReset(email.trim().toLowerCase()); setStep('reset'); setSeconds(60); Alert.alert('Check your email', 'If an account exists, a password reset code has been sent.'); }
    catch (error) { Alert.alert('Could not send code', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function submitReset() {
    if (!/^\d{6}$/.test(otp)) return Alert.alert('Enter the code', 'Use the six-digit code from the email.');
    if (password.length < 10 || password.length > 128) return Alert.alert('Choose a stronger password', 'Your password must be 10 to 128 characters.');
    if (password !== confirm) return Alert.alert('Passwords do not match', 'Enter the same password in both fields.');
    setBusy(true);
    try { await resetPassword(email.trim().toLowerCase(), otp, password); Alert.alert('Password updated', 'Sign in with your new password.', [{ text: 'Continue', onPress: () => router.replace('/auth') }]); }
    catch (error) { Alert.alert('Could not reset password', error instanceof Error ? error.message : 'Please check the code and try again.'); }
    finally { setBusy(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.cream }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
    <Pressable accessibilityRole="button" onPress={() => router.replace('/auth')} style={{ marginBottom: 28 }}><Text style={{ color: colors.green, fontWeight: '800' }}>‹ Back to sign in</Text></Pressable>
    <View style={{ backgroundColor: colors.white, borderRadius: 24, padding: 22 }}>
      <Text style={{ fontSize: 27, fontWeight: '900', color: colors.ink }}>{step === 'email' ? 'Reset your password' : 'Choose a new password'}</Text>
      <Text style={{ fontSize: 14, lineHeight: 21, color: colors.muted, marginTop: 9, marginBottom: 23 }}>{step === 'email' ? 'We’ll email you a one-time code if an account matches.' : `Enter the code sent to ${email}.`}</Text>
      {step === 'email' ? <><Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@example.com"/><Button title={busy ? 'Sending…' : 'Send reset code'} disabled={busy} onPress={sendCode}/></> : <>
        <Field label="6-digit code" value={otp} onChangeText={value => setOtp(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="000000"/>
        <View style={{ marginBottom: 13 }}><Field label="New password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete="new-password" placeholder="At least 10 characters"/><Pressable onPress={() => setShowPassword(value => !value)} style={{ alignSelf: 'flex-end', marginTop: -13, marginBottom: 10 }}><Text style={{ color: colors.green, fontWeight: '700' }}>{showPassword ? 'Hide' : 'Show'} password</Text></Pressable></View>
        <View style={{ marginBottom: 13 }}><Field label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry={!showConfirm} autoComplete="new-password" placeholder="Enter it again"/><Pressable onPress={() => setShowConfirm(value => !value)} style={{ alignSelf: 'flex-end', marginTop: -13, marginBottom: 10 }}><Text style={{ color: colors.green, fontWeight: '700' }}>{showConfirm ? 'Hide' : 'Show'} password</Text></Pressable></View>
        <Button title={busy ? 'Updating…' : 'Update password'} disabled={busy} onPress={submitReset}/>
        <Pressable disabled={busy || seconds > 0} onPress={sendCode} style={{ alignItems: 'center', padding: 18 }}><Text style={{ color: seconds > 0 ? colors.muted : colors.green, fontWeight: '800' }}>{seconds > 0 ? `Resend code in ${seconds}s` : 'Resend code'}</Text></Pressable>
      </>}
    </View>
  </ScrollView></KeyboardAvoidingView>;
}
