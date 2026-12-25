# Connecting the gym app to itsayan.online

Read this first if you are building the itsayan side.

## The rule
These stay **two separate apps**: two repos, two Vercel projects, two databases. Do not merge the gym app into itsayan, copy its tables, share its database, or show it in an iframe (it blocks that on purpose). It holds members' phone numbers and payments for many gyms.

The gym side is finished. **Do not change the gym app.** Only three small things are added to itsayan.

| Address | Who uses it |
|---|---|
| `gyms.itsayan.online` | Only the super admin |
| Each gym's own domain | That gym's website, staff, members and payment links |

No page a gym or member can open may mention itsayan or Sayan Dhar.

## What to add to itsayan
Ready-made files are in `itsayan/`. They are plain JavaScript for the Next.js App Router; change paths and types to match the project.

1. `gyms.js`: makes the short sign-in token and fetches the totals. Needs the `jose` package.
2. `open-route.js`: the button posts here. **Replace `requireAdmin` with itsayan's real owner check.** Clients who sign in to itsayan's portal must be refused.
3. `GymsCard.jsx`: the card with totals and the "Open gym dashboard" button. Style it like the rest of the itsayan admin. Put it only on an owner-only page.

Variables in the itsayan Vercel project (never with `NEXT_PUBLIC_`):
```
GYMS_URL=https://gyms.itsayan.online
GYMS_ADMIN_EMAIL=the super admin email used in the gym app
GYMS_LINK_SECRET=the same value as LINK_SECRET in the gym app
```

## Variables in the gym app's Vercel project
Follow "Go live" in `README.md` first, then add:
```
ADMIN_HOST=gyms.itsayan.online
LINK_SECRET=   (openssl rand -hex 32, different from SESSION_SECRET)
```
Optional: `OWNER_HOST=` the gym project's `vercel.app` address. Owners whose domain is not connected yet sign in there.

Leave `ROOT_DOMAIN` empty when every gym has its own domain. Add `gyms.itsayan.online` to the **gym** project's domains in Vercel, not to the itsayan project.

## How it works
- `GET /api/link?t=TOKEN` signs the super admin in and opens the dashboard. A bad, used or expired token shows the normal sign-in form.
- `GET /api/summary` with `Authorization: Bearer TOKEN` returns totals. Call it only from the server.
- Token: HS256 JWT, `iss` = `itsayan`, `aud` = `gym-signin` or `gym-summary`, `sub` = the super admin email, `jti` = a new random id, valid for 60 seconds at most. A sign-in token works once.

Example of the totals:
```json
{ "currency": "INR", "gyms": 12, "paying": 7, "trials": 2, "members": 2014, "collected_this_month": 9493,
  "overdue_total": 2298, "overdue": [{ "gym": "Kettle Works", "days_late": 11, "amount": 1499 }] }
```

## Check before finishing
- Signed in to itsayan as the owner: the button opens the gym dashboard with no password.
- Signed in as an itsayan client, or signed out: the button's route answers 403.
- Reusing an old sign-in address shows the sign-in form.
- With the gym app switched off, the itsayan admin still opens.
- The secret is not in the browser's page source.

## Adding a gym's domain
1. Super admin > Websites > the gym > Go live: enter the domain and tap **Save domain**.
2. Add the domain (and `www`) to the gym project in Vercel. The gym sets the DNS record Vercel shows.
3. When Vercel says it is valid, tap **Switch on**.

Connect the domain before giving the owner their login: owners sign in at `theirdomain.in/login`, not at `gyms.itsayan.online`.
