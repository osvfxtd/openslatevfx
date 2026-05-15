# Deploying Openslate VFX Studio

This project uses a monorepo with two services:
- **Frontend** → deployed on **Vercel**
- **API Server** → deployed on **Railway**
- **Database** → already on **Supabase** (configured)

---

## Step 1 — Push to GitHub

1. Download the zip from Replit and unzip it locally
2. Open a terminal in the unzipped folder
3. Run:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   ```
4. Create a new repository on GitHub (github.com → New repository)
5. Push:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git branch -M main
   git push -u origin main
   ```

---

## Step 2 — Deploy the API on Railway

1. Go to [railway.app](https://railway.app) and sign in
2. Click **New Project → Deploy from GitHub repo** → select your repo
3. Railway auto-detects `railway.toml` — no extra config needed
4. In the Railway project, go to **Variables** and add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `postgresql://postgres.somcebsnrkvivxmeogqo:...` (your Supabase URL) |
   | `JWT_SECRET` | `openslate-jwt-secret-production-2024` |
   | `ADMIN_PASSWORD` | `openslate-admin-2024` |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_USER` | `mayurlagad21@gmail.com` |
   | `SMTP_PASS` | `qeqoamxtmaqopjqd` |
   | `SMTP_TO` | `mayurlagad21@gmail.com` |
   | `SENTRY_DSN` | *(your Sentry DSN)* |

5. Deploy — Railway will build and start the server
6. Copy your Railway public URL (e.g. `https://openslate-api.up.railway.app`)
7. Set `ALLOWED_ORIGINS` variable to:
   ```
   https://openslatevfx.com,https://www.openslatevfx.com
   ```
   *(add your Vercel preview URL here too if needed during testing)*

---

## Step 3 — Deploy the Frontend on Vercel

1. Go to [vercel.com](https://vercel.com) and sign in
2. Click **Add New → Project → Import from GitHub** → select your repo
3. Vercel settings (leave everything else as default — `vercel.json` handles it):
   - **Root Directory**: `/` (leave as repo root)
   - **Framework Preset**: Other
4. Go to **Environment Variables** and add:

   | Variable | Value |
   |---|---|
   | `VITE_API_URL` | `https://YOUR-RAILWAY-URL.up.railway.app` |
   | `VITE_SENTRY_DSN` | *(your Sentry DSN)* |

5. Click **Deploy**

---

## Step 4 — Connect your Custom Domain (openslatevfx.com)

### On Vercel:
1. Go to your Vercel project → **Settings → Domains**
2. Add `openslatevfx.com` and `www.openslatevfx.com`
3. Vercel gives you DNS records — add them in your domain registrar

### On Railway:
1. Go to your Railway service → **Settings → Networking → Custom Domain**
2. Add `api.openslatevfx.com`
3. Add the CNAME record in your domain registrar
4. Update `VITE_API_URL` in Vercel to `https://api.openslatevfx.com`
5. Update `ALLOWED_ORIGINS` in Railway to include the final domains

---

## Step 5 — Run the Database Migration

After Railway is live, run this once to set up the database schema:

```bash
# From your local machine (with DATABASE_URL set in your terminal)
DATABASE_URL="your-supabase-url" pnpm --filter @workspace/db run migrate
```

Or use the Supabase SQL editor — the schema is in `lib/db/src/schema.ts`.

---

## Summary Checklist

- [ ] Code pushed to GitHub
- [ ] Railway service live and all env vars set
- [ ] Vercel project live with `VITE_API_URL` pointing to Railway
- [ ] Custom domains connected (optional)
- [ ] Database migrated
- [ ] Visit `/osadmin` to log in and add your portfolio content
