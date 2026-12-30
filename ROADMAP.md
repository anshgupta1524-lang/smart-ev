# SmartEV | Phase-wise development roadmap

**Phase 12 packaging and local recovery checks passed. Hosted release pending.** Keep the existing owner design and use Supabase as the source of saved records. The first milestone is one working journey from booking to invoice.

The [original one-day plan](ONE_DAY_PLAN.md) is a historical checklist. For a one-day demo, take only the core tasks from phases 1–6 and finish with the core rehearsal in phase 11. Keep the local workshop available as a fallback. The full roadmap extends beyond that deadline.

| Milestone | Phases | Outcome |
| --- | --- | --- |
| Foundation | 1–3 | One application, authenticated roles and protected data |
| Core service journey | 4–6 | Owner books, centre processes, owner retrieves invoice |
| Complete application | 7–10 | Administration, aftercare, payments and consistent UI |
| Release | 11–12 | Verified build, deployed application and recovery plan |
| College submission | 13 | Report, diagrams, presentation and viva material |

Checkboxes track development. Acceptance criteria describe what to verify in phase 11. Deployment checks follow in phase 12.

## Phase 0 · Existing work

- [x] Removed Apper dependencies and replaced the favicon.
- [x] Added the local workshop, role switcher, browser persistence and printable invoices.
- [x] Configured the Supabase client, initial seven-table migration, role policies and booking transition function. Auth endpoint responded. Anonymous database reads were denied.
- [x] Added login, signup, dashboard metrics, vehicle lists, booking filters, service history and invoice views to the workshop.

Earlier offline database and browser checks covered the core demo. The latest views and authenticated hosted journey still need verification. The original standalone owner preview is no longer mounted.

**Immediate security task** — Revoke the previously exposed secret key in Supabase if still active. Keep only the URL and publishable key in the frontend. Never commit .env.local.

## Phase 1 · Unified application and navigation

- [x] Reuse the original sidebar, header, mobile navigation, theme and page layouts around the connected views.
- [x] Replace the split entry flow in src/main.jsx with one route tree. Keep sample data and role switching exclusive to explicit demo mode.
- [x] Move shared reads and writes behind a common data interface. Map original field names to the actual Supabase schema. Show errors instead of falling back to sample records.

**Acceptance** — Each role uses the same application shell. Refreshing a connected page keeps its route and data source.

**Verification** — Build, database test and Edge demo journey passed. The connected login page loaded. Simulated Supabase responses covered session restore, route refresh, chart rendering, mobile navigation, theme changes and denied reads with retry. A real signed-in hosted session remains unverified.

## Phase 2 · Database and access control

- [x] Preserve the applied migration. Add versioned migrations, relationships, constraints, indexes and RLS policies for each new feature before its UI goes live.
- [x] Extend profiles, vehicles, centres and bookings. Plan technicians, service_types, service_slots and inspection_reports for phases 4–6.
- [x] Add invoice_items, payments, maintenance_schedules, notifications, support_tickets, reviews, documents and audit_logs with their owning phases.
- [x] Set up private Storage buckets and access policies. Validate writes on the server. Add least-privilege admin operations, rate limits and secret handling.

**Acceptance** — Owners see their own data, centre staff see assigned work, and admin writes require explicit permissions. Cross-account files remain private.

**Local verification** — Applied migration 002 over fixture data. PostgreSQL permissions, file policies with simulated Storage tables, booking flow, audit and rate checks passed. Production build passed.

- [ ] Apply migration 002 in hosted Supabase and verify authenticated access and private uploads before closing Phase 2.

## Phase 3 · Authentication and role routing

- [x] Connect the original sign-in and registration forms to Supabase Auth. Capture name and phone. Handle email confirmation, password recovery, password change, logout and expired sessions.
- [ ] Provision real test accounts in Supabase and verify each role after migration 003.
- [x] Route by trusted profile records. Add access-denied pages and account deactivation.
- [x] Keep role assignment out of self-service registration. Record administrative changes.

**Acceptance** — Each account opens its own dashboard. A direct URL cannot grant additional permissions.

**Verification** — Local PostgreSQL and simulated Edge tests passed. Apply migration 003, configure Auth redirects and verify email confirmation, recovery and role access on the hosted project before closing Phase 3.

## Phase 4 · Owner dashboard and vehicles

- [x] Connect vehicle details, add, edit, safe deletion, default selection and vehicle-specific history.
- [x] Add model, year, registration, VIN, purchase date, odometer, battery capacity and health, warranties, insurance, photos and RC documents.
- [x] Connect expenditure charts, service analytics, upcoming visits, recent activity, quick actions and alerts. Keep counts consistent with the selected vehicle.

**Acceptance** — A saved vehicle survives a new session. Changing vehicles updates all related cards and history. Linked records survive deletion attempts.

**Verification** — Local migration and Edge tests passed for editing, defaults, attachment handling, booking selection, dashboard filters and safe deletion. Hosted verification remains open.

- [ ] Apply 004 after 003 and verify private photo and RC access and cross-session vehicle persistence with real test accounts.

## Phase 5 · Booking and tracking

- [x] Implement the connected four-step wizard, centre details, appointment calendar, opening hours, slot capacity, issue description, photos and estimates.
- [x] Preserve duplicate prevention, approval, rejection and cancellation. Add atomic rescheduling, confirmation receipt and expected delivery time.
- [x] Add the visual timeline, vehicle receipt, inspection, diagnosis, repair approval, remarks, images and delivery confirmation. Keep status transitions consistent across UI and database.
- [x] Add Supabase Realtime with a refresh fallback. Keep polling until subscriptions are available.

**Acceptance** — Only one request wins the last slot. A failed reschedule retains the original appointment. Owners can follow centre updates.

**Local verification** — Database and browser checks passed for capacity, slot conflicts, reschedule rollback, approval, delivery and invoice integrity. Parallel clients and hosted services still need verification.

- [ ] Apply 005 after 004 and verify concurrent reservations, private photos and live updates with signed-in accounts.

## Phase 6 · Service centre and basic billing

- [x] Build the centre dashboard with daily appointments, pending jobs, active work, completed services, customer details and calendar.
- [x] Add technician management, availability, assignment, inspection reports, spare parts, estimate approval and quality checks.
- [x] Manage centre details, hours, capacity and pricing. Show centre revenue and reviews when available.
- [x] Keep completion, service history and invoice creation in one transaction. Support manual payment updates and printable receipts.

**Acceptance** — A centre can finish its own booking. A repeated completion never creates duplicate history or invoices.

**Local verification** — Database tests cover staff scope, assignment conflicts, inspection, item totals, duplicate completion and payment prevention. Edge checked team, pricing, service flow and print selection. PDF layout and hosted operations remain unverified.

- [ ] Apply 006 after 005, verify live owner and centre sessions, and review a saved PDF.

## Phase 7 · Administration

- [x] Add counts and trends for users, vehicles, centres, technicians, bookings and revenue. Include recent activity and exports.
- [x] Add user search, editing, blocking, role assignment and manager assignment. Manage centre creation, edits, activation and pricing.
- [x] Add booking and invoice oversight, complaints, system settings and an audit trail. Keep read-only access until protected write operations are ready.

**Acceptance** — Admin changes are attributable to a user and timestamp. Users cannot promote themselves.

**Local verification** — PostgreSQL checks passed for privileged writes, actor IDs and booking controls. Edge checked centre creation, account blocking, manager assignment, complaints, announcements, CSV data, audit history and mobile width.

- [ ] Apply 007 after 006 and verify admin, owner and centre sessions in hosted staging. Confirm CSV totals against the database.

## Phase 8 · Maintenance, notifications and customer support

- [x] Calculate next service and overdue work from local dates, mileage and completion. Add calendar reminders for battery, warranty and insurance with direct booking.
- [x] Generate alerts for booking decisions, stage changes, invoices and maintenance. Add unread counts, mark read, mark all, email preferences and private delivery queue.
- [x] Connect profile editing, avatar, address, phone, theme, notification preferences, default vehicle and account deletion requests.
- [x] Add FAQ, centre contact, tickets, admin replies, complaint status and post-service ratings.

**Acceptance** — A service event reaches the correct owner. A completed schedule clears its reminder. Support conversations stay private.

**Local verification** — Database and Edge checks passed for reminder completion, notification isolation, email opt-out, support, admin replies and owner reviews.

- [ ] Apply 008 after 007 and check hosted sessions. Configure email delivery and scheduled reminders. Account deletion currently requests review only.

## Phase 9 · Itemised invoices, payments and localization

- [x] Add invoice numbers, labour, parts, discounts, taxes, payment history, outstanding balances, receipts and multipage Unicode PDFs.
- [ ] Confirm market and currency before changing existing GBP records. For India, support INR, applicable GST, Indian registrations, phone numbers, addresses and sample vehicles.
- [ ] If online collection is required, add Razorpay and UPI, server-side payment verification, duplicate event handling, reconciliation and refunds.

**Acceptance** — Invoice totals match history and reports. A repeated payment callback cannot double-credit the account.

**Local verification** — Separate GBP and INR totals, inclusive tax and discounts, invoice numbers, two-page print rendering, simulated captured payments, duplicate prevention and full refunds passed. Existing records remain GBP. New centres can choose INR. The gateway is off by default and rejects live keys.

- [ ] Confirm currency and tax requirements, deploy migrations in sequence and verify hosted checkout, UPI availability and refund reconciliation in an isolated test project.

## Phase 10 · UI polish and reliability

- [x] Standardize responsive layouts, typography, dark mode, tables, search, server pagination, confirmations, skeletons, empty states, errors, toasts and 404 pages.
- [x] Improve keyboard access, mobile navigation, loading performance and icon bundle size. Handle failed requests and expired sessions gracefully.

**Acceptance** — Main tasks are usable on mobile and desktop. Large lists remain accessible beyond the first page.

**Local checks** - 16 automated tests and seven Edge scripts. Lists use ordered Supabase ranges and ten-row display pages. The client still loads all authorized ranges for search and totals. Hosted session expiry and large production datasets need verification.

## Phase 11 · Final testing and fixes

- [ ] Core rehearsal — sign up, confirm email, sign in, save a vehicle, book, approve, assign, complete, reload and retrieve the invoice. Cross-check admin totals.
- [ ] Run database and browser tests. Cover separate owners and centres, role changes, RLS, uploads, duplicate requests, slot races, rollback, invoice totals and refunds where enabled.
- [ ] Check maintenance dates, reminders, support, session expiry, failed requests, accessibility, mobile widths, cross-browser behaviour and performance.
- [x] Fix failures, rerun affected checks and create the final production build. Record outstanding limitations.

**Local verification (27 December 2026)** - 16 automated tests passed. Eight browser scripts passed on both Edge and Chrome after rerunning interrupted checks. The demo GBP 120 receipt matched the admin report after payment. Ten owner views passed horizontal overflow checks at 320, 390, 768 and 1280px. Fixed a missing vehicle reference in demo reminders. Production build passed.

**Still open** - Confirm email delivery and sign-in with test accounts in staging. Repeat the lifecycle across separate hosted accounts, verify private Storage and session refresh expiry, and race simultaneous requests for the last slot using independent database sessions. Local PostgreSQL 17 passed an overlapping two-owner race for one slot. Hosted markers 001-009 confirmed. All 19 core REST tables denied anonymous access, including portal_settings. Optional checkout and refunds (010-011) are disabled. All three role dashboard queries passed locally without those migrations. Both tested browsers use Chromium. Check a second engine and measure production performance before release.

**Release gate** — No unresolved access-control, data-loss, double-booking or billing defects in the release scope.

## Phase 12 · Deployment and recovery

- [x] Prepare Vercel build, SPA routes, headers, health check and [recovery procedure](DEPLOYMENT.md). Local production preview and isolated restore passed.
- [ ] Configure production variables, Auth redirect URLs, HTTPS, SPA routing, monitoring, backups and a rollback procedure.
- [ ] Apply migrations in staging, rehearse restoration, deploy the verified build and check the live owner and centre journey. Record the live URL and update README.

## Phase 13 · College submission

- [ ] Prepare synopsis, abstract, problem statement, objectives, requirements, SRS and future scope.
- [ ] Create ER diagram, data dictionary, architecture diagram, use cases and DFD levels 0–2 from the delivered system.
- [ ] Finish report, screenshots, presentation, viva questions, setup guide and demo script. Prepare a clean repository and include the deployment URL when available.
