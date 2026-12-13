# Security Specification — Skip The Shop L.L.C. (Customer + Owner & Dispatch Portal)

## 1. Data Invariants
1. **PII Isolation (`/appointments/{appointmentId}`)**: Appointments contain customer PII (`customerName`, `phone`, `email`, `address`). `get` and `list` are strictly restricted to `existing().customerUid == request.auth.uid` (verified user) or `isAdmin()` (verified bootstrapped owner `marleygaubain@gmail.com` or verified `/admins/{uid}` member).
2. **Tiered Appointment Creation**:
   - Customers can only create `status == 'Estimate Requested'`, flat `$35` or `$50` labor matching `packageType`, `distanceFromBaseMiles <= 25`, null quote fields, `customerUid == request.auth.uid`, and server timestamps (`request.time`).
   - Verified Owners (`isAdmin()`) can create phone/walk-up bookings with initial status `'Estimate Requested'`, `'Quoted'`, or `'Confirmed'`, optional parts/total quotes, and server timestamps.
3. **Action-Based Updates & Terminal State Locking**:
   - Customers cannot edit terminal appointments (`Completed`, `Cancelled`), cannot self-quote, and can only perform whitelisted transitions (`Quoted -> Confirmed`, `Quoted -> Quote Declined`, reschedule `date`/`timeFrame`, or `Cancelled`).
   - Verified Owners (`isAdmin()`) can send/update quotes (`laborPrice`, `partsQuote`, `totalQuote`, `mechanicNote`, `quoteUpdatedAt`), update `status`, reschedule `date`/`timeFrame`, and delete records.
4. **Public Non-PII Schedule Locks (`/bookedSlots/{slotId}`)**:
   - Readable publicly (`get`, `list`) with zero PII so customer booking calendars hide confirmed and owner-blocked hours.
   - Confirmed/En Route/Completed locks require an atomic `existsAfter`/`getAfter` verifying the referenced appointment is active and owned by the caller (or `isAdmin()`).
   - Owner-blocked hours (`status == 'Blocked'`, `appointmentId == 'OWNER_BLOCK'`) can ONLY be created, updated, or deleted by `isAdmin()`.
5. **Public Site Branding (`/siteSettings/{settingId}`)**:
   - Single-document `get` (`branding`) is publicly readable for live hero banner, logo, and headline sync (zero PII). `list` is explicitly denied (`false`).
   - Only `isAdmin()` can write `siteSettings/branding` with strict size bounds (`logoDataUrl <= 200000`, `bannerDataUrl <= 400000`, `heroHeadline <= 110`, `heroSubheadline <= 180`, `updatedAt == request.time`).

## 2. The "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Appointment Read**: `GET /appointments/appt_1` with `auth == null`.
2. **Cross-Customer PII Read**: Customer B (`uid: cust_b`) attempts `GET /appointments/appt_a` owned by `cust_a`.
3. **Blanket Appointment List**: Non-admin customer queries `/appointments` without `where('customerUid', '==', uid)`.
4. **Email Spoofing Admin Bypass**: Attacker with `email: 'marleygaubain@gmail.com'` and `email_verified: false` attempts admin read/write.
5. **Shadow Field Injection**: Customer creates `/appointments/appt_2` containing extra ghost field `isAdmin: true`.
6. **Customer Self-Quoting**: Customer creates or updates an appointment setting `totalQuote: 1` or `laborPrice: 0`.
7. **Terminal State Resurrection**: Customer attempts to change a `Completed` or `Cancelled` appointment back to `Confirmed`.
8. **Invalid Path ID Poisoning**: Request with oversized or special-character document ID (`../admins/x` or 200-char string).
9. **Client Timestamp Forgery**: Create/update passing `createdAt` or `updatedAt` != `request.time`.
10. **Non-Admin Manual Slot Blocking**: Regular customer attempts to create `/bookedSlots/2026-12-14_9-00-AM` with `status: 'Blocked', appointmentId: 'OWNER_BLOCK'`.
11. **Non-Admin Branding Defacement**: Regular customer attempts to overwrite `/siteSettings/branding` with malicious `heroHeadline` or oversized `bannerDataUrl`.
12. **SiteSettings Collection Scraping / Arbitrary Doc Creation**: `LIST /siteSettings` or `CREATE /siteSettings/otherDoc` even with valid branding fields.
