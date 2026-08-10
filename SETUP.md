# Our Days — Setup Guide

A private daily time capsule for the two of you. ~15 minutes to set up, $0/month to run.

## 1. Create the Supabase project (free)

1. Go to [supabase.com](https://supabase.com) → New project (free tier).
2. Once it's ready, open **SQL Editor** and run, in order:
   - `supabase/schema.sql`
   - `supabase/seed_questions.sql`
3. Go to **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` for now (change to your Vercel URL after deploying).
   - Add `http://localhost:3000/auth/callback` (and later `https://YOUR-APP.vercel.app/auth/callback`) to Redirect URLs.
4. Email magic links work out of the box with Supabase's built-in mailer. It has a low hourly rate limit, but that's plenty for two people.

## 2. Run locally

```bash
cd our-days
cp .env.example .env.local   # fill in from Supabase → Settings → API
npm install
npm run dev
```

Open http://localhost:3000, sign in with your email, tap the link, then **Start our capsule** — you'll get an invite code for your girlfriend.

## 3. Deploy to Vercel (free)

1. Push the folder to a GitHub repo.
2. [vercel.com](https://vercel.com) → New Project → import the repo (defaults are fine).
3. Add the two env vars from `.env.local` in Project → Settings → Environment Variables.
4. Update the Supabase Site URL + Redirect URLs to your Vercel domain (step 1.3).

## 4. Install as an app

On your phones, open the site in Safari/Chrome → Share → **Add to Home Screen**. It runs fullscreen like a native app.

## How it works (the rules you decided)

- One capsule per person per day: photo + gratitude + shared question answer (required), mood + energy (optional).
- Both partners get the **same daily question**, answered blind, revealed side by side. Questions deepen every ~2 months.
- ~3 days a week the gratitude prompt becomes about your partner.
- Everything is hidden until the unlock time (default 9 PM) in your **shared timezone** — both set in Settings.
- Any sealed capsule becomes openable the next day, even if the other person missed theirs.
- You can edit a sealed capsule until your partner opens it; after that it's part of the story.
- If you're both on the reveal screen at the same time (e.g., on a call), the cards advance **in sync**.
- The calendar never shows streaks or "missed" labels. Quiet days are just quiet.

## Costs & storage

Photos are compressed on your phone before upload (≤1600px WebP, ~150–300KB), so Supabase's free 1 GB holds roughly a decade of daily photos from both of you. Vercel Hobby + Supabase Free = **$0/month**.
