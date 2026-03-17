# Sewmaxx Waitlist — Setup Guide

## Project Structure
```
sewmaxx/
├── server.js                    ← Express backend (all API routes)
├── package.json
├── .env.example                 ← Copy to .env and fill in your values
├── models/
│   ├── Subscriber.js            ← MongoDB: waitlist signups
│   └── Broadcast.js             ← MongoDB: email campaigns + open tracking
├── utils/
│   └── emailTemplate.js         ← Branded HTML email builder
├── uploads/                     ← Temp flyer storage (auto-deleted after send)
└── public/
    ├── index.html               ← Public waitlist page
    └── admin.html               ← Admin dashboard (deploy separately)
```

---

## 1. Install
```bash
npm install
```

---

## 2. Configure Environment Variables
```bash
cp .env.example .env
nano .env   # or open in your editor
```

| Variable         | Description                                                     |
|------------------|-----------------------------------------------------------------|
| `MONGO_URI`      | MongoDB Atlas connection string                                 |
| `PORT`           | Server port (default 3000)                                      |
| `APP_URL`        | Your public domain — **required for tracking pixels to work**   |
| `ADMIN_PASSWORD` | Password to access the admin panel                              |
| `MAIL_USER`      | Gmail address                                                   |
| `MAIL_PASS`      | Gmail **App Password** (not your real password — see below)     |
| `MAIL_FROM`      | Display name + email e.g. `Sewmaxx <you@gmail.com>`            |

### Getting a Gmail App Password
1. Google Account → Security → Enable **2-Step Verification**
2. Google Account → Security → **App Passwords**
3. Select "Mail" → Generate → copy the 16-character code
4. Paste as `MAIL_PASS=` in `.env`

### MongoDB Atlas (free)
1. Sign up at https://cloud.mongodb.com
2. Create a free **M0** cluster
3. Database Access → Add user (read/write)
4. Network Access → Add `0.0.0.0/0`
5. Connect → Connect your application → copy URI
6. Replace `<user>` and `<password>` in the URI

---

## 3. Run
```bash
npm run dev    # development (auto-restart)
npm start      # production
```
- Waitlist: http://localhost:3000
- Admin:    http://localhost:3000/admin

---

## 4. Email Open Tracking
Every broadcast email gets a unique 1×1 transparent tracking pixel:
```
GET /track/open/:trackingId
```
When the subscriber's email client loads the pixel, the server:
1. Returns the pixel instantly (no delay to the user)
2. Updates `Broadcast.tracking[n].opened = true` and records the timestamp
3. Increments `openCount` (tracks multiple opens per subscriber)

You can view per-campaign open details in **Admin → Campaigns → Detail**.

> ⚠️ Open tracking requires `APP_URL` to be your actual public domain.
> e.g. `APP_URL=https://api.sewmaxx.com`
> Tracking **won't work** on `localhost` because subscribers can't reach your local machine.

---

## 5. Deploy

### Option A — Railway (recommended, free tier available)
1. Push this folder to a GitHub repo
2. https://railway.app → New Project → GitHub repo
3. Add all `.env` variables in Railway → Settings → Variables
4. Railway gives you a public URL — set that as `APP_URL`

### Option B — Render
1. Push to GitHub
2. https://render.com → New Web Service
3. Build: `npm install` · Start: `node server.js`
4. Add environment variables in Render dashboard

### Option C — VPS
```bash
git clone <repo> && cd sewmaxx
npm install
cp .env.example .env && nano .env
npm install -g pm2
pm2 start server.js --name sewmaxx
pm2 save && pm2 startup
```

---

## 6. Deploying index.html and admin.html Separately

**Backend** → Deploy on Railway/Render/VPS (handles all API calls)

**index.html** → Host anywhere (Netlify, Vercel, GitHub Pages)
- Change `fetch('/api/subscribe', …)` to `fetch('https://your-backend.com/api/subscribe', …)`

**admin.html** → Keep private:
- Password-protected folder on your server
- Local file opened directly in your browser
- Private Netlify site with password protection

---

## API Reference

| Method | Endpoint                           | Auth   | Description                    |
|--------|------------------------------------|--------|--------------------------------|
| POST   | `/api/subscribe`                   | Public | Join waitlist                  |
| GET    | `/track/open/:trackingId`          | Public | Email open pixel               |
| POST   | `/api/admin/login`                 | —      | Verify password                |
| GET    | `/api/admin/stats`                 | Admin  | Dashboard summary              |
| GET    | `/api/admin/subscribers`           | Admin  | List all subscribers           |
| GET    | `/api/admin/subscribers/export`    | Admin  | Download CSV                   |
| POST   | `/api/admin/broadcast`             | Admin  | Send email campaign            |
| GET    | `/api/admin/broadcasts`            | Admin  | List all past campaigns        |
| GET    | `/api/admin/broadcasts/:id`        | Admin  | Campaign detail + open tracker |

Admin routes require `x-admin-password` header.
