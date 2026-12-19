import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { SavedSearch } from '../models/SavedSearch.js';

const router = Router();
const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);
const locationSchema = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
const searchFields = z.object({
  query: z.string().trim().max(80).optional().default(''),
  category: z.string().trim().max(60).optional().default(''),
  maxDistance: z.number().min(1).max(10).optional().default(3),
  location: locationSchema,
}).refine(value => value.query.length >= 2 || value.category.length > 0, 'Enter a search phrase or select a category.');

router.get('/', requireAuth, async (req, res) => {
  const searches = await SavedSearch.find({ userId: req.user.id }).sort({ updatedAt: -1 }).lean();
  res.json({ searches: searches.map(serialize) });
});

router.post('/', requireAuth, async (req, res) => {
  const input = searchFields.parse(req.body);
  const coordinates = [input.location.longitude, input.location.latitude];
  const search = await SavedSearch.findOneAndUpdate(
    { userId: req.user.id, query: input.query, category: input.category },
    { $set: { maxDistance: input.maxDistance, active: true, location: { type: 'Point', coordinates } } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.status(200).json({ search: serialize(search.toObject()) });
});

router.patch('/:id', requireAuth, async (req, res) => {
  if (!idSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid saved search id.' });
  const parsed = z.object({ active: z.boolean().optional(), query: z.string().trim().max(80).optional(), category: z.string().trim().max(60).optional(), maxDistance: z.number().min(1).max(10).optional(), location: locationSchema.optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Provide valid saved search changes.' });
  const search = await SavedSearch.findOne({ _id: req.params.id, userId: req.user.id });
  if (!search) return res.status(404).json({ error: 'Saved search not found.' });
  const update = parsed.data;
  const nextQuery = update.query ?? search.query;
  const nextCategory = update.category ?? search.category;
  if (update.query !== undefined || update.category !== undefined) {
    if (nextQuery.length < 2 && !nextCategory) return res.status(400).json({ error: 'Enter a search phrase or select a category.' });
    search.query = nextQuery; search.category = nextCategory;
  }
  if (update.maxDistance !== undefined) search.maxDistance = update.maxDistance;
  if (update.active !== undefined) search.active = update.active;
  if (update.location) search.location = { type: 'Point', coordinates: [update.location.longitude, update.location.latitude] };
  try { await search.save(); }
  catch (error) { if (error?.code === 11000) return res.status(409).json({ error: 'A saved search with those filters already exists.' }); throw error; }
  res.json({ search: serialize(search.toObject()) });
});

router.delete('/:id', requireAuth, async (req, res) => {
  if (!idSchema.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid saved search id.' });
  const result = await SavedSearch.deleteOne({ _id: req.params.id, userId: req.user.id });
  if (!result.deletedCount) return res.status(404).json({ error: 'Saved search not found.' });
  res.status(204).end();
});

function serialize(search) {
  return { id: String(search._id), query: search.query, category: search.category, maxDistance: search.maxDistance, active: search.active, location: { latitude: search.location.coordinates[1], longitude: search.location.coordinates[0] }, createdAt: search.createdAt, updatedAt: search.updatedAt };
}

export default router;
