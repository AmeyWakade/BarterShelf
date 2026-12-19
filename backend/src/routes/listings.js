import { Router } from 'express';
import { z } from 'zod';
import { Listing } from '../models/Listing.js';
import { User } from '../models/User.js';
import { Chat } from '../models/Chat.js';
import { Message } from '../models/Message.js';
import { requireAuth, requireVendorSubscription } from '../middleware/auth.js';
import { deleteListingImages } from './uploads.js';
import { notifyMatchingSavedSearches } from '../services/savedSearchNotifier.js';
import { ListingView } from '../models/ListingView.js';

const router = Router();
const listingInput = z.object({
  title: z.string().trim().min(2).max(100), description: z.string().trim().max(2000).optional().default(''),
  category: z.string().trim().min(1).max(60), conditionType: z.enum(['first_hand', 'second_hand']),
  transactionTypes: z.array(z.enum(['buy', 'sell', 'swap', 'rent'])).min(1),
  price: z.number().finite().min(0).optional().default(0),
  stockQuantity: z.number().int().min(1).max(100000).optional().default(1),
  rentalDetails: z.object({ pricePerDay: z.number().finite().min(0), securityDeposit: z.number().finite().min(0).optional().default(0) }).optional(),
  images: z.array(z.string().url().max(2048)).max(4).optional().default([]),
  location: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), localityName: z.string().trim().max(120).optional().default('') }),
}).superRefine((item, context) => {
  if (item.transactionTypes.includes('sell') && item.price <= 0) context.addIssue({ code: 'custom', message: 'Enter a sale price greater than zero.', path: ['price'] });
  if (item.transactionTypes.includes('rent') && !item.rentalDetails) context.addIssue({ code: 'custom', message: 'Rental listings need a daily price.', path: ['rentalDetails'] });
});
const queryNumber = (value, fallback, min, max) => { const n = Number(value ?? fallback); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; };
const DEFAULT_HUB = { latitude: 18.5204, longitude: 73.8567 }; // Pune fallback for clients without a usable GPS fix.
function coordinate(queryValue, savedValue, minimum, maximum, fallback) {
  const candidates = [queryValue, savedValue];
  for (const candidate of candidates) {
    if (candidate === undefined || candidate === null || candidate === '') continue;
    const value = Number(candidate);
    if (Number.isFinite(value) && value >= minimum && value <= maximum) return value;
  }
  return fallback;
}

router.post('/', requireAuth, requireVendorSubscription, async (req, res) => {
  const batch = Array.isArray(req.body) ? req.body : [req.body];
  const maxBatch = Number(process.env.MAX_LISTING_BATCH ?? 50);
  if (!batch.length || batch.length > maxBatch) return res.status(400).json({ error: `Submit between 1 and ${maxBatch} listings per batch.` });
  const inputs = batch.map((value, index) => { try { return listingInput.parse(value); } catch (error) { error.message = `Listing ${index + 1}: ${error.message}`; throw error; } });
  const isActiveVendor = (req.user.role === 'vendor' || req.user.accountTier === 'vendor') && req.user.vendorSubscription?.active && req.user.vendorSubscription.expiresAt?.getTime() > Date.now();
  if (!isActiveVendor) {
    if (inputs.some(item => item.stockQuantity > 1)) return res.status(403).json({ code: 'VENDOR_FEATURE_REQUIRED', message: 'Stock quantity tracking is available with an active Local Vendor subscription.', error: 'Stock quantity tracking is available with an active Local Vendor subscription.' });
    const activeCount = await Listing.countDocuments({ ownerId: req.user.id, status: 'active' });
    if (activeCount + inputs.length > 8) {
      const message = 'Upgrade to a Local Vendor account (₹150/year) for unlimited listings.';
      return res.status(403).json({ code: 'LISTING_LIMIT_REACHED', message, error: message });
    }
  }
  const docs = inputs.map(item => ({ ...item, stockQuantity: isActiveVendor ? item.stockQuantity : 1, ownerId: req.user.id, location: { type: 'Point', coordinates: [item.location.longitude, item.location.latitude] }, localityName: item.location.localityName }));
  const listings = await Listing.insertMany(docs, { ordered: true });
  for (const listing of listings) {
    setImmediate(() => { void notifyMatchingSavedSearches(listing).catch(error => console.error('Saved-search notification check failed:', error)); });
  }
  res.status(201).json({ listings, count: listings.length });
});

router.get('/nearby', requireAuth, async (req, res) => {
  const lat = coordinate(req.query.lat, req.user.location?.latitude, -90, 90, DEFAULT_HUB.latitude);
  const lng = coordinate(req.query.lng, req.user.location?.longitude, -180, 180, DEFAULT_HUB.longitude);
  const radiusKm = queryNumber(req.query.radius, req.user.radiusPreference, 1, 10);
  const limit = Math.floor(queryNumber(req.query.limit, 20, 1, 100));
  const skip = Math.floor(queryNumber(req.query.skip, 0, 0, 1_000_000));
  const usersBlockingMe = await User.distinct('_id', { blockedUsers: req.user.id });
  const excludedOwners = [...new Set([...(req.user.blockedUsers ?? []).map(String), ...usersBlockingMe.map(String)])];
  const filter = { status: 'active', ownerId: { $nin: excludedOwners }, location: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: radiusKm * 1000 } } };
  if (['first_hand', 'second_hand'].includes(req.query.condition)) filter.conditionType = req.query.condition;
  if (req.query.transactionType === 'buy' || req.query.transactionType === 'sell') filter.transactionTypes = { $in: ['buy', 'sell'] };
  else if (['swap', 'rent'].includes(req.query.transactionType)) filter.transactionTypes = req.query.transactionType;
  if (typeof req.query.category === 'string' && req.query.category.trim()) filter.category = req.query.category.trim();
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const escaped = req.query.q.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(escaped, 'i');
    filter.$or = [{ title: pattern }, { category: pattern }, { description: pattern }];
  }
  const page = await Listing.find(filter).populate('ownerId', 'username avatarUrl role accountTier vendorProfile vendorVerified averageRating reviewCount createdAt isVerified').skip(skip).limit(limit + 1).lean();
  const hasMore = page.length > limit;
  const results = hasMore ? page.slice(0, limit) : page;
  res.json({ listings: results.map(item => ({ ...item, distanceKm: haversineKm(lat, lng, item.location.coordinates[1], item.location.coordinates[0]) })), radiusKm, limit, skip, hasMore, nextSkip: hasMore ? skip + results.length : null });
});

router.get('/mine', requireAuth, async (req, res) => {
  const listings = await Listing.find({ ownerId: req.user.id }).sort({ createdAt: -1 }).lean();
  res.json({ listings });
});

router.patch('/:id', requireAuth, requireVendorSubscription, async (req, res) => {
  const current = await Listing.findOne({ _id: req.params.id, ownerId: req.user.id });
  if (!current) return res.status(404).json({ error: 'Listing not found.' });
  const coordinates = current.location?.coordinates ?? [];
  const base = {
    title: current.title, description: current.description, category: current.category,
    conditionType: current.conditionType, transactionTypes: current.transactionTypes,
    price: current.price, rentalDetails: current.rentalDetails, images: current.images,
    stockQuantity: current.stockQuantity ?? 1,
    location: { latitude: coordinates[1], longitude: coordinates[0], localityName: current.localityName ?? '' },
  };
  const input = listingInput.parse({ ...base, ...req.body, location: req.body.location ?? base.location });
  const isActiveVendor = (req.user.role === 'vendor' || req.user.accountTier === 'vendor') && req.user.vendorSubscription?.active && req.user.vendorSubscription.expiresAt?.getTime() > Date.now();
  if (!isActiveVendor && input.stockQuantity > 1) return res.status(403).json({ code: 'VENDOR_FEATURE_REQUIRED', message: 'Stock quantity tracking is available with an active Local Vendor subscription.', error: 'Stock quantity tracking is available with an active Local Vendor subscription.' });
  const nextImages = input.images ?? [];
  const listing = await Listing.findOneAndUpdate(
    { _id: current._id, ownerId: req.user.id },
    { $set: { ...input, localityName: input.location.localityName, location: { type: 'Point', coordinates: [input.location.longitude, input.location.latitude] } }, ...(input.transactionTypes.includes('rent') ? {} : { $unset: { rentalDetails: 1 } }) },
    { new: true, runValidators: true },
  );
  await deleteListingImages((current.images ?? []).filter(image => !nextImages.includes(image)), req.user.id);
  res.json({ listing });
});

router.get('/:id', requireAuth, async (req, res) => {
  const usersBlockingMe = await User.distinct('_id', { blockedUsers: req.user.id });
  const excludedOwners = [...new Set([...(req.user.blockedUsers ?? []).map(String), ...usersBlockingMe.map(String)])];
  const listing = await Listing.findOne({ _id: req.params.id, status: 'active', ownerId: { $nin: excludedOwners } }).populate('ownerId', 'username avatarUrl role accountTier vendorProfile vendorVerified averageRating reviewCount createdAt isVerified').lean();
  if (!listing) return res.status(404).json({ error: 'Listing is no longer available.' });
  if (String(listing.ownerId?._id ?? listing.ownerId) !== String(req.user.id)) {
    try {
      await ListingView.updateOne(
        { listingId: listing._id, viewerId: req.user.id, day: new Date().toISOString().slice(0, 10) },
        { $setOnInsert: { sellerId: listing.ownerId?._id ?? listing.ownerId } },
        { upsert: true },
      );
    } catch (error) { if (error.code !== 11000) throw error; }
  }
  const sellerId = listing.ownerId?._id ?? listing.ownerId;
  const recentChats = await Chat.find({ participants: sellerId }).sort({ updatedAt: -1 }).limit(20).select('_id').lean();
  if (recentChats.length) {
    const sellerMessages = await Message.find({ chatId: { $in: recentChats.map(chat => chat._id) } }).sort({ createdAt: -1 }).limit(400).select('chatId senderId createdAt').lean();
    const grouped = new Map();
    for (const message of sellerMessages) {
      const key = String(message.chatId);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(message);
    }
    const replyTimes = [];
    for (const messages of grouped.values()) {
      messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      let latestNeighborMessageAt = null;
      for (const message of messages) {
        if (String(message.senderId) === String(sellerId)) {
          if (latestNeighborMessageAt) {
            const elapsedMinutes = (new Date(message.createdAt) - latestNeighborMessageAt) / 60_000;
            if (elapsedMinutes >= 0 && elapsedMinutes <= 7 * 24 * 60) replyTimes.push(elapsedMinutes);
            latestNeighborMessageAt = null;
          }
        } else latestNeighborMessageAt = new Date(message.createdAt);
      }
    }
    if (replyTimes.length) {
      replyTimes.sort((a, b) => a - b);
      const middle = Math.floor(replyTimes.length / 2);
      listing.ownerResponseTimeMinutes = replyTimes.length % 2 ? replyTimes[middle] : (replyTimes[middle - 1] + replyTimes[middle]) / 2;
    }
  }
  res.json({ listing });
});

router.patch('/mine/preferences', requireAuth, async (req, res) => {
  const { radiusPreference } = z.object({ radiusPreference: z.number().int().min(1).max(10) }).parse(req.body);
  req.user.radiusPreference = radiusPreference;
  await req.user.save();
  res.json({ radiusPreference: req.user.radiusPreference });
});

router.patch('/:id/status', requireAuth, (req, res, next) => req.body?.status === 'active' ? requireVendorSubscription(req, res, next) : next(), async (req, res) => {
  const { status } = z.object({ status: z.enum(['active', 'sold', 'rented', 'inactive']) }).parse(req.body);
  const current = await Listing.findOne({ _id: req.params.id, ownerId: req.user.id });
  if (!current) return res.status(404).json({ error: 'Listing not found.' });
  const isActiveVendor = (req.user.role === 'vendor' || req.user.accountTier === 'vendor') && req.user.vendorSubscription?.active && req.user.vendorSubscription.expiresAt?.getTime() > Date.now();
  if (status === 'active' && current.status !== 'active' && !isActiveVendor) {
    const activeCount = await Listing.countDocuments({ ownerId: req.user.id, status: 'active' });
    if (activeCount >= 8) {
      const message = 'Upgrade to a Local Vendor account (₹150/year) for unlimited listings.';
      return res.status(403).json({ code: 'LISTING_LIMIT_REACHED', message, error: message });
    }
  }
  const images = status === 'sold' ? [...(current.images ?? [])] : [];
  await deleteListingImages(images, req.user.id);
  const listing = await Listing.findOneAndUpdate({ _id: req.params.id, ownerId: req.user.id }, { status, ...(images.length ? { images: [] } : {}) }, { new: true, runValidators: true });
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  res.json({ listing });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.id, ownerId: req.user.id }).select('_id images');
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  await deleteListingImages(listing.images ?? [], req.user.id);
  await Listing.deleteOne({ _id: listing._id, ownerId: req.user.id });
  res.status(204).end();
});

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = value => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default router;
