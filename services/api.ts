import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { AppUser, BundleMatch, ChatMessage, ChatThread, Listing, ListingDraft, NeighborhoodLocation, RequestedBundleItem, SalesSummary, UserRole } from '@/types';

function getApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  if (Constants.expoConfig?.extra?.apiUrl) return Constants.expoConfig.extra.apiUrl as string;
  const hostUri = Constants.expoConfig?.hostUri;
  if (__DEV__ && hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp) return `http://${hostIp}:4000/api`;
  }
  if (__DEV__) return 'http://192.168.1.33:4000/api';
  throw new Error('BarterShelf is missing its production API URL. Configure EXPO_PUBLIC_API_URL as an HTTPS URL before building.');
}
const API_URL = getApiUrl();
export function getPublicWebUrl(path: '/privacy-policy' | '/delete-account') {
  return `${API_URL.replace(/\/api\/?$/, '')}${path}`;
}
const SESSION_KEY = 'bartershelf.session.v1';
const ACCESS_TOKEN_KEY = 'bartershelf.access-token.v1';
const REFRESH_TOKEN_KEY = 'bartershelf.refresh-token.v1';
type Session = { token: string; refreshToken: string; user: AppUser };
let session: Session | null = null;
let refreshing: Promise<boolean> | null = null;
export class ApiError extends Error { constructor(message: string, public status = 0) { super(message); this.name = 'ApiError'; } }

export async function restoreSession(): Promise<Session | null> {
  const [accessToken, refreshToken, stored] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY), SecureStore.getItemAsync(REFRESH_TOKEN_KEY), AsyncStorage.getItem(SESSION_KEY),
  ]);
  const previous = stored ? JSON.parse(stored) as Partial<Session> : null;
  const migratedAccess = accessToken ?? previous?.token;
  const migratedRefresh = refreshToken ?? previous?.refreshToken;
  session = previous?.user && migratedAccess && migratedRefresh ? { token: migratedAccess, refreshToken: migratedRefresh, user: previous.user } : null;
  if (session) await storeTokens(session.token, session.refreshToken);
  else await Promise.all([SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY), SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)]);
  if (stored) await AsyncStorage.removeItem(SESSION_KEY);
  if (session) {
    try { const result = await request<{ user: AppUser }>('/auth/me'); session.user = result.user; await persistSession(); }
    catch (error) { if (error instanceof ApiError && error.status === 401) await clearSession(); }
  }
  return session;
}
export function getSession() { return session; }
export async function fetchVendorSubscriptionStatus() {
  return request<{ active: boolean; expiresAt: string | null }>('/billing/status');
}
async function storeTokens(accessToken: string, refreshToken: string) {
  await Promise.all([SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken), SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken)]);
}
export async function persistSession() {
  if (session) await Promise.all([storeTokens(session.token, session.refreshToken), AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ user: session.user }))]);
}
export async function clearSession() {
  session = null;
  await Promise.all([SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY), SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY), AsyncStorage.removeItem(SESSION_KEY)]);
}
export async function refreshCurrentUser() {
  if (!session) return null;
  const result = await request<{ user: AppUser }>('/auth/me');
  session.user = result.user;
  await persistSession();
  return result.user;
}
export async function updateProfile(input: { username?: string; avatarUrl?: string }) {
  const result = await request<{ user: AppUser }>('/auth/me', { method: 'PATCH', body: JSON.stringify(input) });
  if (session) { session.user = result.user; await persistSession(); }
  return result.user;
}
export async function requestEmailChange(email: string) {
  return request<{ message: string }>('/auth/me/email-change', { method: 'POST', body: JSON.stringify({ email }) });
}
export async function verifyEmailChange(email: string, otp: string) {
  const result = await request<{ user: AppUser }>('/auth/me/email-change/verify', { method: 'POST', body: JSON.stringify({ email, otp }) });
  if (session) { session.user = result.user; await persistSession(); }
  return result.user;
}
export async function deleteAccount() {
  await request('/users/account', { method: 'DELETE' });
  await clearSession();
}
export async function signOutSession() {
  try { if (session) await request('/auth/logout', { method: 'POST' }); }
  finally { await clearSession(); }
}
export async function blockUser(userId: string) {
  await request('/users/block', { method: 'POST', body: JSON.stringify({ userId }) });
}
export async function fetchBlockedUsers() {
  const result = await request<{ users: { id: string; username: string; role: UserRole; vendorVerified: boolean }[] }>('/users/blocked');
  return result.users;
}
export async function unblockUser(userId: string) {
  await request(`/users/block/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}
export async function saveExpoPushToken(token: string) {
  await request('/users/push-token', { method: 'POST', body: JSON.stringify({ token }) });
}
export async function removeExpoPushToken(token: string) {
  await request('/users/push-token', { method: 'DELETE', body: JSON.stringify({ token }) });
}
export type ReportReason = 'spam' | 'scam' | 'inappropriate_content' | 'offensive';
export async function submitReport(targetId: string, targetType: 'listing' | 'chat_message', reason: ReportReason, details = '') {
  return request<{ reportId: string; status: 'pending' }>('/reports', { method: 'POST', body: JSON.stringify({ targetId, targetType, reason, details }) });
}
export interface AdminReport {
  id: string;
  targetId: string;
  targetType: 'listing' | 'chat_message';
  reason: ReportReason;
  details: string;
  status: 'pending' | 'reviewed' | 'dismissed';
  createdAt: string;
  reporter: { id: string; username: string; email: string; role: UserRole | 'admin' } | null;
  target: (Record<string, unknown> & { ownerId?: AdminReportUser; senderId?: AdminReportUser; title?: string; description?: string; text?: string }) | null;
}
export interface AdminReportUser { _id: string; username: string; email?: string; role?: UserRole | 'admin'; isBanned?: boolean }
export type AdminReportStatus = 'pending' | 'reviewed' | 'dismissed' | 'all';
export type AdminReportAction = 'dismiss' | 'review' | 'ban_user_and_remove_listing';
export async function fetchAdminReports(status: AdminReportStatus = 'pending') {
  return request<{ reports: AdminReport[] }>(`/admin/reports?status=${status}`);
}
export async function moderateReport(id: string, action: AdminReportAction) {
  return request<{ reportId: string; status: 'reviewed' | 'dismissed'; action: AdminReportAction; bannedUserId: string | null; deactivatedListingCount: number }>(`/admin/reports/${encodeURIComponent(id)}/resolve`, { method: 'PATCH', body: JSON.stringify({ action }) });
}
export type AdminDeletionRequestStatus = 'pending' | 'verified' | 'processing' | 'completed' | 'rejected' | 'all';
export interface AdminDeletionRequest { id: string; email: string; status: Exclude<AdminDeletionRequestStatus, 'all'>; createdAt: string; verifiedAt: string | null; resolvedAt: string | null }
export type AdminDeletionAction = 'verify' | 'reject' | 'complete';
export async function fetchAdminDeletionRequests(status: AdminDeletionRequestStatus = 'pending') {
  return request<{ requests: AdminDeletionRequest[] }>(`/admin/deletion-requests?status=${status}`);
}
export async function resolveAdminDeletionRequest(id: string, action: AdminDeletionAction) {
  return request<{ requestId: string; status: Exclude<AdminDeletionRequestStatus, 'all'> }>(`/admin/deletion-requests/${encodeURIComponent(id)}/resolve`, { method: 'PATCH', body: JSON.stringify({ action }) });
}
export async function submitReview(transactionId: string, rating: number, comment: string) {
  return request<{ review: { id: string; rating: number; comment: string; createdAt: string } }>('/reviews', { method: 'POST', body: JSON.stringify({ transactionId, rating, comment }) });
}
export async function fetchMyTransactionReview(transactionId: string) {
  return request<{ review: { id: string; rating: number; comment: string; createdAt: string } | null }>(`/reviews/transaction/${encodeURIComponent(transactionId)}`);
}
export interface SavedSearchRecord { id: string; query: string; category: string; maxDistance: number; active: boolean; location: NeighborhoodLocation; createdAt: string }
export async function fetchSavedSearches() { return request<{ searches: SavedSearchRecord[] }>('/saved-searches'); }
export async function createSavedSearch(input: { query: string; category: string; maxDistance: number; location: NeighborhoodLocation }) {
  return request<{ search: SavedSearchRecord }>('/saved-searches', { method: 'POST', body: JSON.stringify(input) });
}
export async function setSavedSearchActive(id: string, active: boolean) {
  return request<{ search: SavedSearchRecord }>(`/saved-searches/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ active }) });
}
export async function deleteSavedSearch(id: string) { await request(`/saved-searches/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
export interface SellerAnalytics { totalListingViews: number; activeChatsInitiated: number; completedTransactions: number; totalEarnings: number; activeListings: number; trends: { day: string; views: number; sales: number; transactions: number }[] }
export async function fetchSellerAnalytics() { return request<SellerAnalytics>('/sellers/analytics'); }
export async function fetchMyTransactions() { return request<{ transactions: Record<string, any>[] }>('/transactions/mine'); }
export async function createDispute(input: { transactionId: string; reason: string; evidenceImages: string[] }) {
  return request<{ dispute: Record<string, any> }>('/disputes', { method: 'POST', body: JSON.stringify(input) });
}
export async function fetchMyDisputes() { return request<{ disputes: Record<string, any>[] }>('/disputes/mine'); }
export async function fetchAdminDisputes() { return request<{ disputes: Record<string, any>[] }>('/admin/disputes'); }
export async function moderateDispute(id: string, status: 'under_review' | 'resolved', resolutionNote = '') {
  return request<{ dispute: { id: string; status: string; resolutionNote: string; resolvedAt: string | null } }>(`/admin/disputes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status, resolutionNote }) });
}

async function refreshAccessToken(): Promise<boolean> {
  if (!session?.refreshToken) return false;
  if (!refreshing) refreshing = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: session?.refreshToken }) });
      if (!response.ok) return false;
      const tokens = await response.json() as { accessToken?: string; token?: string; refreshToken?: string };
      if (!tokens.refreshToken || !(tokens.accessToken ?? tokens.token)) return false;
      session = { ...session!, token: tokens.accessToken ?? tokens.token!, refreshToken: tokens.refreshToken };
      await persistSession();
      return true;
    } catch { return false; }
    finally { refreshing = null; }
  })();
  return refreshing;
}
async function request<T>(path: string, options: RequestInit = {}, authenticated = true, retry = true): Promise<T> {
  let response: Response;
  const send = () => fetch(`${API_URL}${path}`, { ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(authenticated && session ? { Authorization: `Bearer ${session.token}` } : {}), ...options.headers } });
  try { response = await send(); }
  catch (error) {
    console.warn(`[API] ${options.method ?? 'GET'} ${API_URL}${path} failed:`, error);
    const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
    throw new ApiError(`Cannot reach BarterShelf API at ${API_URL}${detail}. Check the backend is running and set expo.extra.apiUrl to your computer's LAN IP for a physical phone.`);
  }
  if (response.status === 401 && authenticated && retry && path !== '/auth/refresh' && await refreshAccessToken()) {
    try { response = await send(); }
    catch (error) {
      console.warn(`[API] ${options.method ?? 'GET'} ${API_URL}${path} retry failed:`, error);
      const detail = error instanceof Error && error.message ? ` (${error.message})` : '';
      throw new ApiError(`Cannot reach BarterShelf API at ${API_URL}${detail}. Check the backend is running and set expo.extra.apiUrl to your computer's LAN IP for a physical phone.`);
    }
  } else if (response.status === 401 && authenticated && retry && path !== '/auth/refresh') {
    await clearSession();
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.error ?? `Request failed (${response.status}).`, response.status);
  return payload as T;
}
function setSession(value: Session) { session = value; return persistSession(); }

export async function signUp(input: { username: string; email: string; password: string; role: UserRole }): Promise<{ email: string }> {
  const result = await request<{ email: string }>('/auth/register', { method: 'POST', body: JSON.stringify(input) }, false); return result;
}
export async function signIn(email: string, password: string): Promise<AppUser> {
  const result = await request<Session>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false); await setSession(result); return result.user;
}
export async function verifyEmailCode(email: string, otp: string): Promise<AppUser> {
  const result = await request<Session>('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ email, otp }) }, false); await setSession(result); return result.user;
}
export async function resendVerificationCode(email: string) {
  return request<{ message: string }>('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) }, false);
}
export async function requestPasswordReset(email: string) {
  return request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }, false);
}
export async function resetPassword(email: string, otp: string, newPassword: string) {
  return request<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, otp, newPassword }) }, false);
}
export async function signInWithProvider(provider: 'google' | 'apple', idToken: string, role: UserRole = 'buyer'): Promise<AppUser> {
  const result = await request<Session>(`/auth/oauth/${provider}`, { method: 'POST', body: JSON.stringify({ idToken, role }) }, false); await setSession(result); return result.user;
}
export async function updateNeighborhood(location: NeighborhoodLocation) {
  if (!session) throw new ApiError('Sign in to save your neighborhood.');
  const result = await request<{ user: AppUser }>('/auth/me', { method: 'PATCH', body: JSON.stringify({ location }) }); session.user = result.user; await persistSession(); return result.user;
}
export async function updateRadiusPreference(radiusPreference: number) {
  if (!session) throw new ApiError('Sign in to save your radius preference.');
  await request('/listings/mine/preferences', { method: 'PATCH', body: JSON.stringify({ radiusPreference }) });
  session.user.radiusPreference = radiusPreference; await persistSession();
}

export async function fetchNearbyListingsPage(location: NeighborhoodLocation, radius: number, filters: { condition?: string; transactionType?: string; category?: string; q?: string }, limit = 20, skip = 0) {
  const query = new URLSearchParams({ lat: String(location.latitude), lng: String(location.longitude), radius: String(radius), limit: String(limit), skip: String(skip), ...Object.fromEntries(Object.entries(filters).filter(([, value]) => Boolean(value)) as [string, string][]) });
  const result = await request<{ listings: Record<string, unknown>[]; hasMore: boolean; nextSkip: number | null }>(`/listings/nearby?${query}`);
  return { ...result, listings: result.listings.map(normalizeListing) };
}
export async function fetchNearbyListings(location: NeighborhoodLocation, radius: number, filters: { condition?: string; transactionType?: string; q?: string }) {
  const page = await fetchNearbyListingsPage(location, radius, filters, 100, 0);
  return page.listings;
}
export async function fetchMyListings() { const result = await request<{ listings: Record<string, unknown>[] }>('/listings/mine'); return result.listings.map(normalizeListing); }
export async function updateListingStatus(id: string,status: Listing['status']) { const result=await request<{listing:Record<string,unknown>}>(`/listings/${id}/status`,{method:'PATCH',body:JSON.stringify({status})});return normalizeListing(result.listing); }
export async function fetchListing(id: string) { const result = await request<{ listing: Record<string, unknown> }>(`/listings/${id}`); return normalizeListing(result.listing); }
function imageMetadata(uri: string, index: number) {
  const clean = uri.split('?')[0].split('#')[0];
  const extMatch = /\.([a-z0-9]+)$/i.exec(clean);
  const rawExt = extMatch?.[1]?.toLowerCase();
  const map: Record<string, { ext: string; type: string }> = {
    jpg: { ext: 'jpg', type: 'image/jpeg' },
    jpeg: { ext: 'jpg', type: 'image/jpeg' },
    png: { ext: 'png', type: 'image/png' },
    webp: { ext: 'webp', type: 'image/webp' },
    gif: { ext: 'gif', type: 'image/gif' },
    heic: { ext: 'heic', type: 'image/heic' },
    heif: { ext: 'heif', type: 'image/heif' },
    avif: { ext: 'avif', type: 'image/avif' },
  };
  const info = (rawExt && map[rawExt]) || { ext: 'jpg', type: 'image/jpeg' };
  return { name: `listing-${Date.now()}-${index}.${info.ext}`, type: info.type };
}
function sendMultipartWithXhr<T>(path: string, buildForm: () => FormData, authenticated = true, retry = true): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`);
    if (authenticated && session) xhr.setRequestHeader('Authorization', `Bearer ${session.token}`);
    xhr.onload = async () => {
      if (xhr.status === 401 && authenticated && retry) {
        if (await refreshAccessToken()) {
          sendMultipartWithXhr<T>(path, buildForm, authenticated, false).then(resolve, reject);
          return;
        }
        await clearSession();
      }
      let payload: Record<string, any> = {};
      try { payload = xhr.responseText ? JSON.parse(xhr.responseText) : {}; } catch { payload = {}; }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(payload.error ?? `Request failed (${xhr.status}).`, xhr.status));
        return;
      }
      resolve(payload as T);
    };
    xhr.onerror = () => {
      reject(new ApiError(`Cannot reach BarterShelf API at ${API_URL}. Check the backend is running and set expo.extra.apiUrl to your computer's LAN IP for a physical phone.`));
    };
    xhr.ontimeout = () => {
      reject(new ApiError('Photo upload timed out. Check your connection and try again.'));
    };
    xhr.send(buildForm());
  });
}
export async function uploadImages(uris: string[]) {
  if (!uris.length) return [];
  const localIndices: number[] = [];
  const localUris: string[] = [];
  uris.forEach((uri, index) => {
    if (!/^https?:\/\//i.test(uri)) {
      localIndices.push(index);
      localUris.push(uri);
    }
  });
  if (!localUris.length) return uris;

  let uploaded: string[];
  if (Platform.OS === 'web') {
    const form = new FormData();
    await Promise.all(localUris.map(async (uri, index) => {
      const { name, type } = imageMetadata(uri, index);
      const blob = await (await fetch(uri)).blob();
      form.append('images', blob.type ? blob : new Blob([blob], { type }), name);
    }));
    const result = await request<{ images: string[] }>('/uploads/images', { method: 'POST', body: form });
    uploaded = result.images;
  } else {
    const buildForm = () => {
      const form = new FormData();
      for (const [index, uri] of localUris.entries()) {
        const { name, type } = imageMetadata(uri, index);
        form.append('images', { uri, name, type } as unknown as Blob);
      }
      return form;
    };
    const result = await sendMultipartWithXhr<{ images: string[] }>('/uploads/images', buildForm);
    uploaded = result.images;
  }

  const merged = [...uris];
  localIndices.forEach((originalIndex, i) => {
    if (uploaded[i]) merged[originalIndex] = uploaded[i];
  });
  return merged;
}
export async function publishListings(listings: ListingDraft[]) { const result = await request<{ listings: Record<string, unknown>[] }>('/listings', { method: 'POST', body: JSON.stringify(listings) }); return result.listings.map(normalizeListing); }
export async function fetchSalesSummary(): Promise<SalesSummary> {
  const result = await request<SalesSummary & { transactions: (SalesSummary['transactions'][number] & { _id?: string; id?: string })[] }>('/transactions/sales');
  return { ...result, transactions: result.transactions.map(item => ({ ...item, id: item.id ?? (item as SalesSummary['transactions'][number] & {_id?:string})._id ?? '' })) };
}
export async function approveTransaction(id:string){return request<{transaction:Record<string,any>}>(`/transactions/${id}/approve`,{method:'PATCH',body:'{}'});}
export async function completeTransaction(id: string) { return request<{transaction:Record<string,any>}>(`/transactions/${id}/complete`, { method: 'PATCH', body: '{}' }); }
export async function startTransaction(listingId: string, type: 'sale' | 'rental', days?: number) { return request('/transactions', { method: 'POST', body: JSON.stringify({ listingId, type, days }) }); }
export async function getTransaction(id: string) { return request<{ transaction: Record<string, any> }>(`/transactions/${encodeURIComponent(id)}`); }
export async function setRentalDepositState(id: string, state: 'held_in_escrow' | 'refunded_to_buyer' | 'deducted_for_damage') {
  return request<{ transaction: Record<string, any> }>(`/transactions/${encodeURIComponent(id)}/deposit`, { method: 'PATCH', body: JSON.stringify({ state }) });
}
export async function fetchChats(): Promise<ChatThread[]> {
  const result = await request<{ chats: Record<string, any>[] }>('/chats');
  return result.chats.map(chat => ({ id: String(chat._id ?? chat.id), listing: { id: String(chat.listingId?._id ?? ''), title: chat.listingId?.title ?? 'Listing', images: chat.listingId?.images ?? [], ownerId: String(chat.listingId?.ownerId ?? '') }, participants: (chat.participants ?? []).map((person: Record<string, any>) => ({ id: String(person._id), username: person.username, avatarUrl: person.avatarUrl, role: person.role, vendorVerified: person.vendorVerified })), lastMessage: chat.lastMessage ?? '', updatedAt: chat.updatedAt }));
}
export async function createChat(listingId: string): Promise<ChatThread> {
  const result = await request<{ chat: Record<string, any> }>('/chats', { method: 'POST', body: JSON.stringify({ listingId }) });
  const chat = result.chat; return { id: String(chat._id), listing: { id: String(chat.listingId?._id), title: chat.listingId?.title ?? 'Listing', images: chat.listingId?.images ?? [], ownerId: String(chat.listingId?.ownerId) }, participants: (chat.participants ?? []).map((person: Record<string, any>) => ({ id: String(person._id), username: person.username, avatarUrl: person.avatarUrl, role: person.role, vendorVerified: person.vendorVerified })), lastMessage: chat.lastMessage ?? '', updatedAt: chat.updatedAt };
}
export async function fetchChatMessages(chatId: string): Promise<ChatMessage[]> {
  const result = await request<{ messages: Record<string, any>[] }>(`/chats/${chatId}/messages`);
  return result.messages.map(message => ({ id: String(message._id), chatId: String(message.chatId), senderId: message.senderId?._id ? { id: String(message.senderId._id), username: message.senderId.username } : String(message.senderId), text: message.text, kind: message.kind, offer: message.offer, createdAt: message.createdAt }));
}
export async function postChatMessage(chatId: string, text: string, offer?: ChatMessage['offer']) {
  return request<{message: Record<string, any>}>(`/chats/${chatId}/messages`, { method: 'POST', body: JSON.stringify({ text, kind: offer ? offer.type === 'cash' ? 'cash_offer' : 'trade_offer' : 'text', offer }) });
}
export async function respondToChatOffer(chatId: string, messageId: string, decision: 'accept' | 'reject') {
  return request<{ message: Record<string, any>; transaction?: Record<string, any> }>(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/response`, { method: 'POST', body: JSON.stringify({ decision }) });
}
export async function findBundles(requestedItems: RequestedBundleItem[], location: NeighborhoodLocation, radius: number) {
  const result = await request<{ matches: (Omit<BundleMatch, 'matchedItems'> & { matchedItems: { requestedItem: RequestedBundleItem; listing: Record<string, unknown>; score: number }[] })[]; radiusKm: number; requestedCount: number }>('/bundle-match', { method: 'POST', body: JSON.stringify({ requestedItems, latitude: location.latitude, longitude: location.longitude, radius }) });
  return { ...result, matches: result.matches.map(match => ({ ...match, matchedItems: match.matchedItems.map(item => ({ ...item, listing: normalizeListing(item.listing) })) })) } as { matches: BundleMatch[]; radiusKm: number; requestedCount: number };
}
function normalizeListing(raw: Record<string, any>): Listing {
  const owner = raw.ownerId && typeof raw.ownerId === 'object' ? raw.ownerId : null;
  const location = raw.location?.coordinates ? { latitude: raw.location.coordinates[1], longitude: raw.location.coordinates[0], localityName: raw.localityName ?? '' } : raw.location;
  return { ...raw, id: String(raw._id ?? raw.id), ownerId: String(owner?._id ?? raw.ownerId), ownerName: owner?.username ?? raw.ownerName ?? 'Neighbor', ownerRole: owner?.role, ownerAvatarUrl: owner?.avatarUrl, vendorVerified: owner?.vendorVerified, ownerVerified: owner?.isVerified, ownerAverageRating: owner?.averageRating, ownerReviewCount: owner?.reviewCount, ownerCreatedAt: owner?.createdAt, ownerResponseTimeMinutes: raw.ownerResponseTimeMinutes, location, createdAt: raw.createdAt ?? new Date().toISOString() } as Listing;
}
