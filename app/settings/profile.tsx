import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Button, colors, Field } from '@/components/ui';
import { ScreenHeader } from '@/components/ScreenHeader';
import { UserAvatar } from '@/components/UserAvatar';
import { ApiError, getSession, refreshCurrentUser, requestEmailChange, updateProfile, uploadImages, verifyEmailChange } from '@/services/api';
import type { AppUser } from '@/types';

const USERNAME_PATTERN = /^[a-zA-Z0-9._]{3,24}$/;

export default function EditProfileScreen() {
  const [user, setUser] = useState<AppUser | undefined>(getSession()?.user);
  const [username, setUsername] = useState(getSession()?.user.username ?? '');
  const [photoUrl, setPhotoUrl] = useState(getSession()?.user.avatarUrl ?? '');
  const [email, setEmail] = useState(getSession()?.user.email ?? '');
  const [emailCode, setEmailCode] = useState('');
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState('');
  const [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!getSession()?.user);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    refreshCurrentUser().then(next => {
      if (!active || !next) return;
      setUser(next);
      setUsername(next.username);
      setPhotoUrl(next.avatarUrl ?? '');
      setEmail(next.email);
    }).catch(() => { if (active) setError('Could not refresh profile details. You can still edit the saved profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function choosePhoto() {
    try {
      if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          Alert.alert('Photo access needed', 'Allow photo library access to choose a profile photo.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets[0]) {
        setSelectedPhoto(result.assets[0].uri);
        setRemovePhoto(false);
        setError('');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not open the photo library.'); }
  }

  function confirmRemovePhoto() {
    Alert.alert('Remove profile photo?', 'Your profile will show your initials instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove photo', style: 'destructive', onPress: () => { setSelectedPhoto(''); setPhotoUrl(''); setRemovePhoto(true); } },
    ]);
  }

  async function save() {
    const trimmed = username.trim();
    const usernameChanged = trimmed !== (user?.username ?? '');
    if (usernameChanged && !USERNAME_PATTERN.test(trimmed)) {
      setError('Use 3–24 letters, numbers, dots or underscores for your username.');
      return;
    }
    if (!usernameChanged && !selectedPhoto && !removePhoto) {
      setError('There are no profile changes to save.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      let nextPhotoUrl = photoUrl;
      if (selectedPhoto) {
        const uploaded = await uploadImages([selectedPhoto]);
        nextPhotoUrl = uploaded[0] ?? '';
        if (!nextPhotoUrl) throw new Error('The photo upload did not return an image.');
      }
      const updated = await updateProfile({
        ...(usernameChanged ? { username: trimmed } : {}),
        ...((selectedPhoto || removePhoto) ? { avatarUrl: removePhoto ? '' : nextPhotoUrl } : {}),
      });
      setUser(updated);
      setUsername(updated.username);
      setPhotoUrl(updated.avatarUrl ?? '');
      setSelectedPhoto('');
      setRemovePhoto(false);
      router.back();
    } catch (cause) {
      const message = cause instanceof ApiError && cause.status === 409
        ? 'That username is already in use. Please choose another.'
        : cause instanceof Error ? cause.message : 'Could not save profile changes.';
      setError(message);
    } finally { setBusy(false); }
  }

  async function sendEmailCode() {
    const nextEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(nextEmail)) { setError('Enter a valid email address.'); return; }
    if (nextEmail === (user?.email ?? '').toLowerCase()) { setError('This is already your current email address.'); return; }
    setEmailBusy(true);
    setError('');
    try {
      await requestEmailChange(nextEmail);
      setEmail(nextEmail);
      setEmailCodeSent(true);
      setEmailCode('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not send a verification code.'); }
    finally { setEmailBusy(false); }
  }

  async function confirmEmailChange() {
    if (!/^\d{6}$/.test(emailCode)) { setError('Enter the six-digit code sent to your new email.'); return; }
    setEmailBusy(true);
    setError('');
    try {
      const updated = await verifyEmailChange(email.trim().toLowerCase(), emailCode);
      setUser(updated);
      setEmail(updated.email);
      setEmailCodeSent(false);
      setEmailCode('');
      Alert.alert('Email updated', 'Your new email address is verified and saved.');
    } catch (cause) { setError(cause instanceof ApiError && cause.status === 409 ? 'That email address is already used by another account.' : cause instanceof Error ? cause.message : 'Could not verify the new email.'); }
    finally { setEmailBusy(false); }
  }

  const displayedPhoto = selectedPhoto || (removePhoto ? '' : photoUrl);

  return <View style={{ flex: 1, backgroundColor: colors.surfaceBase }}>
    <ScreenHeader title="Edit profile" onBack={() => router.back()} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <UserAvatar name={username || 'Neighbor'} imageUrl={displayedPhoto} isVerified={Boolean(user?.isVerified || user?.vendorVerified)} size={92} />
        <View style={{ flexDirection: 'row', gap: 9, marginTop: 15 }}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void choosePhoto()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: colors.lime }}><Ionicons name="image-outline" size={15} color={colors.mint} /><Text style={{ color: colors.mint, fontSize: 11, fontWeight: '900' }}>Choose photo</Text></Pressable>
          {!!displayedPhoto && <Pressable accessibilityRole="button" disabled={busy} onPress={confirmRemovePhoto} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: colors.borderSubtle }}><Ionicons name="trash-outline" size={14} color={colors.alertText} /><Text style={{ color: colors.alertText, fontSize: 11, fontWeight: '800' }}>Remove</Text></Pressable>}
        </View>
        <Text style={{ color: colors.muted, fontSize: 10, textAlign: 'center', marginTop: 10 }}>A clear photo helps neighbors recognize you.</Text>
      </View>

      <View style={{ padding: 16, borderRadius: 18, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, marginTop: 14 }}>
        <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '900', marginBottom: 13 }}>Personal information</Text>
        <Field label="Unique username" value={username} onChangeText={value => { setUsername(value); setError(''); }} autoCapitalize="none" autoCorrect={false} maxLength={24} placeholder="e.g. amey.w" />
        <Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: -8, marginBottom: 14 }}>Your username is public and must be unique. Use 3–24 letters, numbers, dots or underscores.</Text>
        <Field label="Email address" value={email} onChangeText={value => { setEmail(value); setEmailCodeSent(false); setError(''); }} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={254} placeholder="you@example.com" />
        {!emailCodeSent ? <Pressable accessibilityRole="button" disabled={emailBusy} onPress={() => void sendEmailCode()} style={{ minHeight: 42, borderRadius: 12, backgroundColor: colors.lime, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, opacity: emailBusy ? 0.65 : 1 }}><Ionicons name="mail-outline" size={15} color={colors.mint} /><Text style={{ color: colors.mint, fontSize: 11, fontWeight: '900' }}>{emailBusy ? 'Sending code…' : 'Send verification code'}</Text></Pressable>
          : <><Text style={{ color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: -5, marginBottom: 11 }}>Enter the six-digit code sent to {email}.</Text><Field label="Verification code" value={emailCode} onChangeText={value => setEmailCode(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholder="000000" /><Button title={emailBusy ? 'Verifying…' : 'Verify and update email'} loading={emailBusy} disabled={emailBusy} onPress={() => void confirmEmailChange()} /><Pressable accessibilityRole="button" disabled={emailBusy} onPress={() => void sendEmailCode()} style={{ alignSelf: 'center', padding: 10 }}><Text style={{ color: colors.mint, fontSize: 10, fontWeight: '800' }}>Resend code</Text></Pressable></>}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderSubtle, marginTop: 12 }}>
        <View style={{ width: 35, height: 35, borderRadius: 12, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="shield-checkmark-outline" size={17} color={colors.mint} /></View>
        <View style={{ flex: 1 }}><Text style={{ color: colors.ink, fontSize: 11, fontWeight: '800' }}>{user?.vendorVerified ? 'Verified vendor' : user?.isVerified ? 'Email verified' : 'Email not verified'}</Text><Text style={{ color: colors.muted, fontSize: 9, marginTop: 3 }}>Verification badges are assigned by BarterShelf and cannot be self-enabled.</Text></View>
        <Ionicons name={user?.isVerified || user?.vendorVerified ? 'checkmark-circle' : 'time-outline'} size={17} color={user?.isVerified || user?.vendorVerified ? colors.mint : colors.muted} />
      </View>

      {!!error && <Text accessibilityRole="alert" style={{ color: colors.alertText, backgroundColor: colors.alertSurface, padding: 12, borderRadius: 12, fontSize: 11, marginTop: 12 }}>{error}</Text>}
      <View style={{ marginTop: 16 }}><Button title={loading ? 'Loading profile…' : 'Save changes'} loading={busy || loading} disabled={busy || loading} onPress={() => void save()} /></View>
      {loading && <ActivityIndicator color={colors.mint} style={{ marginTop: 12 }} />}
    </ScrollView>
  </View>;
}
