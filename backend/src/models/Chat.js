import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
  participants: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], required: true, validate: v => v.length === 2 },
  archivedBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  initiatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  participantKey: { type: String, select: false },
  lastMessage: { type: String, trim: true, maxlength: 1000, default: '' },
  updatedAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true, versionKey: false });
chatSchema.index({ participants: 1, listingId: 1 });
chatSchema.pre('validate', function setParticipantKey() {
  if (this.participants?.length === 2) this.participantKey = this.participants.map(String).sort().join(':');
});
// Partial index keeps legacy rooms without participantKey readable until they
// are touched, while preventing new duplicate rooms created concurrently.
chatSchema.index({ listingId: 1, participantKey: 1 }, { unique: true, partialFilterExpression: { participantKey: { $type: 'string' } } });
export const Chat = mongoose.model('Chat', chatSchema);
