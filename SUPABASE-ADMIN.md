# Smart EV admin setup

For a Supabase project with migrations 001 through 009 already installed, use the SQL Editor to run these files in order.

1. `supabase/migrations/202612270012_admin_service.sql` enables admin service updates.
2. `supabase/migrations/202612300014_admin_directory.sql` enables admin email lookup and vehicle registration for customers.
3. `supabase/migrations/202612300015_india.sql` changes defaults to INR and archives GBP service-centre prices in `ev_private.legacy_gbp_rates`. Set fresh INR prices for those centres in Service Management after applying it. Past bookings and invoices keep their original currency.

Checkout, refunds and telemetry migrations are independent of these screens. Use an existing active admin profile. The shared login uses the role from the authenticated profile.

## Customer invitations

In Supabase Auth URL Configuration, allow the exact callback URL `http://127.0.0.1:5173/reset-password` for local testing. Use the final HTTPS origin for production. From this project directory with the Supabase CLI authenticated, run

```sh
supabase secrets set PORTAL_ORIGIN=http://127.0.0.1:5173 --project-ref wsemflewoqfehlfltxbq
supabase functions deploy invite-customer --project-ref wsemflewoqfehlfltxbq --no-verify-jwt
```

The function handles CORS preflight, verifies the bearer token with Supabase Auth getUser and checks the active admin profile before calling inviteUserByEmail. Keep the service role key in Supabase only. PORTAL_ORIGIN accepts one exact origin without a trailing slash. Update it when moving to production.

## Verify

- Sign in as an admin at /login. Invite a test customer using an inbox you control. Open the invitation in a separate browser profile and set a password.
- Register a vehicle for the customer. Sign in at /login and submit a booking.
- Update the request as admin and confirm the change on the customer's Track Service screen. Check that /admin/users is denied to the customer.

