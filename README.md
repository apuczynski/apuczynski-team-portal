# Team Portal

A login site for your reps, with an admin side for you.

**Reps** create a login, highlight the hours they're free for training calls each week, and keep their name and phone up to date.

**Admins** see the whole team's week as one chart (darker = more reps free), the best times to hold a call, who's free at any hour (with Text / Call buttons and "copy all numbers"), and a roster where you can make someone an admin or archive reps who quit.

Built with Next.js (the website), Supabase (logins + database), and GitHub Pages (hosting). All free.

---

## How it's set up

- **Website:** this repo. Every push to `main` rebuilds the site and publishes it to GitHub Pages (see the **Actions** tab). Live at `https://<your-github-username>.github.io/<repo-name>/`.
- **Database + logins:** a Supabase project. `supabase/schema.sql` creates the tables and permissions (safe to re-run).
- **Settings:** `.env.production` holds the Supabase URL, the publishable key, and the team name. The publishable key is meant to be public; the database permissions are what keep data private.

### Supabase settings that matter

- **Authentication → Sign In / Providers → Email → Confirm email: OFF.** Supabase's built-in email only delivers to your own Supabase team, so reps would never get a confirmation link. Turn it back on only after hooking up your own email sender (see "Next up").

### Admins

Make someone an admin from the Roster (Make admin). The very first admin was set with:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

### Hosting somewhere else

The site is plain static files, so it also works on Vercel or Netlify: import the repo, leave `NEXT_PUBLIC_BASE_PATH` empty, and add the values from `.env.production` as environment variables.

---

## Changing things later

Changing the code: edit, commit, push to GitHub. The site redeploys on its own in about a minute.

Run it on your own computer:

```bash
npm install
cp .env.production .env.local   # same keys, no base path needed locally
npm run dev                  # open http://localhost:3000
```

### Where things live

| File | What it is |
| --- | --- |
| `supabase/schema.sql` | Database tables + who's allowed to see/edit what |
| `src/app/login`, `src/app/signup` | Log in / create login pages |
| `src/app/portal/page.tsx` | Rep page: availability grid, notes, their info |
| `src/app/admin/page.tsx` | Admin page: team chart, best times, who's free, roster |
| `src/components/AvailabilityGrid.tsx` | The tap-to-highlight week grid |
| `src/components/TeamChart.tsx` | The admin's combined chart |
| `src/lib/schedule.ts` | Hours, days, timezone conversion |
| `src/app/globals.css` | Colors and fonts |

### How the data is stored

- `profiles` — one row per person: name, email, phone, `role` (`rep` or `admin`), `status` (`active` or `archived`).
- `availability` — one row per person: their timezone, the hours they picked, and notes. Hours are stored as "hour of the week" in the rep's own timezone (Monday 9am = 9, Tuesday 9pm = 45). The admin chart converts everyone into whatever timezone you pick, so reps working in other states line up correctly.

### Security

Row-level security is on. Reps can only read and edit their own rows. Admins can read everyone's. Nobody can make themselves an admin from the website; only an existing admin can (or you, through SQL). Archived reps can't use the portal.

---

## Next up (ideas)

- **Password reset.** Needs your own email sender. [Resend](https://resend.com) has a free tier: add it under Supabase **Authentication → Emails → SMTP Settings**, then a "Forgot password?" link can be added.
- **Schedule a training call** from the chart and text everyone who's free.
- **Rep stats**: doors knocked, sales, recruiting pipeline.
