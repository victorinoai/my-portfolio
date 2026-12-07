# victohq.com/work — team tracker setup

Hidden page for employees, clients and deadlines. It is not linked from the site,
not in the sitemap, and tells search engines not to index it. Data sits behind
an invite-only email sign-in (Supabase), so knowing the URL is not enough.

Files:
- `my-portfolio/work/index.html` — the page
- `my-portfolio/work/config.js` — Supabase URL + anon key (empty until step 3)
- `supabase/work-tracker.sql` — tables and access rules (not served on the site)

Preview with sample data (nothing saved): `/work/?demo`

## Status (2026-12-08)

Supabase project `victo-work` (org VICTORINO, ref `mjaqnxzpjektmzjdokas`, Asia-Pacific, free plan).
Done: steps 1, 2, 4, 5 and the URL half of step 3. Left: paste the anon key (step 3), invites (6-8).
The database password was auto-generated and not saved; reset it in Project Settings > Database if ever needed.

## Setup (about 10 minutes)

1. Create a free project at supabase.com. Region: Singapore is closest to Davao.
2. SQL Editor > New query > paste all of `supabase/work-tracker.sql` > Run.
3. Project Settings > API: copy the Project URL and the `anon` `public` key into
   `my-portfolio/work/config.js`. Never paste the `service_role` key.
4. Authentication > Sign In / Providers > Email: turn OFF "Allow new users to sign up".
5. Authentication > URL Configuration: Site URL `https://victohq.com/work`,
   and add `https://victohq.com/work` to Redirect URLs.
6. Authentication > Users > Invite user: invite yourself. Click the link in the email.
7. SQL Editor, run (with your email):
   `update public.profiles set role = 'admin' where email = 'you@example.com';`
   Refresh /work. You now see everything.
8. Invite each employee the same way (step 6). They show up on the Team tab after
   their first sign-in. Set their name and role title there.

## Who sees what

| | Admin (Reb) | Employee |
| --- | --- | --- |
| Deadlines | all jobs, add/edit/delete | only jobs assigned to them; can change status and notes |
| Team tab | everyone, edit name/title/role, turn access off | hidden |
| Clients | all, add/edit/delete | only clients on their jobs or that they lead |

Turning someone's "Access on" off blocks them right away. To fully remove them,
delete the user in Supabase > Authentication > Users.

## Notes

- Supabase free email sending is rate-limited (a few emails per hour). Fine for a
  small team; for more, connect your own SMTP in Authentication > Emails.
- Free Supabase projects pause after 7 days with no use. Opening /work counts as use.
