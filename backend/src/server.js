import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import authRoutes from './routes/auth.js';
import listingRoutes from './routes/listings.js';
import bundleRoutes from './routes/bundles.js';
import transactionRoutes from './routes/transactions.js';
import uploadRoutes, { localUploadsDirectory } from './routes/uploads.js';
import chatRoutes from './routes/chats.js';
import userRoutes from './routes/users.js';
import reportRoutes from './routes/reports.js';
import adminRoutes from './routes/admin.js';
import reviewRoutes from './routes/reviews.js';
import savedSearchRoutes from './routes/savedSearches.js';
import analyticsRoutes from './routes/analytics.js';
import disputeRoutes from './routes/disputes.js';
import billingRoutes from './routes/billing.js';
import notificationRoutes from './routes/notifications.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { requireAuth } from './middleware/auth.js';
import { requireAdmin } from './middleware/admin.js';

const app = express();
const port = Number(process.env.PORT ?? 4000);
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (Number.isInteger(trustedProxyHops) && trustedProxyHops > 0) app.set('trust proxy', trustedProxyHops);
if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI must be set. Copy backend/.env.example to backend/.env and configure it.');
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');

const configuredOrigins = (process.env.CORS_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean);
if (process.env.NODE_ENV === 'production' && (configuredOrigins.length === 0 || configuredOrigins.includes('*'))) {
  throw new Error('Production requires an explicit comma-separated CORS_ORIGINS allowlist; wildcard origins are not allowed.');
}
const origins = configuredOrigins.length ? configuredOrigins : ['http://localhost:8081', 'http://localhost:19006'];
const supportEmail = process.env.SUPPORT_EMAIL?.trim();
if (process.env.NODE_ENV === 'production' && (!supportEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail))) {
  throw new Error('Production requires a valid SUPPORT_EMAIL for privacy and account deletion requests.');
}
if (process.env.NODE_ENV === 'production' && (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL)) {
  throw new Error('Production requires BREVO_API_KEY and BREVO_SENDER_EMAIL for transactional email delivery.');
}
if (process.env.NODE_ENV === 'production' && (!process.env.REVENUECAT_WEBHOOK_AUTH_TOKEN || !process.env.REVENUECAT_VENDOR_PRODUCT_ID)) {
  throw new Error('Production requires REVENUECAT_WEBHOOK_AUTH_TOKEN and REVENUECAT_VENDOR_PRODUCT_ID to validate vendor subscriptions.');
}
const safeSupportEmail = (supportEmail || 'support@example.com').replace(/[&<>"']/g, '');
const privacyPolicyHtml = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BarterShelf Privacy Policy</title><style>body{font:16px/1.65 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:28px 20px;color:#17251c;background:#f7f8f3}h1,h2{line-height:1.2}a{color:#28613d}.card{background:white;border-radius:18px;padding:24px;margin:18px 0}</style><main><h1>BarterShelf Privacy Policy</h1><p>Last updated: December 18, 2026</p><section class="card"><h2>Information we collect</h2><p>BarterShelf stores account details (username, email, profile photo, password hash, role, and verification state), listings and their photos, messages and offers, reports, blocks, saved searches, listing views, reviews, and transaction and dispute records. Passwords are stored as one-way hashes.</p><h2>Notifications</h2><p>If you allow notifications, BarterShelf stores your Expo push token to deliver account, message, offer, and transaction alerts.</p><h2>Location</h2><p>With your permission, the app uses your device location to find listings within your chosen neighborhood radius. Coordinates support nearby search and are not displayed publicly on listing cards. You can withhold or revoke location permission in your device settings.</p><h2>Camera and photos</h2><p>Camera and photo library access are requested only when you choose to take or select listing photos. Selected photos are uploaded to Cloudinary image storage and displayed with your listing.</p><h2>Advertising and subscriptions</h2><p>BarterShelf displays small banner ads from Google AdMob on Android. Ad requests are consent-gated and configured for non-personalized ads; the advertising SDK may process device or advertising identifiers and ad interaction data to serve and measure ads. Vendors can purchase an annual subscription through Google Play. RevenueCat processes store receipts and subscription status so we can activate vendor access; BarterShelf does not receive or store card details.</p><h2>Crash and diagnostic reporting</h2><p>When enabled, Sentry receives crash and error reports with technical details such as stack traces, app version, device and operating system details, and limited troubleshooting breadcrumbs. We use this information to diagnose and fix app stability problems. We do not enable session replay or attach screenshots.</p><h2>How information is used and shared</h2><p>We use information to operate local discovery, listings, chats, safety reports, and requested pickups or rentals. Your public profile name, listing details, approximate locality, and listing photos can be seen by other users. We share information with MongoDB Atlas for database hosting, Cloudinary for listing-photo storage, Expo for push notifications, Google for ads and Play billing, RevenueCat for subscription status, and the email service configured by the operator for verification and support messages. We do not sell personal information.</p><h2>Retention and deletion</h2><p>Account data is retained while your account is active. You can delete your account in the app or request deletion at <a href="/delete-account">our account deletion page</a>. Deletion removes your profile, listings, associated photos, chats, and related records, subject to limited retention required by law or to resolve abuse and security issues. A web deletion request email is stored in our database and sent to the support inbox for identity verification and processing. Submitting a request does not delete an account automatically. Deleting your BarterShelf account does not cancel a Google Play subscription; cancel it separately in Google Play under Payments &amp; subscriptions → Subscriptions.</p><h2>Security and contact</h2><p>We use access controls and encrypted connections where supported. For privacy questions, email <a href="mailto:${safeSupportEmail}">${safeSupportEmail}</a>.</p></section><p><a href="/delete-account">Request account deletion</a></p></main></html>`;
const deleteAccountHtml = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Delete your BarterShelf account</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:620px;margin:0 auto;padding:28px 20px;color:#17251c;background:#f7f8f3}main{background:white;border-radius:18px;padding:24px}input,button{box-sizing:border-box;width:100%;padding:13px;border-radius:10px;font:inherit}input{border:1px solid #b6c2b8;margin:8px 0 16px}button{border:0;background:#28613d;color:white;font-weight:700}</style><main><h1>Request account deletion</h1><p>If you can sign in, delete your account in BarterShelf under Profile → Delete account for immediate removal. If you cannot sign in, submit the account email below. We will verify ownership before processing; an email address alone never authorizes deletion.</p><p>Deleting your BarterShelf account does not cancel a vendor subscription billed through Google Play. Cancel it separately in Google Play under Payments &amp; subscriptions → Subscriptions to stop future renewals. You may still request account deletion while a subscription is active.</p><form method="post" action="/api/users/deletion-requests/web"><label for="email">Account email</label><input id="email" name="email" type="email" maxlength="254" autocomplete="email" required><button type="submit">Submit deletion request</button></form><p>Submitting a request does not delete the account immediately. For privacy details, read our <a href="/privacy-policy">Privacy Policy</a>.</p><p><a href="https://play.google.com/store/account/subscriptions">Manage Google Play subscriptions</a></p></main></html>`;
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: origins.includes('*') ? true : origins, credentials: true, maxAge: 86400 }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
// Express 5 exposes req.query as a getter. Define a writable, parsed own
// property before running express-mongo-sanitize's standard middleware.
const mongoSanitizeMiddleware = mongoSanitize();
app.use((req, res, next) => {
  Object.defineProperty(req, 'query', { configurable: true, enumerable: true, writable: true, value: req.query });
  mongoSanitizeMiddleware(req, res, next);
});
if (process.env.NODE_ENV === 'development') app.use('/uploads', express.static(localUploadsDirectory, { immutable: true, index: false, maxAge: '1d' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));
const authLimiter = rateLimit({ windowMs: 2 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again in 2 minutes.' } });
const listingLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 100, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many listing requests. Please try again later.' } });
app.get('/health', (_req, res) => res.json({ status: 'ok', database: (mongoose.connection?.readyState === 1 || mongoose.connections[0]?.readyState === 1) ? 'connected' : 'disconnected' }));
app.get('/ready', (_req, res) => {
  const databaseReady = mongoose.connection?.readyState === 1 || mongoose.connections[0]?.readyState === 1;
  if (!databaseReady) return res.status(503).json({ status: 'not_ready', database: 'disconnected' });
  res.json({ status: 'ready', database: 'connected' });
});
function sendLegalPage(res, html) {
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.type('html').send(html);
}
app.get('/privacy-policy', (_req, res) => sendLegalPage(res, privacyPolicyHtml));
app.get('/delete-account', (_req, res) => sendLegalPage(res, deleteAccountHtml));
const limitedAuthPaths = new Set(['/register', '/login', '/verify-otp', '/resend-verification', '/forgot-password', '/reset-password', '/oauth/google', '/oauth/apple', '/me/email-change', '/me/email-change/verify']);
app.use('/api/auth', (req, res, next) => limitedAuthPaths.has(req.path) ? authLimiter(req, res, next) : next(), authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/listings', listingLimiter, listingRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/saved-searches', savedSearchRoutes);
app.use('/api/sellers', analyticsRoutes);
app.use('/api/disputes', disputeRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api', bundleRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/notifications', notificationRoutes);
app.use(notFound);
app.use(errorHandler);

const server = app.listen(port, '0.0.0.0', () => console.info(`BarterShelf API listening on port ${port}`));
mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10_000 })
  .then(() => console.info('Connected to MongoDB Atlas'))
  .catch(err => console.error('MongoDB connection error:', err.message));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { server.close(); await mongoose.disconnect(); process.exit(0); });
