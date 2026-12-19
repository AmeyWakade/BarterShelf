import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export async function requireAuth(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'bartershelf-api', audience: 'bartershelf-mobile' });
    if (payload.typ === 'refresh') return res.status(401).json({ error: 'Use an access token for this request.' });
    const user = await User.findById(payload.sub).select('_id username usernameChangedAt email avatarUrl role accountTier isVerified isAdmin isBanned vendorVerified vendorProfile subscription vendorSubscription averageRating reviewCount location savedAddresses activeAddressLabel radiusPreference blockedUsers');
    if (!user) return res.status(401).json({ error: 'Account no longer exists.' });
    if (user.isBanned) return res.status(403).json({ error: 'This account has been suspended. Contact BarterShelf support if you think this is a mistake.' });
    if (user.isVerified === false) return res.status(403).json({ error: 'Verify your email before using BarterShelf.' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
  }
}

export function requireVendorSubscription(req, res, next) {
  if (req.user?.role !== 'vendor' && req.user?.accountTier !== 'vendor') return next();
  const subscription = req.user.vendorSubscription;
  if (subscription?.active && subscription.expiresAt && subscription.expiresAt.getTime() > Date.now()) return next();
  return res.status(402).json({ error: 'An active BarterShelf Vendor subscription is required to publish business listings.', code: 'VENDOR_SUBSCRIPTION_REQUIRED' });
}
