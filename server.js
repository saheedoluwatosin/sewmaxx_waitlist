require('dotenv').config();
const express    = require('express');
const mongoose   = require('mongoose');
const nodemailer = require('nodemailer');
const multer     = require('multer');
const path       = require('path');
const cors       = require('cors');
const { v4: uuidv4 } = require('uuid');
const cloudinary = require('cloudinary').v2;
const { Readable } = require('stream');

const Subscriber     = require('./models/Subscriber');
const Broadcast      = require('./models/Broadcast');
const { buildEmail } = require('./utils/emailTemplate');

const app     = express();
const PORT    = process.env.PORT    || 3000;
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

/* ── Cloudinary config ──────────────────────────────────────────────────────── */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * Upload a buffer to Cloudinary and return the secure URL.
 * Files are stored under the "sewmaxx/flyers" folder and auto-optimised.
 */
function uploadToCloudinary(buffer, originalName) {
  return new Promise((resolve, reject) => {
    const publicId = `sewmaxx/flyers/${Date.now()}-${path.parse(originalName).name}`;

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        public_id:      publicId,
        resource_type:  'image',
        overwrite:      false,
        // Auto-optimise: limit to 1200px wide, auto quality + format (e.g. WebP)
        transformation: [
          { width: 1200, crop: 'limit' },
          { quality: 'auto', fetch_format: 'auto' },
        ],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );

    // Pipe the in-memory buffer into Cloudinary's upload stream
    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(uploadStream);
  });
}

/* ── Middleware ─────────────────────────────────────────────────────────────── */
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

/* ── Multer — memory storage (buffer streamed straight to Cloudinary) ─────── */
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) return cb(null, true);
    cb(new Error('Only image files are allowed (JPEG, PNG, WEBP, GIF)'));
  },
});

/* ── MongoDB ─────────────────────────────────────────────────────────────────── */
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅  MongoDB connected'))
  .catch(err => { console.error('❌  MongoDB error:', err.message); process.exit(1); });

/* ── Nodemailer ─────────────────────────────────────────────────────────────── */
const transporter = nodemailer.createTransport({
  host:   process.env.MAIL_HOST || 'smtp.gmail.com',
  port:   parseInt(process.env.MAIL_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
});

/* ── Admin auth middleware ───────────────────────────────────────────────────── */
function adminAuth(req, res, next) {
  const pwd = req.headers['x-admin-password'];
  if (!pwd || pwd !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

/* ════════════════════════════════════════════════════════════════════════════════
   PUBLIC ROUTES
════════════════════════════════════════════════════════════════════════════════ */

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* POST /api/subscribe — save subscriber + send confirmation email */
app.post('/api/subscribe', async (req, res) => {
  try {
    const { name, email, phone } = req.body;

    if (!name?.trim() || !email?.trim() || !phone?.trim()) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const exists = await Subscriber.findOne({ email: email.toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ error: 'This email is already on the waitlist.' });
    }

    const sub = await Subscriber.create({
      name:  name.trim(),
      email: email.trim(),
      phone: phone.trim(),
    });

    // Send confirmation email (non-blocking — signup still succeeds if mail fails)
    setImmediate(async () => {
      try {
        const html = buildEmail(
          `Hi ${name.trim()},\n\nThank you for joining the Sewmaxx waitlist! 🎉\n\nYou're now among the first tailors to be notified when we launch across Africa.\n\nHere's what to expect:\n✅ Early access to create your tailor profile\n✅ Connect directly with clients via Telegram & WhatsApp\n✅ Grow your tailoring business on Sewmaxx\n\nWe'll be in touch very soon.\n\nWarm regards,\nThe Sewmaxx Team`
        );
        await transporter.sendMail({
          from:    process.env.MAIL_FROM || 'Sewmaxx <noreply@sewmaxx.com>',
          to:      sub.email,
          subject: "🎉 You're on the Sewmaxx Waitlist!",
          html,
        });
        console.log(`📧  Confirmation sent to ${sub.email}`);
      } catch (e) {
        console.warn(`⚠️  Confirmation email failed for ${sub.email}:`, e.message);
      }
    });

    return res.status(201).json({ message: 'Successfully joined the waitlist!', id: sub._id });

  } catch (err) {
    console.error('Subscribe error:', err);
    return res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

/* ════════════════════════════════════════════════════════════════════════════════
   TRACKING PIXEL  —  GET /track/open/:trackingId
════════════════════════════════════════════════════════════════════════════════ */
app.get('/track/open/:trackingId', async (req, res) => {
  // Respond instantly with 1×1 transparent GIF — never delay subscriber's client
  const pixel = Buffer.from(
    'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'
  );
  res.set({
    'Content-Type':  'image/gif',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  });
  res.end(pixel);

  // Record open asynchronously after response is sent
  setImmediate(async () => {
    try {
      await Broadcast.updateOne(
        { 'tracking.trackingId': req.params.trackingId },
        {
          $set: { 'tracking.$.opened': true, 'tracking.$.openedAt': new Date() },
          $inc: { 'tracking.$.openCount': 1 },
        }
      );
    } catch (e) {
      console.warn('Tracking update error:', e.message);
    }
  });
});

/* ════════════════════════════════════════════════════════════════════════════════
   ADMIN ROUTES
════════════════════════════════════════════════════════════════════════════════ */

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

/* POST /api/admin/login */
app.post('/api/admin/login', (req, res) => {
  if (req.body.password === process.env.ADMIN_PASSWORD) {
    return res.json({ success: true });
  }
  return res.status(401).json({ error: 'Incorrect password' });
});

/* GET /api/admin/subscribers */
app.get('/api/admin/subscribers', adminAuth, async (req, res) => {
  try {
    const subs = await Subscriber.find().sort({ createdAt: -1 });
    return res.json(subs);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch subscribers' });
  }
});

/* GET /api/admin/subscribers/export — CSV download */
app.get('/api/admin/subscribers/export', adminAuth, async (req, res) => {
  try {
    const subs = await Subscriber.find().sort({ createdAt: -1 });
    const rows = [
      ['#', 'Name', 'Email', 'Phone', 'Joined'],
      ...subs.map((s, i) => [
        i + 1,
        `"${s.name.replace(/"/g, '""')}"`,
        s.email,
        `"${s.phone.replace(/"/g, '""')}"`,
        new Date(s.createdAt).toLocaleDateString('en-GB', {
          day: '2-digit', month: 'short', year: 'numeric',
        }),
      ]),
    ];
    const csv = rows.map(r => r.join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="sewmaxx-subscribers.csv"');
    return res.send(csv);
  } catch (err) {
    return res.status(500).json({ error: 'Export failed' });
  }
});

/* GET /api/admin/broadcasts — campaign list (summary, no full tracking array) */
app.get('/api/admin/broadcasts', adminAuth, async (req, res) => {
  try {
    const broadcasts = await Broadcast.find()
      .select('subject sentTo failed flyerUrl createdAt tracking')
      .sort({ createdAt: -1 });

    const result = broadcasts.map(b => ({
      _id:         b._id,
      subject:     b.subject,
      sentTo:      b.sentTo,
      failed:      b.failed,
      flyerUrl:    b.flyerUrl || null,
      uniqueOpens: b.tracking.filter(t => t.opened).length,
      openRate:    b.sentTo
        ? Math.round((b.tracking.filter(t => t.opened).length / b.sentTo) * 100)
        : 0,
      createdAt: b.createdAt,
    }));

    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch broadcasts' });
  }
});

/* GET /api/admin/broadcasts/:id — full tracking detail */
app.get('/api/admin/broadcasts/:id', adminAuth, async (req, res) => {
  try {
    const b = await Broadcast.findById(req.params.id);
    if (!b) return res.status(404).json({ error: 'Broadcast not found' });
    return res.json(b);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch broadcast' });
  }
});

/* POST /api/admin/broadcast — upload flyer to Cloudinary, send to all subscribers */
app.post('/api/admin/broadcast', adminAuth, upload.single('flyer'), async (req, res) => {
  try {
    const { subject, body } = req.body;

    if (!body?.trim()) {
      return res.status(400).json({ error: 'Email body is required' });
    }

    const subscribers = await Subscriber.find();
    if (subscribers.length === 0) {
      return res.status(400).json({ error: 'No subscribers to send to' });
    }

    // ── 1. Upload flyer to Cloudinary ─────────────────────────────────────────
    let flyerUrl = null;
    if (req.file) {
      try {
        console.log(`☁️   Uploading flyer "${req.file.originalname}" to Cloudinary…`);
        flyerUrl = await uploadToCloudinary(req.file.buffer, req.file.originalname);
        console.log(`✅  Flyer ready: ${flyerUrl}`);
      } catch (uploadErr) {
        // Non-fatal: log and continue without flyer
        console.error('⚠️  Cloudinary upload failed:', uploadErr.message);
        flyerUrl = null;
      }
    }

    // ── 2. Create broadcast document with per-subscriber tracking UUIDs ───────
    const trackingEntries = subscribers.map(s => ({
      subscriberId: s._id,
      email:        s.email,
      name:         s.name,
      trackingId:   uuidv4(),
      opened:       false,
      openedAt:     null,
      openCount:    0,
    }));

    const broadcast = await Broadcast.create({
      subject:  subject?.trim() || 'Message from Sewmaxx',
      body:     body.trim(),
      flyerUrl,     // Cloudinary https:// URL — stored for campaign history
      sentTo:   0,
      failed:   0,
      tracking: trackingEntries,
    });

    // ── 3. Send personalised email to each subscriber ─────────────────────────
    let sent = 0, failed = 0;

    for (const sub of subscribers) {
      const entry    = trackingEntries.find(t => t.email === sub.email);
      const pixelUrl = `${APP_URL}/track/open/${entry.trackingId}`;

      // flyerUrl is a Cloudinary https:// URL embedded directly in <img src>
      // No CID/attachment needed — cleaner emails, faster delivery
      const html = buildEmail(
        body.trim().replace(/\{name\}/g, sub.name),
        flyerUrl,    // null = no flyer block rendered
        pixelUrl
      );

      try {
        await transporter.sendMail({
          from:    process.env.MAIL_FROM || 'Sewmaxx <noreply@sewmaxx.com>',
          to:      sub.email,
          subject: subject?.trim() || 'Message from Sewmaxx',
          html,
          // No attachments — flyer is a remote URL in the HTML
        });
        sent++;
      } catch (e) {
        console.warn(`⚠️  Failed to send to ${sub.email}:`, e.message);
        failed++;
      }
    }

    // ── 4. Update broadcast with final counts ─────────────────────────────────
    await Broadcast.findByIdAndUpdate(broadcast._id, { sentTo: sent, failed });

    return res.json({
      message:     `Broadcast complete: ${sent} sent, ${failed} failed`,
      broadcastId: broadcast._id,
      flyerUrl,
      sent,
      failed,
      total: subscribers.length,
    });

  } catch (err) {
    console.error('Broadcast error:', err);
    return res.status(500).json({ error: 'Broadcast failed: ' + err.message });
  }
});

/* GET /api/admin/stats — dashboard summary */
app.get('/api/admin/stats', adminAuth, async (req, res) => {
  try {
    const [subCount, broadcasts] = await Promise.all([
      Subscriber.countDocuments(),
      Broadcast.find().select('sentTo tracking createdAt'),
    ]);

    const totalSent   = broadcasts.reduce((a, b) => a + b.sentTo, 0);
    const totalOpens  = broadcasts.reduce((a, b) => a + b.tracking.filter(t => t.opened).length, 0);
    const overallRate = totalSent ? Math.round((totalOpens / totalSent) * 100) : 0;
    const latestSub   = await Subscriber.findOne().sort({ createdAt: -1 }).select('createdAt name');

    return res.json({
      subscribers:     subCount,
      broadcasts:      broadcasts.length,
      emailsSent:      totalSent,
      totalOpens,
      overallOpenRate: overallRate,
      latestSignup:    latestSub
        ? { name: latestSub.name, date: latestSub.createdAt }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

/* ── Start ──────────────────────────────────────────────────────────────────── */
app.listen(PORT, () => {
  console.log(`\n🚀  Sewmaxx server  → http://localhost:${PORT}`);
  console.log(`🔑  Admin panel    → http://localhost:${PORT}/admin`);
  console.log(`☁️   Cloudinary     → ${process.env.CLOUDINARY_CLOUD_NAME || '⚠️  not configured'}`);
  console.log(`📡  Tracking       → ${APP_URL}/track/open/:id\n`);
});
