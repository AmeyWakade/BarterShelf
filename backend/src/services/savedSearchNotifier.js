import { SavedSearch } from '../models/SavedSearch.js';
import { User } from '../models/User.js';
import { notifyUser } from './notifications.js';

/** Background, best-effort matcher. Listing publication never waits on Expo push delivery. */
export async function notifyMatchingSavedSearches(listing) {
  const [longitude, latitude] = listing.location.coordinates;
  const seller = await User.findById(listing.ownerId).select('blockedUsers').lean();
  const categoryPattern = new RegExp(`^${String(listing.category).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const candidates = await SavedSearch.aggregate([
    { $geoNear: {
      near: { type: 'Point', coordinates: [longitude, latitude] },
      distanceField: 'distanceMeters', spherical: true, maxDistance: 10_000,
      query: { active: true, userId: { $nin: [listing.ownerId, ...(seller?.blockedUsers ?? [])] }, $or: [{ category: '' }, { category: categoryPattern }] },
    } },
    { $project: { userId: 1, query: 1, maxDistance: 1, distanceMeters: 1 } },
  ]);
  const title = `${listing.title}`.toLocaleLowerCase();
  const description = `${listing.description ?? ''}`.toLocaleLowerCase();
  const searchUserIds = [...new Set(candidates.map(search => String(search.userId)))];
  const usersBlockingSeller = new Set((await User.distinct('_id', { _id: { $in: searchUserIds }, blockedUsers: listing.ownerId })).map(String));
  const matchedUsers = new Set();
  for (const search of candidates) {
    if (search.distanceMeters > search.maxDistance * 1000) continue;
    const phrase = String(search.query ?? '').trim().toLocaleLowerCase();
    if (phrase && !title.includes(phrase) && !description.includes(phrase)) continue;
    if (usersBlockingSeller.has(String(search.userId))) continue;
    matchedUsers.add(String(search.userId));
  }
  await Promise.all([...matchedUsers].map(userId => notifyUser(userId, {
    title: 'A saved search match is nearby',
    body: 'A new item matching your saved search was just listed nearby!',
    data: { kind: 'saved_search', listingId: String(listing._id) },
  })));
}
