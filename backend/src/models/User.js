import mongoose from 'mongoose';

const pointSchema = new mongoose.Schema({
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
  localityName: { type: String, trim: true, maxlength: 120 },
}, { _id: false });

const savedAddressSchema = new mongoose.Schema({
  label: { type: String, enum: ['home', 'work', 'other'], required: true },
  customName: { type: String, trim: true, maxlength: 40, default: '' },
  localityName: { type: String, trim: true, maxlength: 120, required: true },
  latitude: { type: Number, min: -90, max: 90, required: true },
  longitude: { type: Number, min: -180, max: 180, required: true },
}, { _id: false });

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
  usernameChangedAt: { type: Date, default: null },
  usernameKey: { type: String, trim: true, select: false, unique: true, sparse: true },
  avatarUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  pendingEmail: { type: String, lowercase: true, trim: true, maxlength: 254, select: false },
  emailChangeOtpHash: { type: String, select: false },
  emailChangeOtpExpiresAt: { type: Date, select: false },
  emailChangeOtpAttempts: { type: Number, default: 0, min: 0, select: false },
  passwordHash: { type: String, select: false },
  isVerified: { type: Boolean, default: false, index: true },
  otpCode: { type: String, select: false },
  otpExpiresAt: { type: Date, select: false },
  otpAttempts: { type: Number, default: 0, min: 0, select: false },
  otpPurpose: { type: String, enum: ['verify_email', 'reset_password'], select: false },
  refreshToken: { type: String, select: false },
  authProviders: { type: [String], enum: ['password', 'google', 'apple'], default: ['password'] },
  role: { type: String, enum: ['buyer', 'individual_seller', 'vendor', 'admin'], default: 'buyer', required: true },
  accountTier: { type: String, enum: ['individual', 'vendor'], default: 'individual', index: true },
  isAdmin: { type: Boolean, default: false, index: true },
  isBanned: { type: Boolean, default: false, index: true },
  bannedAt: { type: Date, default: null },
  vendorVerified: { type: Boolean, default: false },
  vendorProfile: {
    shopName: { type: String, trim: true, maxlength: 100, default: '' },
    businessHours: { type: String, trim: true, maxlength: 500, default: '' },
    category: { type: String, trim: true, maxlength: 60, default: '' },
    isOpenNow: { type: Boolean, default: false },
    addressLabel: { type: String, trim: true, maxlength: 160, default: '' },
    verifiedAt: { type: Date, default: null },
  },
  subscription: {
    plan: { type: String, enum: ['free', 'vendor_yearly'], default: 'free' },
    priceINR: { type: Number, min: 0, default: 150 },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: ['active', 'expired', 'none'], default: 'none' },
  },
  vendorSubscription: {
    active: { type: Boolean, default: false },
    productId: { type: String, trim: true, maxlength: 120, default: '' },
    store: { type: String, enum: ['app_store', 'play_store', 'promotional', 'unknown'], default: 'unknown' },
    expiresAt: { type: Date, default: null },
    lastEventAt: { type: Date, default: null },
  },
  averageRating: { type: Number, min: 0, max: 5, default: 0 },
  reviewCount: { type: Number, min: 0, default: 0 },
  location: { type: pointSchema, default: undefined },
  savedAddresses: { type: [savedAddressSchema], default: [] },
  activeAddressLabel: { type: String, enum: ['gps', 'home', 'work', 'other'], default: 'gps' },
  radiusPreference: { type: Number, min: 1, max: 10, default: 3 },
  blockedUsers: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  expoPushTokens: { type: [{ type: String, trim: true, maxlength: 128 }], default: [] },
}, { timestamps: true, versionKey: false });

userSchema.set('toJSON', { transform: (_doc, ret) => {
  for (const key of ['passwordHash', 'otpCode', 'otpExpiresAt', 'otpAttempts', 'otpPurpose', 'refreshToken']) delete ret[key];
  return ret;
} });
export const User = mongoose.model('User', userSchema);
