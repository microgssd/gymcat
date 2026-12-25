# Gymcat: gym management SaaS

Next.js 16, React 19, Postgres (Supabase). Rename the product in `lib/core.js` (`BRAND`).

## Try it locally
```
npm install
npm run dev
```
With no `DATABASE_URL`, it uses an embedded Postgres in `.data/` filled with invented data. Sign in with password `demo1234`:

- Gym owner: `owner@demo.test`
- Front desk: `desk@demo.test`
- Super admin: `admin@demo.test`

Delete `.data/` to start fresh. These logins are never created on Supabase.

Members have no login. Open a member, tap **Member page** and send them their private link (`/m/...`).

### The member app
The same private link opens the member app. Days left and fees show straight away. Workouts, photos and the feed need a 4-number PIN the member picks. A new link clears a forgotten PIN.
- Beating an old record makes a personal best. Connected members see it, and the app asks for a selfie.
- Posts go to connections, the whole gym, or only the member. There are likes, but no comments or messages.
- Members can report, block or leave. The gym removes posts under **Member feed** and can turn the feed off.
- Under 18s (by date of birth) can log workouts but never appear on the feed.
- Photos are shrunk to about 200 KB and kept in the database. Past a few thousand photos, move `post_photos` to Supabase Storage.

## Go live
1. Create a Supabase project. Copy `.env.example` to `.env.local` and fill in the first four values.
2. `npm run db:setup` creates the tables, three starter subscriptions and your super admin login. Remove `ADMIN_PASSWORD` afterwards.
3. Import the repo in Vercel and add `DATABASE_URL` and `SESSION_SECRET`.
4. Optional online payment: add the Razorpay keys. Add a webhook to `/api/razorpay` for `order.paid`, with its secret in `RAZORPAY_WEBHOOK_SECRET`. Test with Razorpay test keys first.

## Updating a live copy to the version with languages
1. Replace the project files. Keep your own `.env.local`.
2. In Supabase, open SQL Editor, paste `db/add-languages.sql` and press Run. No data is changed or lost.
3. Deploy.

## Languages
English, Hindi and Bengali. A person is asked once, on first opening. After that it is under **Settings** for the owner, manager, front desk and super admin, and under **Me** for members. The choice is saved with their login or member record, so it follows them to another phone.
- Wording: `lib/lang/hi.js` and `lib/lang/bn.js`. The left side is the English sentence, the right side is what people read. Keep `{0}` and `{1}`: they stand for names and amounts.
- In screens, write new sentences as tt`Hello ${name}` and add the same sentence to both files. `npm test` lists any you forget.
- WhatsApp messages use the member's language if they have picked one, otherwise yours. You can switch it before sending.
- The pay page never asks. It opens in the member's language with three small buttons on top.
- The ready-made gym website stays in English.

## Where things are
- `app/living.css`, `components/motion.jsx`: the Living tiles look and its movements
- `components/lang.jsx`, `lib/i18n.js`: the language choice
- `lib/actions.js`: every business rule and permission
- `lib/server/`: database, sign-in, Razorpay
- `components/gym.jsx`, `components/admin.jsx`: screens
- `components/heroes.jsx`: the three dashboard looks
- `components/pay.jsx`: the page behind the pay link
- `lib/social.js`: workouts, personal bests, connections and feed rules
- `components/member.jsx`, `workout.jsx`, `progress.jsx`, `feed.jsx`: the member app
- `db/schema.sql`: tables. Row level security is on with no policies, so Supabase's public API cannot read them.
- `npm test` runs the rules on a throwaway Postgres. `npm run build:demo` rebuilds the phone demo.

## How members pay
The gym owner fills in **Settings > Getting paid by members**:
- **UPI ID**: free. The member pays from the link or QR code and taps "I have paid by UPI". The owner taps "Yes, received". UPI apps do not report back, so this step cannot be automatic.
- **Razorpay key and secret** (the gym's own account): the payment is checked with Razorpay and marked as paid by itself, and an ended membership is renewed. The secret is encrypted with `SESSION_SECRET`; if you change that, gyms must enter it again.

"Send on WhatsApp" opens WhatsApp with the message written; the owner presses send there. Sending with no tap in WhatsApp needs Meta's paid WhatsApp Business API.

## White label
Owners set their logo, colour, page text and web address under **Your brand**. Members and front desk never see your product name or billing. Enquiries from the opening page land in **Enquiries**.

Every gym page also works with no setup at `yourdomain.com/g/<gym>`. For addresses that hide your domain:
1. **Subdomains** (`steelyard.yourdomain.com`): set `ROOT_DOMAIN=yourdomain.com`, and add both `yourdomain.com` and `*.yourdomain.com` to the project in Vercel. Vercel needs your nameservers for the wildcard.
2. **A gym's own domain**: enter it in super admin under Websites > Go live (owners can also enter it under Your brand). Add it to the Vercel project, send the owner the DNS record Vercel shows, then tap **Switch on**.

Your main domain has no front page: it opens the sign-in form, then the dashboard. You add gyms yourself in super admin. To let gyms sign themselves up through your own form, set `OPEN_SIGNUP=1` (the `auth.signup` action is refused without it).

Design each gym's website in super admin under **Websites**. To use your own Next.js or React design for a gym instead, see `CUSTOM-SITES.md`.

Set `ADMIN_HOST` to keep one address for the super admin alone. Gym and member pages do not open there. To open the super admin from your own website, see `ITSAYAN.md`.

Your super admin signs in only on your main domain. On a gym's address, only that gym's logins work.

## How billing works
New gyms get a 14-day trial, then 3 grace days. After that they can read but not change anything until they pay. Suspending a gym blocks it at once. Nothing is deleted. Change the days in `lib/core.js`.
