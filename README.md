# DÉBUT Workspace

*One space. One team. Everything in motion.*

Internal workspace for the DÉBUT Community team: tasks, projects, calendar, club members and leads, with real-time sync.

**Stack:** Next.js 14 (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, Realtime, Storage) · Vercel.

> **Status:** Phase 1 (infrastructure, authentication, roles, security, team access) and
> Phase 2 (tasks: table / kanban / list, filters, task details with checklist, comments and history,
> My Tasks, dashboard, notifications, realtime sync) are built. Next: projects, CRM, calendar.

### Realtime design
- One Realtime channel per workspace for tasks, collaborators, projects and members; per-task channels for checklist, comments and history while a task is open.
- Every change carries a `version`. Updates are written as `… where id = X and version = N`, so a stale write never overwrites someone else's newer change — the app reloads the latest version and asks the user to repeat their edit.
- Optimistic UI with rollback on failure; older versions arriving late are ignored.
- On disconnect the app retries with backoff, shows **Offline**, and re-fetches everything once reconnected or when the tab becomes visible again.

---

## How access works

| Who | How they sign in | What they can do |
|---|---|---|
| **Admins** (Milena, Kristina) | Email + password + authenticator app (TOTP) at `/admin-login` | Create, edit, assign, archive and delete tasks; manage projects; manage team access |
| **Team members** | Personal access code at `/join` (no email) | See all tasks, deadlines and projects; change the status of tasks they're on; tick checklist items; comment |

- An admin adds a person by **name only** (Settings → Team) and gets a code like `K7QM-2XPA-9RTD-WH4C` plus a link `…/join#K7QM-…`. Send it privately.
- The code **does not expire**. It works on the person's own devices until an admin presses **New code** (old code stops working) or **Revoke** (signed out everywhere, data access removed at once; their tasks and history stay).
- Only a SHA-256 hash of each code is stored. Codes are checked on the server; sessions are minted server-side (`/api/auth/redeem`).
- Admin powers are enforced **in the database**: an admin session counts only after the authenticator code is verified (`aal2`).
- Admin accounts must be on `public.admin_allowlist` (editable only in the Supabase dashboard / SQL editor).

## Environment variables

| Name | Where to find it | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | yes |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys (`sb_publishable_…`) | yes |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys (`sb_secret_…`) | **no — server only** |
| `NEXT_PUBLIC_SITE_URL` | Your deployed URL, e.g. `https://debut-workspace.vercel.app` | yes |

Never commit `.env.local` or the secret key. Never prefix the secret key with `NEXT_PUBLIC_`.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
```

## Database

Migrations live in `supabase/migrations/` and are applied in filename order:

1. `…001_schema.sql` – tables, indexes, membership helpers
2. `…002_logic.sql` – triggers: integrity, activity log, notifications, onboarding, access codes
3. `…003_security.sql` – Row Level Security, Realtime publication, storage bucket
4. `…004_seed.sql` – workspace, 8 starter projects, categories, lead sources (no people, no fake data)
5. `…005_admins.sql` – admin allowlist
6. `…006_hardening.sql` – function permissions
7. `…007_grants.sql` – explicit table privileges for API roles

Apply with the Supabase CLI (`supabase db push`) or paste each file into the SQL editor in order.
On the production project (`mgxnrboqdqrjhgrbjizl`) they are already applied.

## Deploy (Vercel)

1. Vercel → **Add New → Project** → import this GitHub repo. Framework: Next.js (auto).
2. Add the four environment variables above (Production + Preview).
3. Deploy. Every push to `main` redeploys automatically.
4. In Supabase → **Authentication → URL Configuration**:
   - **Site URL**: your Vercel URL
   - **Redirect URLs**: add `https://<your-domain>/auth/confirm`
5. Supabase → **Authentication → Sign In / Providers**: turn **off** “Allow new users to sign up”. Keep the Email provider **on** (it's used internally to start sessions from access codes).

## First admin sign-in

1. Admin account exists in Supabase → Authentication → Users, and its email is in `admin_allowlist`.
2. Open `/admin-login`, enter the email, press **Forgot password / first time here**.
3. Open the email link → set a password → scan the QR code with an authenticator app → done.

To add another admin: insert their email into `admin_allowlist` (SQL editor), then create the user in Authentication → Users.

## Inviting team members

Settings → Team → type a name → **Add member** → copy the code or link → send privately (e.g. Telegram DM).

## Telegram notifications

Every in-app notification is also sent as a Telegram DM to people who connected the bot
(sidebar → «Telegram-уведомления» → «Подключить Telegram» → Start in the bot).

Setup (once): create a bot with @BotFather, put its token in Vercel as `TELEGRAM_BOT_TOKEN`, redeploy.
The webhook registers itself the first time someone connects. The database calls
`/api/telegram/notify` via `pg_net`; the app address it uses is in `public.app_settings` (`site_url`) —
update it there if the domain changes.

## Production updates

Work on a branch, open a PR (Vercel builds a preview), merge to `main`. Database changes go in a **new** migration file — never edit an applied one.

## Backups

Supabase Free plan has no automatic point-in-time backups. Export regularly:
`supabase db dump -f backup.sql` (CLI) or Database → Backups on paid plans.

## Troubleshooting

| Problem | Fix |
|---|---|
| Email link opens `localhost:3000` | Set Site URL + Redirect URLs (Deploy step 4) |
| “This code doesn't work” | Code was replaced or revoked → issue a new one in Settings → Team |
| Admin sees member view / can't edit | Finish the authenticator step at `/admin-login` |
| `SUPABASE_SECRET_KEY is not configured` | Add it in Vercel → Settings → Environment Variables, then redeploy |
| `permission denied for table …` | A new table needs grants: see `…007_grants.sql` |
