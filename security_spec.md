# Security Specification — Skip The Shop L.L.C. (Customer + Owner & Dispatch Portal)

## 1. Data & Authorization Invariants
1. **PII Isolation (`/appointments/{appointmentId}`)**: Appointments contain customer PII (`customerName`, `phone`, `email`, `address`). `get` and `list` are strictly restricted to `resource.data.customerUid == request.auth.uid` or `isAdmin()`.
2. **Multi-Admin RBAC (`/adminEmails/{emailId}`)**: Bootstrapped from the primary verified Google owner (`marleygaubain@gmail.com` with `email_verified == true`), plus verified co-owner/staff Google emails stored in `/adminEmails/{emailId}` (mutable only by `isAdmin()`; non-admins can only `get` their own verified email document to check portal eligibility and cannot `list`).
3. **Deposit Integrity & Slot-Lock Protection**:
   - Customers creating `/appointments/{appointmentId}` must initialize `status == 'Estimate Requested'`, `depositRequired == false`, `depositAmount == 0`, `depositStatus == 'not_required'`, `depositPaidAmount == 0`, `depositPaidAt == null`, `depositPaymentMethod == ''`, `stripeCheckoutSessionId == ''`, `stripePaymentIntentId == ''`, `customerPaymentReference == ''`, `finalPaymentStatus == 'unpaid'`, `finalPaymentMethod == ''`.
   - Customers can **never** set `depositStatus` to `'paid'` or `'waived'`, mutate `depositPaidAmount`, or transition `Quoted -> Confirmed` when `depositRequired == true && depositAmount > 0 && !(depositStatus in ['paid', 'waived'])`. Paid Stripe Checkout deposits are confirmed server-side via `firebase-admin` (`/api/stripe-verify` and `/api/stripe-webhook`), or manually verified by `isAdmin()`.
   - When optional P2P handles (`venmo`, `zelle`, `cashapp`) are enabled, the owning customer on a `'Quoted'` booking may submit `depositStatus == 'pending_verification'` with `customerPaymentReference`, keeping `status == 'Quoted'` until `isAdmin()` verifies receipt.
4. **Non-Hijackable Schedule Locks (`/bookedSlots/{slotId}`)**:
   - Public non-PII availability locks (`date`, `timeFrame`, `appointmentId`, `status`, `updatedAt`) with bounded public `list` (`request.query.limit <= 250`).
   - `slotId` must equal `date + '_' + timeFrame.replace(':00 ', '-00-')`.
   - Customer slot locks require `existsAfter`/`getAfter` proving the target appointment is owned by `request.auth.uid`, is in `['Confirmed', 'En Route', 'Completed']`, and matches `date` and `timeFrame`. On `update`, non-admins cannot overwrite an existing slot owned by `'OWNER_BLOCK'` or another `appointmentId`.
5. **Zero Unauthenticated Writes**:
   - Every `create`, `update`, and `delete` across `/appointments`, `/bookedSlots`, `/loyaltyMembers`, `/loyaltyMembers/{id}/garage`, `/referralCodes`, `/siteSettings`, `/adminEmails`, `/websiteReviews` (`authorUid == request.auth.uid`), `/contactMessages` (`senderUid == request.auth.uid`), and `/deactivatedAccounts` requires `request.auth != null` and strict `isValidX` schema + size validation.
