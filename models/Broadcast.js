const mongoose = require('mongoose');

// One document per broadcast campaign
const broadcastSchema = new mongoose.Schema({
  subject:      { type: String, required: true },
  body:          { type: String, required: true },
  flyerUrl:      { type: String, default: null }, // Cloudinary secure_url
  sentTo:        { type: Number, default: 0 },   // total recipients
  failed:        { type: Number, default: 0 },

  // Array of tracking records — one per recipient
  tracking: [{
    subscriberId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscriber' },
    email:         { type: String },
    name:          { type: String },
    trackingId:    { type: String },   // UUID — embedded in pixel URL
    opened:        { type: Boolean, default: false },
    openedAt:      { type: Date, default: null },
    openCount:     { type: Number, default: 0 },
  }],
}, { timestamps: true });

// Virtual: how many unique opens
broadcastSchema.virtual('uniqueOpens').get(function () {
  return this.tracking.filter(t => t.opened).length;
});

// Virtual: open rate %
broadcastSchema.virtual('openRate').get(function () {
  if (!this.sentTo) return 0;
  return Math.round((this.uniqueOpens / this.sentTo) * 100);
});

broadcastSchema.set('toJSON', { virtuals: true });
broadcastSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Broadcast', broadcastSchema);
