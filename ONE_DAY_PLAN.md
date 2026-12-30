# SmartEV | One-day delivery plan

**Target by hour 10** — On one laptop, an owner books a slot, a service centre completes the job, and the owner opens the saved invoice after a reload. An admin can review the same booking.

**Starting point** — The independent React portal already has owner screens, sample records, a booking form, tracking and PDF export. Edits currently reset on reload. The tasks below are planned work.

**Assumptions** — One developer, 10 focused hours, a ready Supabase development project with sample data. Reuse the existing UI and service interface. Use dedicated test accounts and synthetic records. The 10-hour target is a stretch estimate. Prioritise one working booking journey and database access controls.

## Implementation status

- [x] Local /workshop demo with browser persistence, owner booking, staff queue, stage timeline, admin totals and printable billing. Edge flow tested at desktop and mobile width.
- [x] Supabase client, auth forms, migration, database permissions and transactional billing. Offline PostgreSQL tests passed.
- [ ] Connect a hosted project, apply the migration, assign test roles and verify real sessions. See README.md.
- [ ] Port remaining owner preview screens. The original / preview and /workshop have separate records in local mode.

The schedule below is the original time budget. Hosted milestones remain unverified.

## Schedule

| Elapsed time | Work | Check before moving on |
| --- | --- | --- |
| 00:00–00:45 | Baseline and bug fixes | Build passes. Selected vehicle and overdue counts agree. |
| 00:45–02:00 | Supabase schema and client | A saved vehicle survives reload. A second signed-in browser sees the same record. |
| 02:00–03:00 | Supabase Auth and RLS | Owner, centre and admin each open the right screen. |
| 03:00–04:30 | Booking and slots | A pending booking appears in the centre queue. |
| 04:30–06:00 | Centre workflow | An approved job reaches Completed and the owner sees its timeline. |
| 06:00–07:00 | Service history and billing | One completed job produces one invoice and history entry. |
| 07:00–07:45 | Admin overview | Counts and booking rows match the same saved data. |
| 07:45–09:00 | End-to-end testing | Rehearse the script below on a clean browser profile. |
| 09:00–10:00 | Fixes and handoff | Production build opens locally. README and demo data are ready. |

## Implementation checklist

### 1 · Establish a reliable baseline
- [ ] Run npm.cmd run build. In Overview.jsx and MaintenanceSchedule.jsx use the same vehicle filter and local date rule for overdue items.
- [ ] Check all three unfinished sample schedules against 26 December 2026. Exclude completed and due-today items.

### 2 · Connect Supabase PostgreSQL
- [ ] Configure @supabase/supabase-js using VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Keep secret and service-role keys out of the frontend. Exclude .env from version control.
- [ ] Write migrations and seed fixtures for profiles, centre membership, vehicles, centres, bookings, stage updates, service records and invoices. Enable Row Level Security (RLS) before exposing tables. Replace local predicates with Supabase queries for the core journey. Remove the reload warning only after persistence passes.

### 3 · Connect three test accounts
- [ ] Use Supabase Auth for sign-in, session restore and logout. Provision owner, centre staff and read-only admin test accounts. Assign permissions through trusted database records.
- [ ] Test RLS with separate sessions. Owners see their own records and cannot approve jobs or change roles. Staff can process only their assigned centre. Admin can read reports but cannot edit bookings.

### 4 · Make a booking
- [ ] Reuse BookService.jsx. Offer fixed future slots for the demo centre. Reject a second active booking for the same centre and slot across browsers using a database constraint on active centre and slot combinations.
- [ ] Save a reference, vehicle, centre, time and Pending Approval status. Show pending requests in tracking. Release the slot on rejection or cancellation.

### 5 · Process the job
- [ ] Build one centre queue with approve, reject, technician name and next-stage controls. Persist timestamps and update the existing owner timeline.
- [ ] Follow Pending Approval → Confirmed → In Progress → Quality Check → Ready for Pickup → Completed. Validate transitions in a database function. Write completion, invoice and history in one transaction with unique booking references.

### 6 · Close the job and review it
- [ ] Reuse the invoice PDF and history screens. Save one invoice and service record per booking ID. Use the existing currency and a manual payment status.
- [ ] Add a read-only admin view with booking totals by status, centre and invoice amount. Derive totals from saved records.

## Deadline rules

- **Hour 4½** — If booking is behind, use one seeded vehicle, centre and slot. Keep the real create-and-save action.
- **Hour 6** — If completion is behind, drop technician editing and the separate admin screen first. Show the admin summary above the queue if time permits.
- **Hour 7¾** — Freeze features. Protect the final 2¼ hours for verification, fixes and packaging. Record unfinished items in README.

## Final rehearsal

1. Seed an isolated Supabase test dataset and book a future slot as the owner. Record the reference and reload.
2. Try the same slot again. Confirm the duplicate is blocked. Reject a separate request and verify its slot reopens.
3. Switch to the centre, find the original reference and progress through every stage. Verify another centre's records stay out of the queue.
4. Complete the job twice. Confirm one history record and one invoice. Compare the displayed amount with the downloaded PDF.
5. Switch back to the owner, reload and open the timeline and invoice. Compare the admin totals if available.
6. Run npm.cmd run build and npm.cmd run preview. Sign in on the preview URL and verify the original booking loads from Supabase. Check a narrow mobile viewport and document startup, test fixtures and limitations.

## After the demo

Before public deployment, extend Supabase integration to remaining screens, verify all RLS policies, add private Supabase Storage for uploads, automate tests and check backups and monitoring. Then add rescheduling, full admin management, payments, reminders and market-specific billing.
