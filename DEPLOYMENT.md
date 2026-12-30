# SmartEV deployment and recovery

## Current release

Vercel is the only frontend host. Supabase provides authentication, data and Storage. No site has been published. The publishable key is browser-visible by design. Changing projects requires rebuilding. Never upload the project directory as a static site.

## Staging first

1. Use a separate Supabase staging project with email authentication. Inventory existing schema and migration history. On a fresh project apply files 001 through 011 in filename order, following README prerequisites. Stop on errors. Never replay applied migrations blindly. Leave optional checkout disabled.
2. Set the two values from .env.example in the staging build environment. Use Node 24, run `npm ci`, `npm test` and `npm run build`. Run `npm run preview -- --host 127.0.0.1` and in another terminal run `npm run health` on port 4173. Rebuild for the intended target before each release.
3. In Vercel import the repository and set Root Directory to the folder containing package.json and vercel.json. Select Vite, configure both environment variables for Preview and Production, and deploy a preview. Alternatively, run `npx vercel login` then `npx vercel` from that folder. Choose smart-ev as the project name if prompted. Verify the HTTPS preview and reload /tracking directly. After acceptance use `npx vercel --prod` and repeat the checks with the production URL.
4. In Supabase Auth URL Configuration set Site URL to the exact HTTPS origin. Allow that origin followed by /login and /reset-password. Use separate exact URLs for staging and production. Test signup confirmation and recovery in a clean browser.
5. Run `npm run health -- https://YOUR-HOST`. Test separate owner, centre and admin sessions, private uploads, last-slot contention, sign-out, invoice retrieval and reports. Complete the Phase 11 hosted checks before promotion. Record the URL, deployment ID, migration versions, backup reference and test results in the release log.
6. For monitoring schedule the health command every five minutes from an external runner. Alert the maintainer on two consecutive failures. Check Auth, database and function errors separately. The static check cannot establish database availability. Keep credentials and customer data out of logs.

## Backup and recovery

Before changing production, verify a current recoverable database backup with the project administrator. Record its UTC timestamp and retention. Export private Storage files separately with their bucket and object paths, and preserve configuration and secret references in restricted storage. Database metadata alone cannot restore file contents. Keep backups encrypted outside the repository.

Restore into an isolated project first. Disable outbound emails and payments during rehearsal. Check row counts, invoice and payment totals per currency, permissions, object downloads and denial from an unrelated account. Record the recovery duration and missing changes since the snapshot. The local PGlite test covers synthetic database rows and anonymous denial only.

If a release fails, pause new bookings and payment writes, preserve logs and take a fresh snapshot. In Vercel Deployments, roll back to the last compatible frontend deployment with its original project configuration. For schema incompatibility use a reviewed forward fix or a separately restored database. Reconcile intervening bookings, payments and refunds before switching traffic. Repeat health and role checks before reopening writes. Never overwrite a live project with the local test snapshot.

