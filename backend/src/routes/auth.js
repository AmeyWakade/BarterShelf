import { Router } from 'express';
import { resolve4, resolve6, resolveMx } from 'node:dns/promises';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { deleteListingImages } from './uploads.js';
import { sendTransactionalEmail } from '../services/email.js';

const router = Router();
const registerSchema = z.object({
  username: z.string().trim().min(2).max(40),
  email: z.email().max(254),
  password: z.string().min(10).max(128),
  role: z.enum(['buyer', 'individual_seller', 'vendor']).default('buyer'),
});
const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const emailSchema = z.object({ email: z.email().max(254) });
const otpSchema = z.string().regex(/^\d{6}$/, 'Enter the six-digit code.');
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const APPLE_JWKS = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

function hash(value) { return createHash('sha256').update(value).digest('hex'); }
function usernameKey(value) { return value.trim().toLocaleLowerCase('en-US'); }
function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
async function hasMailDomain(email) {
  const domain = email.split('@').at(-1);
  try { const mx = await resolveMx(domain); if (mx.length) return true; }
  catch (error) { if (!['ENODATA', 'ENOTFOUND', 'ENONAME', 'EAI_NONAME'].includes(error.code)) throw error; }
  const addressResults = await Promise.allSettled([resolve4(domain), resolve6(domain)]);
  return addressResults.some(result => result.status === 'fulfilled' && result.value.length > 0);
}
async function usernameExists(value, excludeId) {
  const key = usernameKey(value);
  const filter = { $or: [{ usernameKey: key }, { username: { $regex: `^${escapeRegex(value.trim())}$`, $options: 'i' } }] };
  if (excludeId) filter._id = { $ne: excludeId };
  return Boolean(await User.exists(filter));
}
async function uniqueProviderUsername(value) {
  const trimmed = value.trim().replace(/\s+/g, ' ').slice(0, 40);
  const base = trimmed.length >= 2 ? trimmed : 'Neighbor';
  for (let suffix = 0; suffix < 100; suffix += 1) {
    const tail = suffix === 0 ? '' : ` ${suffix + 1}`;
    const candidate = `${base.slice(0, 40 - tail.length)}${tail}`;
    if (!(await usernameExists(candidate))) return { username: candidate, usernameKey: usernameKey(candidate) };
  }
  const candidate = `Neighbor ${randomInt(10000, 99999)}`;
  return { username: candidate, usernameKey: usernameKey(candidate) };
}
function accessToken(user) {
  return jwt.sign({ sub: user.id, typ: 'access' }, process.env.JWT_SECRET, { expiresIn: '15m', issuer: 'bartershelf-api', audience: 'bartershelf-mobile' });
}
function publicUser(user) {
  const vendorSubscriptionActive = Boolean(user.vendorSubscription?.active && user.vendorSubscription.expiresAt && new Date(user.vendorSubscription.expiresAt).getTime() > Date.now());
  const isVendor = user.role === 'vendor' || user.accountTier === 'vendor';
  const expiresAt = user.vendorSubscription?.expiresAt ?? user.subscription?.expiresAt ?? null;
  const subscriptionStatus = vendorSubscriptionActive ? 'active' : isVendor && expiresAt ? 'expired' : 'none';
  return { id: user.id, username: user.username, usernameChangedAt: user.usernameChangedAt ?? null, email: user.email, avatarUrl: user.avatarUrl || '', role: user.role, accountTier: isVendor ? 'vendor' : 'individual', vendorProfile: user.vendorProfile, subscription: { plan: isVendor ? 'vendor_yearly' : 'free', priceINR: user.subscription?.priceINR ?? 150, expiresAt, status: subscriptionStatus }, isVerified: Boolean(user.isVerified), isAdmin: Boolean(user.isAdmin), isBanned: Boolean(user.isBanned), averageRating: user.averageRating ?? 0, reviewCount: user.reviewCount ?? 0, vendorVerified: user.vendorVerified, vendorSubscriptionActive, vendorSubscriptionExpiresAt: expiresAt ?? undefined, location: user.location, savedAddresses: user.savedAddresses ?? [], activeAddressLabel: user.activeAddressLabel ?? 'gps', radiusPreference: user.radiusPreference };
}
async function issueSession(user) {
  const token = accessToken(user);
  const refreshToken = jwt.sign({ sub: user.id, typ: 'refresh' }, process.env.JWT_SECRET, { expiresIn: '30d', issuer: 'bartershelf-api', audience: 'bartershelf-mobile', jwtid: randomUUID() });
  user.refreshToken = hash(refreshToken);
  await user.save();
  return { token, accessToken: token, refreshToken, user: publicUser(user) };
}
async function sendOtp(email, code, purpose) {
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) {
    if (process.env.NODE_ENV === 'production') throw new Error('Email delivery is not configured.');
    console.info(`[BarterShelf ${purpose} OTP] ${email}: ${code}`);
    return;
  }
  const subject = purpose === 'verify_email' ? 'Verify your BarterShelf email' : purpose === 'change_email' ? 'Verify your new BarterShelf email' : 'Reset your BarterShelf password';
  try {
    await sendTransactionalEmail({ to: email, subject, text: `Your BarterShelf code is ${code}. It expires in 10 minutes. If you did not request this, ignore this message.` });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Email delivery failed; using development OTP fallback.');
      console.info(`[BarterShelf ${purpose} OTP] ${email}: ${code}`);
      return;
    }
    throw error;
  }
}
function generateOtp() { return String(randomInt(0, 1_000_000)).padStart(6, '0'); }
function setOtp(user, code, purpose) {
  user.otpCode = bcrypt.hashSync(code, 10);
  user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  user.otpAttempts = 0;
  user.otpPurpose = purpose;
}
function clearOtp(user) {
  user.otpCode = undefined;
  user.otpExpiresAt = undefined;
  user.otpAttempts = 0;
  user.otpPurpose = undefined;
}
async function validateOtp(user, code, purpose) {
  if (!user?.otpCode || user.otpPurpose !== purpose || !user.otpExpiresAt || user.otpExpiresAt.getTime() <= Date.now()) {
    if (user?.otpCode && user.otpExpiresAt?.getTime() <= Date.now()) { clearOtp(user); await user.save(); }
    return { ok: false, error: 'That code is invalid or expired. Request a new code.' };
  }
  if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
    clearOtp(user); await user.save();
    return { ok: false, error: 'Too many incorrect attempts. Request a new code.' };
  }
  if (!(await bcrypt.compare(code, user.otpCode))) {
    user.otpAttempts += 1;
    const exhausted = user.otpAttempts >= MAX_OTP_ATTEMPTS;
    if (exhausted) clearOtp(user);
    await user.save();
    return { ok: false, error: exhausted ? 'Too many incorrect attempts. Request a new code.' : 'The code is incorrect.' };
  }
  return { ok: true };
}

router.post('/register', async (req, res) => {
  const data = registerSchema.parse(req.body);
  const email = data.email.toLowerCase();
  try { if (!(await hasMailDomain(email))) return res.status(400).json({ error: 'That email domain cannot receive mail. Check the address and try again.' }); }
  catch { return res.status(503).json({ error: 'Email domain verification is temporarily unavailable. Please try again shortly.' }); }
  if (await User.exists({ email })) return res.status(409).json({ error: 'An account with this email already exists. Sign in or reset your password.' });
  if (await usernameExists(data.username)) return res.status(409).json({ error: 'That username is already taken. Choose another one.' });
  const passwordHash = await bcrypt.hash(data.password, 12);
  const code = generateOtp();
  const user = await User.create({ ...data, accountTier: data.role === 'vendor' ? 'vendor' : 'individual', usernameKey: usernameKey(data.username), email, passwordHash, isVerified: false, authProviders: ['password'] });
  setOtp(user, code, 'verify_email');
  await user.save();
  try { await sendOtp(email, code, 'verify_email'); }
  catch (error) { await User.deleteOne({ _id: user._id }); throw error; }
  res.status(201).json({ requiresVerification: true, email, message: 'We sent a verification code to your email.' });
});

router.post('/verify-otp', async (req, res) => {
  const { email, otp } = z.object({ email: z.email().max(254), otp: otpSchema }).parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+otpCode +otpExpiresAt +otpAttempts +otpPurpose +refreshToken');
  if (!user || user.isVerified) return res.status(400).json({ error: 'This verification code is invalid or expired.' });
  const result = await validateOtp(user, otp, 'verify_email');
  if (!result.ok) return res.status(400).json({ error: result.error });
  user.isVerified = true;
  clearOtp(user);
  const tokens = await issueSession(user);
  res.json(tokens);
});

router.post('/resend-verification', async (req, res) => {
  const { email } = emailSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+otpCode +otpExpiresAt +otpAttempts +otpPurpose');
  if (user && !user.isVerified) {
    const code = generateOtp(); setOtp(user, code, 'verify_email'); await user.save();
    await sendOtp(normalizedEmail, code, 'verify_email');
  }
  res.json({ message: 'If this email has an unverified account, a new code has been sent.' });
});

router.post('/login', async (req, res) => {
  const data = loginSchema.parse(req.body);
  const user = await User.findOne({ email: data.email.toLowerCase() }).select('+passwordHash +refreshToken');
  if (!user?.passwordHash || !(await bcrypt.compare(data.password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  if (user.isBanned) return res.status(403).json({ error: 'This account has been suspended. Contact BarterShelf support if you think this is a mistake.' });
  if (!user.isVerified) return res.status(403).json({ error: 'Verify your email before signing in. You can request a new verification code.' , code: 'EMAIL_NOT_VERIFIED' });
  res.json(await issueSession(user));
});

router.post('/forgot-password', async (req, res) => {
  const { email } = emailSchema.parse(req.body);
  const normalizedEmail = email.toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash +otpCode +otpExpiresAt +otpAttempts +otpPurpose');
  if (user?.passwordHash) {
    const code = generateOtp(); setOtp(user, code, 'reset_password'); await user.save();
    try { await sendOtp(normalizedEmail, code, 'reset_password'); }
    catch (error) { console.error('Password reset email delivery failed:', error instanceof Error ? error.message : 'Unknown error'); }
  }
  res.status(200).json({ message: 'If an account exists, a reset code has been sent.' });
});

router.post('/reset-password', async (req, res) => {
  const data = z.object({ email: z.email().max(254), otp: otpSchema, newPassword: z.string().min(10).max(128) }).parse(req.body);
  const user = await User.findOne({ email: data.email.toLowerCase() }).select('+otpCode +otpExpiresAt +otpAttempts +otpPurpose +refreshToken');
  const result = await validateOtp(user, data.otp, 'reset_password');
  if (!result.ok) return res.status(400).json({ error: result.error });
  user.passwordHash = await bcrypt.hash(data.newPassword, 12);
  user.refreshToken = undefined;
  clearOtp(user);
  await user.save();
  res.json({ message: 'Password reset successfully. Sign in with your new password.' });
});

router.post('/refresh', async (req, res) => {
  const { refreshToken } = z.object({ refreshToken: z.string().min(20).max(4096) }).parse(req.body);
  try {
    const payload = jwt.verify(refreshToken, process.env.JWT_SECRET, { issuer: 'bartershelf-api', audience: 'bartershelf-mobile' });
    if (payload.typ !== 'refresh' || typeof payload.sub !== 'string') throw new Error('Invalid token type.');
    const user = await User.findById(payload.sub).select('+refreshToken');
    if (!user || !user.refreshToken || user.refreshToken !== hash(refreshToken) || user.isBanned || !user.isVerified) return res.status(401).json({ error: 'Refresh token is invalid or expired. Sign in again.' });
    return res.json(await issueSession(user));
  } catch {
    return res.status(401).json({ error: 'Refresh token is invalid or expired. Sign in again.' });
  }
});

router.post('/oauth/:provider', async (req, res) => {
  const provider = req.params.provider;
  if (!['google', 'apple'].includes(provider)) return res.status(404).json({ error: 'Unsupported sign-in provider.' });
  const { idToken, role } = z.object({ idToken: z.string().min(20).max(8192), role: z.enum(['buyer', 'individual_seller', 'vendor']).default('buyer') }).parse(req.body);
  const audience = provider === 'google'
    ? (process.env.GOOGLE_OAUTH_CLIENT_IDS ?? '').split(',').map(value => value.trim().replace(/^(['"])(.*)\1$/, '$2').trim()).filter(Boolean)
    : [process.env.APPLE_CLIENT_ID ?? 'com.ameywakade.bartershelf'].map(value => value.trim()).filter(Boolean);
  if (!audience.length) return res.status(503).json({ error: `${provider} sign-in is not configured on the server.` });
  try {
    const jwks = provider === 'google' ? GOOGLE_JWKS : APPLE_JWKS;
    const issuer = provider === 'google' ? ['https://accounts.google.com', 'accounts.google.com'] : ['https://appleid.apple.com'];
    const { payload } = await jwtVerify(idToken, jwks, { issuer, audience });
    if (typeof payload.email !== 'string' || !(payload.email_verified === true || payload.email_verified === 'true')) return res.status(401).json({ error: 'The provider did not confirm this email address.' });
    const email = payload.email.toLowerCase();
    let user = await User.findOne({ email }).select('+refreshToken');
    if (!user) {
      const providerName = typeof payload.name === 'string' ? payload.name : (typeof payload.given_name === 'string' ? payload.given_name : email.split('@')[0]);
      const candidate = await uniqueProviderUsername(providerName);
      user = await User.create({ email, ...candidate, role, accountTier: role === 'vendor' ? 'vendor' : 'individual', isVerified: true, authProviders: [provider] });
    } else {
      if (user.isBanned) return res.status(403).json({ error: 'This account has been suspended.' });
      if (!user.isVerified) { user.isVerified = true; clearOtp(user); }
      if (!user.authProviders.includes(provider)) user.authProviders.push(provider);
    }
    res.json(await issueSession(user));
  } catch (error) {
    console.warn('[auth] OAuth token verification failed:', { provider, code: error?.code, claim: error?.claim, message: error?.message });
    if (error?.code === 'ERR_JWT_EXPIRED') return res.status(401).json({ error: 'Provider sign-in expired. Please try again.' });
    return res.status(401).json({ error: 'Could not verify sign-in with this provider.' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  await User.findByIdAndUpdate(req.user.id, { $unset: { refreshToken: 1 } });
  res.status(204).end();
});

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/me/email-change', requireAuth, async (req, res) => {
  const { email: rawEmail } = z.object({ email: z.email().max(254) }).parse(req.body);
  const email = rawEmail.toLowerCase();
  try { if (!(await hasMailDomain(email))) return res.status(400).json({ error: 'That email domain cannot receive mail. Check the address and try again.' }); }
  catch { return res.status(503).json({ error: 'Email domain verification is temporarily unavailable. Please try again shortly.' }); }
  if (email === req.user.email.toLowerCase()) return res.status(400).json({ error: 'This is already your current email address.' });
  if (await User.exists({ email, _id: { $ne: req.user.id } })) return res.status(409).json({ error: 'An account with this email already exists.' });

  const user = await User.findById(req.user.id).select('+emailChangeOtpHash +emailChangeOtpExpiresAt +emailChangeOtpAttempts +pendingEmail');
  if (!user) return res.status(401).json({ error: 'Your session has expired. Sign in again.' });
  const code = generateOtp();
  user.pendingEmail = email;
  user.emailChangeOtpHash = await bcrypt.hash(code, 12);
  user.emailChangeOtpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
  user.emailChangeOtpAttempts = 0;
  await user.save();
  try { await sendOtp(email, code, 'change_email'); }
  catch (error) {
    user.pendingEmail = undefined;
    user.emailChangeOtpHash = undefined;
    user.emailChangeOtpExpiresAt = undefined;
    user.emailChangeOtpAttempts = 0;
    await user.save();
    throw error;
  }
  res.json({ message: 'A verification code has been sent to the new email address.' });
});

router.post('/me/email-change/verify', requireAuth, async (req, res) => {
  const { email: rawEmail, otp } = z.object({ email: z.email().max(254), otp: otpSchema }).parse(req.body);
  const user = await User.findById(req.user.id).select('+emailChangeOtpHash +emailChangeOtpExpiresAt +emailChangeOtpAttempts +pendingEmail');
  if (!user || !user.pendingEmail || user.pendingEmail !== rawEmail.toLowerCase() || !user.emailChangeOtpHash || !user.emailChangeOtpExpiresAt) {
    return res.status(400).json({ error: 'Request a new verification code for that email address.' });
  }
  if (user.emailChangeOtpExpiresAt.getTime() <= Date.now()) {
    user.pendingEmail = undefined; user.emailChangeOtpHash = undefined; user.emailChangeOtpExpiresAt = undefined; user.emailChangeOtpAttempts = 0;
    await user.save();
    return res.status(400).json({ error: 'That verification code expired. Request another one.' });
  }
  if (user.emailChangeOtpAttempts >= MAX_OTP_ATTEMPTS) {
    user.pendingEmail = undefined; user.emailChangeOtpHash = undefined; user.emailChangeOtpExpiresAt = undefined; user.emailChangeOtpAttempts = 0;
    await user.save();
    return res.status(400).json({ error: 'Too many incorrect attempts. Request another code.' });
  }
  if (!(await bcrypt.compare(otp, user.emailChangeOtpHash))) {
    user.emailChangeOtpAttempts += 1;
    await user.save();
    return res.status(400).json({ error: 'The verification code is incorrect.' });
  }
  if (await User.exists({ email: user.pendingEmail, _id: { $ne: user.id } })) return res.status(409).json({ error: 'An account with this email already exists.' });
  user.email = user.pendingEmail;
  user.pendingEmail = undefined; user.emailChangeOtpHash = undefined; user.emailChangeOtpExpiresAt = undefined; user.emailChangeOtpAttempts = 0;
  await user.save();
  res.json({ user: publicUser(user) });
});

const savedAddressInputSchema = z.object({
  label: z.enum(['home', 'work', 'other']),
  customName: z.string().trim().max(40).optional().default(''),
  localityName: z.string().trim().min(1).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

router.patch('/me', requireAuth, async (req, res) => {
  const schema = z.object({
    location: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), localityName: z.string().trim().max(120).optional() }).optional(),
    activeAddressLabel: z.enum(['gps', 'home', 'work', 'other']).optional(),
    savedAddresses: z.array(savedAddressInputSchema).max(3).optional(),
    radiusPreference: z.number().int().min(1).max(10).optional(),
    username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9._]+$/, 'Username may contain letters, numbers, dots and underscores.').optional(),
    avatarUrl: z.union([z.url().max(2048), z.literal('')]).optional(),
  }).refine(value => Object.keys(value).length > 0, 'Provide at least one profile change.');
  const patch = schema.parse(req.body);
  const usernameChanged = Boolean(patch.username && patch.username !== req.user.username);
  const usernameCooldownMs = 60 * 24 * 60 * 60 * 1000;
  if (usernameChanged && req.user.usernameChangedAt && Date.now() - req.user.usernameChangedAt.getTime() < usernameCooldownMs) {
    const nextAllowedAt = new Date(req.user.usernameChangedAt.getTime() + usernameCooldownMs);
    return res.status(429).json({ code: 'USERNAME_CHANGE_COOLDOWN', error: `You can change your username again on ${nextAllowedAt.toISOString()}.`, usernameChangeAvailableAt: nextAllowedAt });
  }
  if (usernameChanged && await usernameExists(patch.username, req.user.id)) return res.status(409).json({ error: 'That username is already taken. Try another one.' });
  if (patch.avatarUrl) {
    let pathname = '';
    try { pathname = new URL(patch.avatarUrl).pathname; } catch { return res.status(400).json({ error: 'Choose a profile photo uploaded from this account.' }); }
    const id = escapeRegex(String(req.user.id));
    if (!new RegExp(`(?:/bartershelf/${id}/|/uploads/${id}/)`).test(pathname)) return res.status(400).json({ error: 'Choose a profile photo uploaded from this account.' });
  }
  if (patch.savedAddresses) {
    const byLabel = new Map();
    for (const addr of patch.savedAddresses) byLabel.set(addr.label, addr);
    patch.savedAddresses = [...byLabel.values()];
  }
  const update = { $set: { ...patch } };
  if (patch.username) update.$set.usernameKey = usernameKey(patch.username);
  if (usernameChanged) update.$set.usernameChangedAt = new Date();
  const previousAvatar = req.user.avatarUrl;
  const user = usernameChanged
    ? await User.findOneAndUpdate({ _id: req.user.id, $or: [{ usernameChangedAt: null }, { usernameChangedAt: { $lte: new Date(Date.now() - usernameCooldownMs) } }] }, update, { new: true, runValidators: true })
    : await User.findByIdAndUpdate(req.user.id, update, { new: true, runValidators: true });
  if (!user && usernameChanged) return res.status(429).json({ code: 'USERNAME_CHANGE_COOLDOWN', error: 'Your username was changed recently. You can change it again after 60 days.' });
  if (patch.avatarUrl !== undefined && previousAvatar && patch.avatarUrl !== previousAvatar) {
    deleteListingImages([previousAvatar], req.user.id).catch(error => console.warn('Could not remove replaced profile photo:', error.message));
  }
  res.json({ user: publicUser(user) });
});

router.put('/me/addresses', requireAuth, async (req, res) => {
  const input = savedAddressInputSchema.parse(req.body);
  const existing = (req.user.savedAddresses ?? []).filter(item => item.label !== input.label);
  existing.push(input);
  const update = { savedAddresses: existing };
  if (req.user.activeAddressLabel === input.label || !req.user.location) {
    update.location = { latitude: input.latitude, longitude: input.longitude, localityName: input.localityName };
  }
  const user = await User.findByIdAndUpdate(req.user.id, { $set: update }, { new: true, runValidators: true });
  res.json({ user: publicUser(user) });
});

router.delete('/me/addresses/:label', requireAuth, async (req, res) => {
  const label = z.enum(['home', 'work', 'other']).parse(req.params.label);
  const existing = (req.user.savedAddresses ?? []).filter(item => item.label !== label);
  const update = { savedAddresses: existing };
  if (req.user.activeAddressLabel === label) update.activeAddressLabel = 'gps';
  const user = await User.findByIdAndUpdate(req.user.id, { $set: update }, { new: true, runValidators: true });
  res.json({ user: publicUser(user) });
});

export default router;
