import mongoose from 'mongoose';

const savedSearchSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  query: { type: String, trim: true, maxlength: 80, default: '' },
  category: { type: String, trim: true, maxlength: 60, default: '' },
  maxDistance: { type: Number, min: 1, max: 10, default: 3 },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true, validate: value => value.length === 2 },
  },
  active: { type: Boolean, default: true, index: true },
}, { timestamps: true, versionKey: false });

savedSearchSchema.index({ location: '2dsphere' });
savedSearchSchema.index({ userId: 1, active: 1, createdAt: -1 });
savedSearchSchema.index({ userId: 1, query: 1, category: 1 }, { unique: true });
export const SavedSearch = mongoose.model('SavedSearch', savedSearchSchema);
