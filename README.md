# PDF Store (₹99, manual UPI verification)

Next.js 14 + Tailwind + Supabase (database + private storage) + Resend + Vercel.

**Flow:** customer enters email → pays ₹99 to your FamApp QR → taps "I HAVE PAID" (status `PAYMENT_PENDING`) → **you** check FamApp and approve in `/admin` → order becomes `PAYMENT_SUCCESSFUL`, PDF unlocks, confirmation email is sent.

## How it stays safe
- The browser can only create an order and move it `CREATED → PAYMENT_PENDING`. Only the admin approve route (login + database function) can reach `PAYMENT_SUCCESSFUL`.
- Price is fixed at 9900 paise by database `CHECK` constraints; the server never reads a price from the client.
- Approval is one atomic database function: checks amount = ₹99, rejects reused transaction references (unique index), allows one payment per order, unlocks, and writes an audit log.
- PDF lives in a **private** bucket. Downloads create a 60-second signed URL, only for approved orders, with a token, rate limit and download cap (10).
- Row Level Security is ON for every table with no public policies; only the server (service-role key) reads/writes.
- Admin: bcrypt passwords, signed httpOnly/SameSite=Strict cookie, middleware + per-route checks, Origin check on writes, login rate limit.
- One confirmation email per order (unique row + atomic "claim"); failures are stored and can be retried from the admin panel.

## Phone-only quick path (no terminal)
> The paid PDF is not stored in this repo. After setup: **Admin → Product → Upload PDF → Save product.** Orders are blocked until a PDF is uploaded.

1. Supabase: create project, run `supabase/schema.sql` in the SQL Editor.
2. Upload this folder to GitHub, import it in Vercel, add every variable from `.env.example` (including `SETUP_CODE`).
3. Open `https://YOUR-SITE/setup`, enter the code + your admin email/password. It loads the PDF, cover, QR and UPI ID and creates your admin.
4. Delete `SETUP_CODE` in Vercel and redeploy. Sign in at `/admin`.

## Setup (computer / terminal version)

### 1. Supabase
1. Create a project at supabase.com.
2. **SQL Editor → New query →** paste all of `supabase/schema.sql` → Run.
3. **Project Settings → API**: copy the Project URL, `anon` key and `service_role` key.

### 2. Local config
```bash
npm install
cp .env.example .env.local        # then fill it in
```
- `ADMIN_SESSION_SECRET`: run `openssl rand -base64 48`.
- `SUPABASE_SERVICE_ROLE_KEY` is secret — never share it or put it in client code.

### 3. Load your PDF, cover, QR and UPI ID
```bash
npm run seed
```
This uploads `seed/product.pdf` (private), `seed/cover.webp` and `seed/qr.png` (your cropped FamApp QR), and sets UPI ID `aagman9@fam`. Later you can change all of these in **Admin → Product** and **Admin → Payment settings** (upload new PDF/cover/QR, edit title, description, features, UPI ID).

### 4. Admin account
```bash
npm run create-admin
```
Type your email and a strong password (12+ chars, typed hidden). Only its hash is stored. Sign in at `/admin`.

### 5. Email (Resend)
1. Sign up at resend.com → **API Keys** → create a key → `RESEND_API_KEY`.
2. **Domains → Add domain**, add the DNS records, wait for "Verified". Set `EMAIL_FROM="Your Brand <orders@yourdomain.com>"`.
   Without a verified domain Resend only delivers to your own address, so real customers won't get emails.
3. `ADMIN_NOTIFY_EMAIL` = where you want "new pending order" alerts.

### 6. Run it
```bash
npm run dev      # http://localhost:3000
```

### 7. Deploy to Vercel
1. Push this folder to GitHub (the `.env*` files are git-ignored).
2. vercel.com → **Add New → Project** → import the repo.
3. Add **all** variables from `.env.example` under Environment Variables (set `NEXT_PUBLIC_SITE_URL` to your real https URL, e.g. `https://yourshop.vercel.app`).
4. Deploy. Run `npm run seed` and `npm run create-admin` once from your computer (they talk to the same Supabase project).

## Test the full purchase
1. Open the site → **Buy Now** → enter a test email → you land on the order page with QR, UPI ID, order code.
2. Tick the checkbox → **I HAVE PAID** → "Your payment is being verified…" page. You get an alert email.
3. Open `/admin` → the order shows as pending. Check FamApp for a real ₹99 credit, enter its reference, tick the box, **Approve & unlock**.
4. The customer's page switches to **PAYMENT SUCCESSFUL!** with the download button; the email "Your PDF Purchase Was Successful!" arrives.
5. Try cheating: approve the same reference on a second order (blocked), open `/admin` logged out (redirect), open the download URL for a pending order (403). Try the full flow with a real ₹99 (you can pay yourself from another UPI app) at least once before sharing the link.

## Day-to-day
- Approve only when a **real ₹99 credit** shows in FamApp history. Never approve from a screenshot or because someone clicked "I HAVE PAID".
- "Retry confirmation email" appears if an email failed (it issues a fresh download link). It never sends a second copy after one succeeded.
- Customers can reopen their order link (saved in their browser and in the email) to download again.

## Later: automatic payments (not active)
The status machine, `payments` table and `approve_order()` function are the single place that unlocks an order. When a parent/guardian-managed merchant account and a real gateway exist, add a verified webhook route that checks the provider's signature and amount (₹99), then calls `approve_order()` — nothing else changes. No fake gateway code is included.
