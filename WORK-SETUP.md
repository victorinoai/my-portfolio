# victohq.com/work — team tracker setup

Hidden page for employees, clients and deadlines. It is not linked from the site,
not in the sitemap, and tells search engines not to index it. Data sits behind
an email sign-in (Supabase) and new people need your approval, so knowing the URL is not enough.

Files:
- `my-portfolio/work/index.html` — the page
- `my-portfolio/work/config.js` — Supabase URL + public anon key
- `supabase/work-tracker.sql` — tables and access rules (not served on the site)

Preview with sample data (nothing saved): `/work/?demo` (as admin) or `/work/?demo=staff` (as an employee).

Screens: admin opens on **Week** (Mon to Sun board, overdue pinned left), employees open on
**Today** (overdue, due today, next up). **List** is the full searchable list with delivered jobs.

## Status (2026-12-08)

Supabase project `victo-work` (org VICTORINO, ref `mjaqnxzpjektmzjdokas`, Asia-Pacific, free plan).
Set up: tables and rules (`supabase/work-tracker.sql` + `supabase/work-tracker-approval.sql`),
sign-up ON with admin approval, Site URL and redirect URL `https://victohq.com/work`, keys in `config.js`.
The database password was auto-generated and not saved; reset it in Project Settings > Database if ever needed.

## Adding people

1. Send them `https://victohq.com/work`.
2. They click "Create account", enter name, email and a password (8+ characters), then open the
   confirmation email. They see "Waiting for approval".
3. You open the Team tab: they are under "Waiting for approval". Click Approve.

Sign-in is email + password. Forgot password on the sign-in screen emails a reset link that
opens /work to set a new one. Accounts made before passwords (by email link) set theirs
the same way. Preview the sign-in screen: `/work/?demo=login`.

Anyone who finds the link can request access, but sees nothing until you approve them.

## First admin (one time)

Sign in at /work yourself, then in Supabase SQL Editor run (with your email):
`update public.profiles set role = 'admin', active = true where email = 'you@example.com';`

## Check-in (one time)

The Dashboard check-in card needs its own table. In Supabase SQL Editor, paste and run
`supabase/work-tracker-checkin.sql` once (safe to run twice). Until then the dashboard loads
normally and the card says check-in is not switched on.

- One check-in per person per day. The database stamps the check-in and check-out times, so
  they can't be back-dated. Employees can change only their planned end time.
- Employees see only their own check-ins; the admin sees everyone's ("Team today" on the Dashboard).

## Daily target (one time)

Run `supabase/work-tracker-target.sql` once in the SQL Editor. It adds a "Daily target" field
to each person (Team tab > Edit, or the Target button in Team today on the Dashboard). Each
employee sees their own target and their clients on their Dashboard. Only admins can change targets.

## Calendar (one time)

Run `supabase/work-tracker-calendar.sql` once in the SQL Editor. It adds each person's workdays
(Team tab > Edit > Workdays, default Mon-Fri) and a days-off list. Only the admin adds holidays
(whole team) and leave, sick days or days off (Calendar > Add day off). Employees see their own
calendar and team holidays.

## Admin console (one time)

Run `supabase/work-tracker-admin.sql` once in the SQL Editor. It marks the first admin (Reb) as the
owner. Only the owner sees the Admin tab (approve, decline, suspend, reactivate, change roles, send
password resets, online now, last sign-in, activity log). Other admins can still manage tasks,
clients and the calendar, but the database refuses role or access changes from anyone but the owner.

## Who sees what

| | Admin (Reb) | Employee |
| --- | --- | --- |
| Deadlines | all jobs, add/edit/delete | only jobs assigned to them; can change status and notes |
| Team tab | everyone, edit name/title/role, turn access off | hidden |
| Clients | all, add/edit/delete | only clients on their jobs or that they lead |

Turning someone's "Access on" off (Team tab > Edit) blocks them right away. To fully remove them,
delete the user in Supabase > Authentication > Users.

## Notes

- Sign-in emails go through Resend (account victorino.rhv, domain victohq.com, Tokyo),
  sender "VICTO Work <team@victohq.com>", connected with Resend's Supabase integration
  (API key "Supabase Integration"). DNS records in Namecheap: CNAME `send`, CNAME `rsend`,
  TXT `resend._domainkey`, TXT `_dmarc`. Resend free tier: 3,000 emails/month.
- Resend has read/write access to the VICTORINO Supabase org (Auth, Projects); revoke in
  Supabase > Organization > OAuth Apps if ever needed.
- Free Supabase projects pause after 7 days with no use. Opening /work counts as use.
