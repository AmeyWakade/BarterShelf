import React, { useEffect, useState } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useIdTokenAuthRequest } from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, colors, Field } from '@/components/ui';
import { resendVerificationCode, signIn, signInWithProvider, signUp } from '@/services/api';
import { registerDeviceForPushNotifications } from '@/services/notifications';
import { configurePurchases } from '@/services/purchases';
import type { UserRole } from '@/types';

WebBrowser.maybeCompleteAuthSession();
type Mode = 'login' | 'signup';
const extra = Constants.expoConfig?.extra ?? {};
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? extra.googleIosClientId;
const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? extra.googleAndroidClientId;
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? extra.googleWebClientId;

export default function Auth() {
  useEffect(() => { const subscription = BackHandler.addEventListener('hardwareBackPress', () => true); return () => subscription.remove(); }, []);
  const [mode, setMode] = useState<Mode>('signup');
  const [username, setUsername] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole | null>(null); const [accepted, setAccepted] = useState(false); const [termsOpen, setTermsOpen] = useState(false); const [busy, setBusy] = useState(false);
  const [googleRequest, googleResponse, promptGoogle] = useIdTokenAuthRequest({
    iosClientId: googleIosClientId ?? 'unconfigured',
    androidClientId: googleAndroidClientId ?? 'unconfigured',
    webClientId: googleWebClientId ?? 'unconfigured',
    selectAccount: true,
  }, { scheme: 'bartershelf', path: 'oauth' });

  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const idToken = googleResponse.params.id_token;
    if (!idToken) { Alert.alert('Google sign-in failed', 'Google did not return an identity token.'); return; }
    void continueWithProvider('google', idToken);
  // The result object changes for each sign-in attempt.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleResponse]);

  async function finishLogin(user: Awaited<ReturnType<typeof signIn>>) {
    void configurePurchases(user.id).catch(error => console.warn('Subscription setup skipped:', error));
    router.replace(user.role === 'vendor' && !user.vendorSubscriptionActive ? '/vendor/subscription' : '/(tabs)');
    void registerDeviceForPushNotifications();
    if (user.role === 'vendor' && user.vendorSubscriptionActive && !user.vendorVerified) Alert.alert('Verification pending', 'Your business badge appears after verification.');
  }
  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert('Check your email', 'Enter a valid email address.');
    if (mode === 'signup' && password.length < 10) return Alert.alert('Choose a stronger password', 'Use 10 to 128 characters.');
    if (mode === 'login' && !password) return Alert.alert('Enter your password', 'Your password is required to sign in.');
    if (mode === 'signup' && !username.trim()) return Alert.alert('Add your name', 'Enter the name neighbors will see.');
    if (mode === 'signup' && !role) return Alert.alert('Choose an account type', 'Select Community member or Local business before creating your account.');
    if (mode === 'signup' && !accepted) return Alert.alert('Accept the terms', 'Please read and accept the Terms and Conditions to create an account.');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const result = await signUp({ username: username.trim(), email: email.trim(), password, role: role! });
        router.push({ pathname: '/auth/verify-otp', params: { email: result.email } });
      } else await finishLogin(await signIn(email.trim(), password));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (mode === 'login' && message.toLowerCase().includes('verify your email')) {
        Alert.alert('Verify your email', message, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Send code', onPress: () => { void resendVerificationCode(email.trim().toLowerCase()).then(() => router.push({ pathname: '/auth/verify-otp', params: { email: email.trim().toLowerCase() } })).catch(err => Alert.alert('Could not resend code', err instanceof Error ? err.message : 'Please try again.')); } },
        ]);
      } else Alert.alert('Could not continue', message);
    } finally { setBusy(false); }
  }
  async function continueWithProvider(provider: 'google' | 'apple', idToken: string) {
    if (mode === 'signup' && !role) return Alert.alert('Choose an account type', 'Select Community member or Local business before creating an account.');
    if (mode === 'signup' && !accepted) return Alert.alert('Accept the terms', 'Please read and accept the Terms and Conditions to create an account.');
    setBusy(true);
    try { const user = await signInWithProvider(provider, idToken, role ?? 'buyer'); await finishLogin(user); }
    catch (error) { Alert.alert('Could not sign in', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function appleSignIn() {
    if (busy) return;
    try {
      setBusy(true);
      const credential = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL, AppleAuthentication.AppleAuthenticationScope.FULL_NAME] });
      if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
      await continueWithProvider('apple', credential.identityToken);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return;
      Alert.alert('Apple sign-in failed', error instanceof Error ? error.message : 'Please try again.');
    } finally { setBusy(false); }
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.surfaceBase }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 24, paddingTop: 32, paddingBottom: 40, backgroundColor: colors.surfaceBase }}>
    <View style={{ marginTop: 10, marginBottom: 26, padding: 24, borderRadius: 26, backgroundColor: colors.ink }}><Text style={{ fontSize: 12, letterSpacing: 2, color: '#d5ed9f', fontWeight: '800' }}>BARTERSHELF  /  NEIGHBORHOOD GOODS</Text><Text style={{ fontSize: 30, lineHeight: 36, fontWeight: '900', color: 'white', marginTop: 20 }}>Good finds.{ '\n' }Closer connections.</Text><Text style={{ fontSize: 14, lineHeight: 21, color: '#d7e3db', marginTop: 10 }}>Buy, sell, rent, and exchange with people nearby.</Text></View>
    <Text style={{ fontSize: 25, fontWeight: '900', color: colors.ink }}>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</Text><Text style={{ fontSize: 13, color: colors.muted, marginTop: 6, marginBottom: 20 }}>{mode === 'signup' ? 'A few details, then you’re part of the neighborhood.' : 'Sign in to pick up where you left off.'}</Text>
    {mode === 'signup' && <><Field label="Your name" value={username} onChangeText={setUsername} placeholder="How neighbors know you" autoCapitalize="words"/><Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink, marginBottom: 4 }}>Choose an account type</Text><Text style={{ fontSize: 11, color: colors.muted, marginBottom: 10 }}>Select one to continue; no account type is selected automatically.</Text><View style={{ flexDirection: 'row', gap: 9, marginBottom: 17 }}>{([{ key: 'individual_seller', label: 'Community member' }, { key: 'vendor', label: 'Local business' }] as { key: UserRole; label: string }[]).map(item => <Pressable key={item.key} accessibilityRole="radio" accessibilityState={{ selected: role === item.key }} onPress={() => setRole(item.key)} style={{ flex: 1, padding: 14, borderRadius: 15, borderWidth: 1, borderColor: role === item.key ? colors.green : colors.line, backgroundColor: role === item.key ? colors.lime : colors.white }}><Text style={{ fontSize: 13, fontWeight: '800', color: colors.ink }}>{item.label}</Text><Text style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>{item.key === 'vendor' ? '₹150/year to publish business listings' : 'For your personal listings'}</Text></Pressable>)}</View>{role === 'vendor' && <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 18, marginBottom: 15 }}>After verifying your email, you’ll be asked to subscribe for ₹150 per year through your app store. Vendor badges are shown after business verification.</Text>}</>}
    <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email"/><Field label="Password" value={password} onChangeText={setPassword} placeholder={mode === 'signup' ? 'At least 10 characters' : 'Your password'} secureTextEntry autoComplete={mode === 'signup' ? 'new-password' : 'password'}/>
    {mode === 'login' && <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/auth/forgot-password', params: { email } })} style={{ alignSelf: 'flex-end', marginTop: -6, marginBottom: 16 }}><Text style={{ color: colors.green, fontWeight: '800' }}>Forgot Password?</Text></Pressable>}
    {mode === 'signup' && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 17 }}><Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={20} color={colors.green} /><Text style={{ flex: 1, fontSize: 12, lineHeight: 19, color: colors.muted }}>I agree to the <Text onPress={() => setTermsOpen(true)} style={{ color: colors.green, fontWeight: '800', textDecorationLine: 'underline' }}>Terms and Conditions</Text> and will use BarterShelf respectfully.</Text></Pressable>}
    <Button title={mode === 'signup' ? 'Create account' : 'Sign in'} loading={busy} disabled={busy} onPress={submit}/>
    <View style={{ marginTop: 20, marginBottom: 13, flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ height: 1, flex: 1, backgroundColor: colors.line }}/><Text style={{ color: colors.muted, fontSize: 12 }}>OR CONTINUE WITH</Text><View style={{ height: 1, flex: 1, backgroundColor: colors.line }}/></View>
    <Button title="Continue with Google" variant="secondary" disabled={busy || Boolean(googleIosClientId || googleAndroidClientId || googleWebClientId) && !googleRequest} onPress={() => { if (!(googleIosClientId || googleAndroidClientId || googleWebClientId)) return Alert.alert('Google sign-in setup required', 'Configure Google OAuth client IDs in the Expo environment before using this option.'); if (googleRequest) void promptGoogle(); }}/>
    {Platform.OS === 'ios' && <View style={{ alignItems: 'center', marginTop: 12 }}><AppleAuthentication.AppleAuthenticationButton buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={15} style={{ width: '100%', height: 52 }} onPress={appleSignIn}/></View>}
    <Pressable onPress={() => setMode(mode === 'signup' ? 'login' : 'signup')} style={{ alignItems: 'center', padding: 17 }}><Text style={{ fontSize: 13, color: colors.muted }}>{mode === 'signup' ? 'Already have an account? ' : 'New to BarterShelf? '}<Text style={{ color: colors.green, fontWeight: '900' }}>{mode === 'signup' ? 'Sign in' : 'Create an account'}</Text></Text></Pressable>
    <Modal visible={termsOpen} transparent animationType="slide" onRequestClose={() => setTermsOpen(false)}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' }}><View style={{ maxHeight: '82%', padding: 23, borderTopLeftRadius: 25, borderTopRightRadius: 25, backgroundColor: colors.white }}><Text style={{ fontSize: 22, fontWeight: '900', color: colors.ink }}>Terms and Conditions</Text><ScrollView style={{ marginTop: 14 }}><Text style={{ fontSize: 13, lineHeight: 21, color: colors.muted }}>BarterShelf helps neighbors discover and exchange goods. By using the app, you agree to:{'\n\n'}• Provide accurate account and listing information.{ '\n' }• List only items you own or are authorized to offer, and describe condition, price, and pickup terms honestly.{ '\n' }• Communicate respectfully and arrange exchanges safely in public places where practical.{ '\n' }• Never use the service for illegal, unsafe, counterfeit, or prohibited goods.{ '\n' }• Protect your account and do not share passwords or verification codes.{ '\n' }• Understand that users arrange transactions directly; BarterShelf does not guarantee a listing, user, payment, or exchange.{ '\n' }• Vendors must maintain an active annual BarterShelf Vendor subscription, currently priced at ₹150 per year through the app store. Store checkout shows the billed price and renewal details, and subscriptions can be managed in the store account.{ '\n\n' }We may restrict accounts or listings that violate these terms. These terms may be updated as the service evolves. Contact the BarterShelf team for questions or safety concerns.</Text></ScrollView><View style={{ marginTop: 15 }}><Button title="Close" onPress={() => setTermsOpen(false)}/></View></View></View></Modal>
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
