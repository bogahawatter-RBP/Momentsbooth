# Moments by RB — Photobooth Manager (v7, Vite)

Full-stack photobooth management app: sessions, bookings, invoicing, print queue,
client galleries (Supabase Storage), operator auth, revenue and CRM.

## Stack
- React 18 + Vite 5
- Supabase (Postgres + Auth + Storage)
- jsPDF (invoice PDFs)

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
```

## Build
```bash
npm run build      # output in dist/
```
The build fails loudly on any syntax/import error — a broken build can never reach production.

## Deploy — GitHub auto-deploy (recommended, one-time setup)
1. Push this folder to your repo:
   ```bash
   git init
   git add .
   git commit -m "v7: Vite migration"
   git branch -M main
   git remote add origin https://github.com/bogahawatter-RBP/Momentsbooth.git
   git push -u origin main --force
   ```
2. In Netlify: **Add new site → Import an existing project → GitHub → Momentsbooth**.
   Netlify reads `netlify.toml` automatically (build: `npm run build`, publish: `dist`).
3. Done. Every `git push` now rebuilds and deploys automatically.

Point your domain (momentsbyrb.com) at the new Netlify site under
Site settings → Domain management if it isn't already.

## Manual deploy (fallback)
Drag the `dist/` folder into https://app.netlify.com/drop

## Configuration
- Supabase URL + anon key live in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
  The anon key is safe to commit — it is public by design; data is protected by
  Row Level Security and operator auth (v7 migration SQL).
- Operator accounts are managed in Supabase → Authentication → Users.
  Public signups are disabled; only accounts you create can log in.

## Structure
```
src/
  main.jsx                 entry
  App.jsx                  root component, auth gate, tabs
  styles.css               all styles
  lib/core.jsx             supabase client, auth, storage, db, constants, utils, PDF
  components/ui.jsx        toast, icons, pin/login screens, lightbox, QR, uploader
  components/booking.jsx   booking form/detail/edit, invoice, gallery delivery, receipt
  components/panels.jsx    bookings list, print queue, clients, operator, revenue
  components/settings.jsx  settings panel, image storage tools
  components/gallery.jsx   public client gallery (?gallery=ID)
```
