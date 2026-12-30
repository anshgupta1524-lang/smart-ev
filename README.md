# SmartEV

See [deployment and recovery](DEPLOYMENT.md) for staging, release checks, backups and rollback. Vercel deployment is pending. Supabase remains the backend.

Run npm ci and npm run dev from this folder. Use the URL printed by Vite.

## Local login

Run npm run dev on port 5173 or npm run preview:local on 5174. Both use Supabase email and password authentication with a fixed light appearance. Browser fixtures are isolated to a separate development-only test server started by npm run test:browser.

## Connect Supabase

1. Use a fresh Supabase development project with email/password sign-in enabled. Run [the initial migration](supabase/migrations/202612270001_smartev.sql) once in SQL Editor. It creates tables, permissions, a signup trigger and two sample centres. Avoid applying it blindly to an existing schema.
2. Copy .env.example to .env.local and fill VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from the project. Never put a secret or service-role key in Vite. Restart npm run dev. Rebuild before deploying.
3. Open / and register three test accounts. Confirm their emails if requested. New profiles default to owner. Use the user IDs from Authentication → Users to give two accounts their additional roles. Replace the placeholders before running the SQL below in SQL Editor.

```sql
update public.profiles
set role='centre', centre_id=(select id from public.service_centres where name='SmartEV Central')
where id='<staff-user-uuid>';

update public.profiles
set role='admin', centre_id=null
where id='<admin-user-uuid>';
```

4. Sign in separately as each user. Add a vehicle and book SmartEV Central as owner. Approve and complete as staff. Confirm the invoice from the owner account and totals from admin. Refresh manually or wait 30 seconds. Use a second owner to verify isolation.

The dashboard uses the authenticated profile. Verify email delivery, private uploads and role permissions on the hosted project.

## Verification

- npm test runs an isolated PostgreSQL-compatible PGlite test with simulated auth.users and auth.uid().
- npm run build creates dist. npm run preview serves the production build.
- Run npm run test:browser with Microsoft Edge installed.


- With npm run dev running, use node scripts/check-portal.mjs for the signed-out screen and simulated authenticated Supabase responses. This does not create hosted accounts or records.

## Phase 2 upgrade

After 001, deploy the updated vehicle query and run [002 foundation](supabase/migrations/202612270002_foundation.sql) once in Supabase SQL Editor. Do not rerun 001. This migration uses the managed storage schema. It creates the smartev-private bucket with a 5 MiB limit. Use paths like USER_UUID/filename.pdf with JPEG, PNG, WebP or PDF. Test uploads using a signed-in client because SQL Editor runs with elevated privileges.

The queue selects id, name and registration. Owner-only details use ev_my_vehicles(). Clients cannot directly write payments or invoice items. The ev_reply RPC requires an administrator and logs each resolution. Booking and support ticket submissions are limited separately to 10 successful inserts per user per rolling minute. Auth and infrastructure limits are configured separately.

For hosted verification, sign in as two separate owners. Confirm each sees only their own vehicles, verify a private upload is unavailable to the other account, then check the assigned centre can still process a booking. Use npm test for offline database checks.
## Phase 3 identity

Run [003 identity](supabase/migrations/202612270003_identity.sql) once after 002. Do not reapply earlier migrations. Ensure the Supabase Auth site URL matches the frontend and allow these redirect URLs for development. Add the equivalent HTTPS paths for production.

- http://127.0.0.1:5173/login
- http://127.0.0.1:5173/reset-password

Enable email confirmation. New signups store only name and phone from metadata and default to owner. Use the trusted SQL Editor instructions above for initial staff/admin provisioning. Existing accounts remain active. The dashboard routes are /owner, /centre and /admin. /account provides password changes and owner self-deactivation. A disabled profile cannot access business records through the app, but its Auth identity still exists. Existing signed file links can remain usable until expiry.

An active administrator can call ev_manage_account(subject, new_role, centre, enabled) for an owner or centre account. Supply null for an owner's centre. Admin creation stays in SQL Editor. Access changes are logged with the acting user ID or a zero UUID for direct SQL changes without a user session.

Run node scripts/check-identity.mjs with the development server active for simulated sign-up, recovery, new password, role, blocked account and logout checks. No real email is sent. Confirm real email links and role accounts separately.

## Phase 4 vehicles

Run [004 vehicles](supabase/migrations/202612270004_vehicles.sql) once after 003. No earlier migration needs to be repeated. Owners read detailed fields via ev_my_vehicles. Centre and admin queues continue using summary columns. Deletion clears the default only when deletion succeeds. Foreign keys protect booking history, maintenance and documents.

Use /vehicles to set a default, edit details, or attach a photo or registration certificate. The demo accepts synthetic files up to 1 MiB in browser storage. Hosted mode uses the private bucket with a 5 MiB limit and short-lived file links. Verify that a second account cannot read the private object, and sign back in to confirm the original owner's saved vehicle.

Run npm run test:browser for the fleet checks. The dashboard filter uses the vehicle query parameter. Expiry alerts use Indian calendar dates and include overdue records and the next 30 days.

## Phase 5 booking and tracking

Apply [005 booking](supabase/migrations/202612270005_booking.sql) once after 004 and deploy the matching frontend together. The shorter ev_advance workflow is retired. Bookings now use ev_slots, ev_reschedule and ev_progress. Centre hours use IST with an exclusive closing hour. The default is one vehicle per hour. A service_slots row can override capacity or block a particular hour.

Select a vehicle and service, choose an available appointment, describe the issue and review the request. In Bookings, the centre approves, receives the vehicle and sends an inspection estimate. The owner can request changes or approve. After repair and quality checks, the owner confirms delivery before the centre completes billing.

For hosted acceptance, try competing reservations from separate accounts, verify booking photos in the smartev-jobs bucket are inaccessible to unrelated users and check stage changes across two sessions. Realtime uses the supabase_realtime publication when available, with a 30-second foreground refresh fallback. Use node scripts/check-workshop.mjs through the browser test suite for the local rehearsal.

## Phase 6 service centre

Apply [006 centre](supabase/migrations/202612270006_centre.sql) once after 005. Deploy the matching UI with it. Public ev_work replaces direct ev_progress calls. The centre can view active customer names and phones via ev_contacts, configure hours, capacity and starting prices, and manage technician availability. Use Team to add staff before receiving a vehicle.

Enter the full estimate including parts. The invoice records each part and assigns the remainder to service and labour. The owner approves the total. Staff must enter quality notes before pickup. After owner delivery confirmation, complete the invoice and either mark it paid immediately or record the full payment later. This records a manual settlement and does not collect money online.

Use npm test and node scripts/check-workshop.mjs with the test fixture server running. In hosted staging, check separate centre accounts, manual settlement, item totals, contact visibility and PDF layout.
## Phase 7 administration

Apply [007 admin](supabase/migrations/202612270007_admin.sql) once after 006, before deploying the updated frontend. All connected roles now read portal_settings. Use an existing active administrator account or provision one through the SQL Editor as documented above. Only the SQL Editor can create additional administrators.

Sign in with an administrator account. Users manages names, phones, access and centre assignments. Centres controls opening hours, prices, capacity and availability. System settings pauses new reservations without cancelling existing appointments. Complaints uses support tickets and records replies. Reports exports summary and booking CSVs. The audit log identifies the actor and subject of administrative actions.

The two 30-day windows use known creation dates only. Undated legacy records remain in totals. Payment trends count dated paid transactions. Totals reflect fetched records and may be truncated by the hosted API row limit for large datasets. Use node scripts/check-admin.mjs with the test fixture server for a local rehearsal.

## Phase 8 owner aftercare

Apply [008 aftercare](supabase/migrations/202612270008_aftercare.sql) once after 007. Owners can open Maintenance, Notifications, Profile and Support and rate completed jobs. The 180-day and 10,000 km suggestions are editable examples. Reminders are evaluated on portal refresh using IST dates or the saved odometer reading. Warranty and insurance dates appear in the selected month.

Email preferences control the private email queue only. No provider or scheduled worker has been configured. Opt-out marks pending messages skipped. Account deletion submits a support request for human review and does not erase records. Verify real private avatar access and notification delivery in staging.

## Phase 9 billing and optional test checkout

Apply [009 billing](supabase/migrations/202612270009_billing.sql) after 008 before deploying this frontend. Existing records retain GBP. Admin can choose INR or GBP when creating a centre. Currency is fixed at booking. Reports separate currencies, without conversion. SmartEV North uses INR in fresh local demos.

Enter the final approved total inclusive of any applicable GST and after discount. The rate defaults to zero. The app derives the included tax and the labour remainder. This is a demo invoice and does not establish legal tax compliance. Check the applicable tax and business invoice requirements before production. Use Print / Save PDF for a browser-generated document.

### Test project only

Use a separate Supabase test project. Apply [010 checkout](supabase/migrations/202612270010_checkout.sql) then [011 refunds](supabase/migrations/202612270011_refunds.sql). Deploy supabase/functions/checkout as the checkout Edge Function. Set PORTAL_ORIGIN to the exact frontend origin, RAZORPAY_KEY_ID to a test key and RAZORPAY_KEY_SECRET in Edge Function secrets only. Never put a gateway secret or service role credential in Vite. Set VITE_TEST_CHECKOUT=true only in the test frontend and restart. Leave it unset otherwise.

Checkout only accepts INR and test keys. Standard Checkout displays the payment methods available to that merchant and device. UPI availability has not been verified. The function authenticates the account, reads the stored amount and looks up the server-created order directly with the gateway. Check payment status again after an interrupted callback. Once an order exists, manual payment is blocked to avoid double collection. There is no automatic expiry or background webhook worker. For a stuck order or refund, reconcile with the provider before taking further action. Admin can request one full test refund per gateway payment and check status. Partial refunds are not supported.

npm test uses local database fixtures and mocked gateway requests. Use Node 24 for the TypeScript fixture. Run node scripts/check-billing.mjs with the test fixture server for mixed totals and two-page PDF rendering.

### Phase 10 checks

Run `npm test` and `npm run build`. Run npm run test:browser with Microsoft Edge. It seeds 25 bookings in a temporary browser context, checks keyboard navigation through three pages, filters the results and verifies recovery from a missing route at 375px. The two pagination unit tests cover server row limits and a failed second request.

### Phase 11 regression checks

Run npm test, npm run test:browser and npm run build from the project root. The browser suite defaults to Edge. In PowerShell use $env:BROWSER_CHANNEL='chrome' before npm run test:browser to repeat with Chrome. Both browsers must be installed to run both variants. The tests use temporary browser contexts, mock authenticated Supabase responses and use local demo records. See ROADMAP.md for staging checks.

## Pre-deployment database checks

Run supabase/check-schema.sql in the Supabase SQL Editor. This read-only query checks one schema marker per migration. Investigate missing markers against migration history before applying any SQL. If the portal_settings marker exists but the REST API returns PGRST205, check the exposed schema and PostgREST cache.

For an isolated Windows x64 PostgreSQL concurrency test, run `npm install --prefix node_modules/smartev-db-check --ignore-scripts --no-audit --no-fund @embedded-postgres/windows-x64@17.12.0-beta.19 pg` then `node scripts/test-race.mjs`. This uses a temporary local cluster and two separate owner sessions.

## Portal access

The customer dashboard has no role picker. On the Supabase site use /login with a provisioned account. The profile role selects /owner, /centre or /admin. Self-registration creates an owner. Do not use demo role selection for authorization.

Photography from Unsplash: [EV](https://images.unsplash.com/photo-1560958089-b8a1929cea89), [workshop](https://images.unsplash.com/photo-1625047509248-ec889cbff17f), [charging](https://images.unsplash.com/photo-1593941707882-a5bba14938c7).

## Customer and admin panels

After 009, apply [012 admin service](supabase/migrations/202612270012_admin_service.sql) in Supabase SQL Editor. It also works with optional 010 and 011 installed. Without 012, administrator booking updates are disabled. Back up the hosted project before migrating.

Customers and admins sign in through /login using Supabase Auth. The active profile determines the destination and database permissions. Existing centre credentials can still use the standard login. Signup cannot grant staff roles. Customer tools such as invoices, support, profile and maintenance remain in the account menu. Admin settings, complaints, history, invoices and audit logs are there too.

Service Requests supports approval, rejection and workshop progress. Service Management manages centres, operating hours, capacity and prices. Customer decisions on estimates and delivery remain separate. Manual payment recording stays with the service centre. Supabase Realtime, foreground refresh and 30-second polling keep views updated. The isolated browser suite uses storage events between tabs.

Run npm run test:browser for a two-tab approval test. Run npm test for database permission and workflow tests. Repeat with separate signed-in customer and admin accounts on hosted Supabase before release.
