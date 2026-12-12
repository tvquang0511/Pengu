# Pengu Auth, RBAC & Commercialization Plan

> Status: **Planning**  
> Scope: Convert the current single-user StoryCanvas/Pengu application into a publicly available, multi-user web product with personal accounts, Free/Creator/Studio plans, and administrator access.  
> Product decisions in this document reflect the decisions confirmed in the planning conversation. Items marked **Open** require a product or operational decision before implementation.

## 1. Goals

- Let people register publicly and use Pengu with personal accounts.
- Keep each user's stories, comics, storyboard, images, workflows, and connected credentials private from other users.
- Provide three plan levels: Free, Creator, and Studio, billed monthly or yearly for paid plans.
- Enforce plan features, quotas, and resource ownership in the API, not only in the UI.
- Provide an admin role with the highest access, including the ability to inspect user stories through storyboard.
- Accept payments through payOS, settling to the owner's personal bank account, and grant access only after verified payment notification.
- Establish account recovery, operational controls, and a migration path from the existing single-user installation.

## 2. Confirmed product decisions

| Topic | Confirmed decision |
|---|---|
| Initial audience | Individuals; no teams or shared workspaces in the initial release. |
| Registration | Public self-service registration. The owner may create test accounts. |
| Free plan | May manually create, edit, and save story and storyboard text, copy prompts, paste JSON, and save images. Maximum **5 active story sets**. |
| Free limit behavior | At five active story sets, creating another is blocked. A user may delete an old story set to free a slot and create a new one. |
| Free plan AI | The current requested Free capability is manual work. **Open:** confirm that AI generation is unavailable on Free. |
| Paid plans | Two paid levels, Creator and Studio, each offered monthly and yearly. Exact price and quotas are not set yet. |
| Cancellation/expiry | A paid user keeps paid access through the end of the already paid period. |
| Payments | payOS, with settlement to a personal bank account. |
| Authentication | Email and password, email OTP verification, forgot-password and password-reset flows. Google OAuth is a later phase. |
| Admin | Highest system privilege; can view user stories that have reached storyboard. Admin actions should be auditable. |
| Anti-abuse | CAPTCHA and stronger registration controls are recorded as later considerations, not launch blockers. |
| Social publishing | Out of scope for this commercialization plan. |
| AI cost baseline | Not known; current API use is free/simulation. Establish metering and cost measurement before setting paid quotas/prices. |

## 3. Current project baseline

The repository is a pnpm monorepo with a NestJS API (`apps/api`), Next.js web application (`apps/web`), PostgreSQL and Prisma. Existing product modules include stories, comics, images, workflows, discovery, and publishing. The Prisma schema currently contains product entities such as `Story`, `Comic`, `ComicVersion`, `Panel`, `Asset`, `WorkflowRun`, and `GenerationJob`, but no account or owner model. Existing business queries therefore need a systematic ownership review before public registration.

Implementation should inspect the live schema, controllers, services, queues, storage service, environment configuration, and deployment setup rather than relying on older architecture documents. Relevant starting points:

- `apps/api/prisma/schema.prisma`
- `apps/api/src/modules/stories/`
- `apps/api/src/modules/comics/`
- `apps/api/src/modules/images/`
- `apps/api/src/modules/workflows/`
- `apps/api/src/modules/publish/` (social account ownership implications only; social publishing UI is out of scope)
- `apps/web/src/lib/api.ts` and `apps/web/src/lib/api/`
- `apps/web/src/app/` and `apps/web/src/features/`

## 4. Proposed product and entitlement model

### 4.1 Separate identity, administrator role, and subscription

Do not encode `FREE`, `CREATOR`, `STUDIO`, and `ADMIN` in one mutually exclusive role field. A user can be a paid subscriber and an administrator. Keep these concepts separate:

- **User/account:** identity and authentication state.
- **System role:** `USER` or `ADMIN` initially. Admin assignment is never user-selectable and never granted by payment.
- **Plan:** product catalog entry (`FREE`, `CREATOR`, `STUDIO`) with feature and quota definitions.
- **Subscription:** current/past paid entitlement, billing interval, dates, status, and payment references.
- **Usage ledger/counters:** consumed units and resource counts within the relevant period.
- **Entitlements:** effective feature/limit decisions derived server-side from role, plan, subscription status, and usage.

The Free plan can be represented as the default effective plan without requiring a paid subscription row. Store plan definitions in database or centrally managed configuration, but keep the effective authorization policy in backend code with explicit tests/review.

### 4.2 Initial plan matrix

Exact numeric quotas and prices are intentionally left blank until cost measurement is available.

| Capability | Free | Creator | Studio |
|---|---:|---:|---:|
| Manually create/edit story and storyboard | Yes | Yes | Yes |
| Save textual story/storyboard content | Yes | Yes | Yes |
| Copy prompts / paste JSON | Yes | Yes | Yes |
| Save images in Pengu | Yes | Yes | Yes |
| Maximum active story sets | 5 | To define | To define |
| AI story/script/storyboard generation | **Open: proposed no** | Included within quota | Higher quota |
| AI image generation | **Open: proposed no** | Included within quota | Higher quota |
| Export / advanced workflow / priority processing | Basic policy to define | Included features to define | Higher/advanced allowance |
| Billing interval | Free | Monthly or yearly | Monthly or yearly |

Plan capabilities should be defined as named entitlements, for example `story.create`, `story.active_limit`, `image.storage`, `ai.story.generate`, `ai.image.generate`, `export.create`, `workflow.concurrent_limit`, and `storage.bytes_limit`. Avoid scattered plan-name checks throughout controllers.

### 4.3 Define “story set” for quota purposes

For the Free limit, define one story set as the root `Story` and its owned descendants (characters, comics, versions, panels, workflow records, generated images/assets, and exports). Count active root stories, not every child record. A story in the recycle bin should still count until permanently deleted, unless the product chooses immediate deletion.

Deletion frees a slot. Recommended safe deletion lifecycle:

1. User requests deletion and receives a clear confirmation describing affected content.
2. The story set is soft-deleted first and becomes inaccessible in normal product APIs.
3. A retention period is configurable; after it elapses, a background job purges database descendants and associated stored image files.
4. The active-story count excludes deleted sets only if deletion is considered final immediately; otherwise disclose that the slot returns after deletion is confirmed. **Open:** choose immediate removal or a recycle-bin period and how that interacts with the five-story limit.

This avoids orphaned assets and makes recovery possible, while preserving the confirmed ability to delete an old story and create another.

## 5. Architecture and data model plan

### 5.1 Identity and account data

Add Prisma models along these lines (final field names and provider design to be confirmed during implementation):

- `User`: UUID, normalized unique email, optional display name, password hash, system role, status (`PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DELETION_PENDING`), email verification time, timestamps.
- `EmailOtpChallenge`: user/email, purpose (`VERIFY_EMAIL`, `RESET_PASSWORD`), hashed OTP or equivalent protected representation, expiry, attempt count, consumed time, resend throttling metadata.
- `AuthSession` or refresh-token record: hashed opaque token, user, expiry, revocation time, device/session metadata. Never persist a bearer token in plaintext.
- Optional `OAuthAccount` in the Google OAuth phase, keyed by provider and provider subject; do not couple Google identity to email alone.
- `AuditLog`: actor, action, target type/id, timestamp, request metadata, and minimal before/after data where appropriate. Avoid storing passwords, OTPs, access tokens, or image bytes in audit records.

Authentication implementation should choose a secure browser session design (prefer HttpOnly, Secure, SameSite cookies for browser auth) and establish CSRF protections appropriate to the API deployment topology. Hash passwords with a modern password hashing algorithm and calibrated parameters. OTPs must expire, be single-use, have a small attempt limit, be rate-limited for send and verify operations, and never be logged.

### 5.2 Ownership and multi-user data isolation

Add an owner relation to user-created root entities and sensitive account resources. At minimum review and assign ownership for:

- `Story` and all story descendants.
- `Comic`, `ComicVersion`, `Panel`, characters and references.
- `Asset`, including images, exports, and all object-storage keys.
- `WorkflowRun`, `GenerationJob`, and queued task payloads.
- User-managed discovery sources/candidates if those become user-facing.
- Social account records and credentials, even though publishing features are outside this scope.

Shared system catalog records, such as default art styles, should remain global and be distinguishable from user-created records. User-created styles must have an owner if the product permits them.

Authorization must scope database lookups by both resource ID and owner ID (or use a verified parent relation). Do not load by ID and rely on the frontend to hide foreign records. Apply the same rule to nested endpoints, downloads, image serving, export, workflow polling/cancellation, and websocket/events if present. Background jobs must carry a trusted owner identifier and enforce plan/quota rules at enqueue time and at execution where retries could otherwise bypass policy.

### 5.3 Storage isolation and Free image storage

Free is allowed to save images, so image storage is a billable/abusable resource and must be quota-controlled. Store assets in private object storage; authorize every access through the API or short-lived signed URLs after checking owner and plan. Use unguessable object keys that do not reveal user email or sequential IDs. Track bytes, dimensions, MIME type, ownership, and deletion state. Enforce upload size/type limits and safe image processing.

All plans need a storage limit, even if Free's allowance is generous enough for initial onboarding. Paid plans can have higher allowances. Image generation quota and image storage quota are separate entitlements: a user may upload/save images without consuming generation units, subject to storage caps.

## 6. Authentication flows

### 6.1 Registration and email OTP verification

1. User submits email and password.
2. API normalizes email, applies rate limits, creates a pending account, and sends a short-lived OTP via a transactional email provider.
3. User submits OTP; API verifies expiry, attempt count and single-use state, then activates the account.
4. API establishes the authenticated session and routes the user to onboarding.

Define OTP length/format, expiry, resend cooldown, maximum attempts and account-enumeration behavior before implementation. Responses for registration and password recovery should avoid revealing whether an email is registered. Add email-provider configuration and delivery monitoring to deployment requirements.

### 6.2 Login, logout and sessions

- Email/password login with generic failure responses and per-IP/per-account rate limits.
- Rotate/revoke sessions on password change and security-sensitive account changes.
- Support current-session logout and revoke-all-sessions.
- Consider a persistent “remember me” session only after expiry policy is decided.
- Admin accounts should use stronger session policy and, ideally, MFA before broad commercial launch.

### 6.3 Forgot and reset password

1. User requests a reset using email; return a generic response.
2. Send a distinct purpose-bound OTP or one-time reset credential.
3. Verify OTP with expiry and attempt limits; allow password reset once.
4. Revoke existing sessions after successful reset and notify the account email.

Do not reuse email-verification OTPs for password reset. Do not place password-reset secrets in URLs or logs.

### 6.4 Google OAuth later

Design an extensible identity model now, but do not make Google OAuth a launch dependency. A later phase should add OAuth state/nonce validation, callback URI allowlists, account-linking UX, and explicit handling for an existing email/password account with the same email.

## 7. RBAC and authorization policy

### 7.1 Initial roles

- `USER`: access only to owned data and operations allowed by their effective plan.
- `ADMIN`: highest operational privilege. Can inspect and manage accounts and subscriptions, and view user stories through storyboard as confirmed.

Admin is a system role, not a paid tier. Only a controlled bootstrap/administrative procedure may grant it. Prevent the last active admin from accidentally removing their own privilege or suspending all admins.

### 7.2 Enforcement layers

Implement consistent NestJS guards/policies and service-level ownership checks:

1. Authentication guard establishes a trusted principal.
2. Role/policy guard checks system-level capabilities.
3. Ownership policy validates the target resource.
4. Entitlement/quota service evaluates plan capability and remaining usage.
5. Service performs the action and records usage/audit events transactionally where practical.

Use explicit policies such as `story.read.own`, `story.update.own`, `story.delete.own`, `story.read.any`, `account.manage`, `subscription.manage`, `usage.inspect`, and `admin.audit.read`. Admin story inspection should be logged with target user/story and reason where feasible. Admin access to passwords, OTPs, or raw session tokens is never allowed.

## 8. Subscription and payOS plan

### 8.1 Payment lifecycle

Use the payOS payment-request flow to create an order/payment link for the selected plan and period. Associate a unique order code with a locally stored pending payment record and the purchasing user. On browser return, show pending/success UI only; **do not grant entitlement based solely on return URL**. Grant/extend subscription only after verifying the signed payOS webhook, checking amount/currency/order/user mapping, and applying the event idempotently.

Persist provider identifiers, order code, amount, currency, plan, period, payment state, timestamps, webhook event identity or deduplication key, and reconciliation state. Never trust the client to set plan or price. Keep payOS credentials server-side. Add reconciliation/admin visibility for delayed or disputed notifications.

Official payOS documentation describes creating payment links and receiving payment outcomes through a merchant webhook; webhook signatures must be verified. payOS documents account verification for personal/household-business users, including identity verification. See [payOS API](https://payos.vn/docs/api/), [payOS getting started](https://payos.vn/docs/), and [organization verification](https://payos.vn/docs/huong-dan-su-dung/xac-thuc-to-chuc/).

### 8.2 Billing intervals and expiry

- Support monthly and yearly offers for Creator and Studio.
- Store the subscription period start/end and current state (`ACTIVE`, `CANCEL_AT_PERIOD_END`, `EXPIRED`, `PAST_DUE` or equivalent).
- On cancellation, keep paid entitlements until the paid-through timestamp.
- On expiry without renewal, fall back to Free entitlements while preserving user content.
- Define downgrade behavior for over-limit stories/storage: preserve content, block new creation/uploads/generation until under limit; never silently delete user work.
- Initial plan assumes payment for each renewal period is initiated by the user. **Open:** confirm no automatic recurring charge is required for launch.

### 8.3 Price and quota discovery

Before publishing prices:

1. Instrument AI provider, model, task type, input/output units, latency, result, and estimated/actual cost per job.
2. Record image storage bytes and storage duration, generation retries, and failed-task cost.
3. Run realistic sample workflows with the intended commercial providers (not only free simulation endpoints).
4. Estimate cost per active user and per completed comic, including storage, database, queue, email, and payment fees.
5. Set monthly plan quotas and annual discount only after choosing target margin and acceptable loss limits.

Avoid relying solely on a monthly counter that can be bypassed through retries. Use an idempotent usage ledger keyed to workflow/job and charge/restore units according to explicit success/failure policy.

## 9. Admin and operations console

Initial admin functions:

- Search/view accounts, verification and status.
- View current plan, subscription history, payment state, and usage.
- Suspend/reactivate accounts and revoke sessions.
- View user stories through storyboard, with audit record.
- Grant/revoke admin role through a protected operation.
- Correct subscription/entitlement state with an audit reason; payment correction must not erase transaction history.
- Review quota/cost and failed workflow information for support.

Admin access should be restricted to a separate route/navigation area and protected at the API. Require confirmation for destructive or privilege-changing actions. Do not expose secret provider credentials or password hashes in admin APIs.

## 10. Frontend work

### Public/auth pages

- Registration, OTP verification, login, forgot password, reset password.
- Terms/privacy links and account deletion/request page as legal/product requirements are finalized.
- Clear email delivery, invalid/expired OTP, resend cooldown, and generic recovery feedback.

### Signed-in product

- Account/profile and session controls.
- Plan and usage page showing active story count against Free's 5-story cap, image-storage use, and paid usage when applicable.
- Upgrade and checkout flow; payment return status is reconciled with server subscription state.
- Clear upgrade prompts when an entitlement or quota is reached.
- Delete story confirmation and, if implemented, recycle-bin/restore UI.

### Admin

- Admin-only account, subscription, usage and story inspection surfaces.
- Show that an admin story inspection is an audited support action.

Follow `apps/web/AGENTS.md` design tokens and shared editorial primitives when implementing UI. Place API calls and types in the existing API/type locations.

## 11. Migration and rollout

1. Inventory the current production/local database and identify all existing ownerless product data.
2. Decide the bootstrap owner account. Attach existing personal data to that account during a migration; preserve global seed/catalog data as global.
3. Add nullable ownership columns/tables, backfill existing rows, verify no unowned private data remains, then enforce non-null constraints where appropriate.
4. Deploy schema and API changes in an order that avoids old workers creating ownerless rows. Drain/restart workers during the transition if needed.
5. Create the initial admin using a one-time secure bootstrap procedure; do not ship a default password or public admin-registration path.
6. Enable public registration only after ownership enforcement has been audited across all API and background processing paths.
7. Initially keep paid entitlements in configuration/test mode while measuring real AI costs; activate payOS production checkout after merchant setup and webhook reconciliation are verified.
8. Launch public Free accounts with the five-active-story cap and storage quota. Open paid checkout when price/quota and provider costs are ready.

## 12. Phased implementation plan

### Phase 0 — Product and cost specification

- Confirm Free AI policy, definition of a story set, image storage allowance, deletion retention semantics, and limits for Creator/Studio.
- Decide email delivery provider, session lifetime, OTP expiry/resend/attempt policy, and account deletion policy.
- Confirm payOS initial model is pay-per-period manual checkout (no automatic recurring debit) and verify production merchant onboarding.
- Add cost/usage measurement for AI and image storage using current simulation mode; distinguish simulated/free calls from billable production calls.
- Write entitlement matrix and plan price/quota worksheet.

**Exit criteria:** Approved entitlement table and data lifecycle; known operating assumptions; cost telemetry captures required inputs even before production API spend.

### Phase 1 — Identity and sessions

- Add user/auth/OTP/session schema and migration.
- Implement registration, email verification, login, logout, session revocation, forgot/reset password.
- Configure transactional email and secret management.
- Add auth DTO validation, security headers, throttling, and API documentation.
- Add web auth screens and account navigation.

**Exit criteria:** User can register, verify, authenticate, recover a password, and revoke sessions; secrets are not exposed in browser or logs.

### Phase 2 — Ownership and isolation

- Add owner relations and backfill current data to bootstrap owner.
- Refactor all story/comic/image/workflow queries to scope by owner.
- Carry owner identity into BullMQ jobs and verify worker reads/writes are scoped.
- Protect storage and asset download routes with ownership checks.
- Implement story-set deletion and cleanup lifecycle; ensure deleting a set releases a Free slot according to the selected policy.
- Keep global catalogs explicit and user-created data owned.

**Exit criteria:** No user-facing API, storage route, or worker path can access another user's data absent an explicit admin policy; existing owner data remains intact.

### Phase 3 — RBAC, plans and quotas

- Add system role and secure admin bootstrap.
- Implement centralized authorization/entitlement service and guards.
- Enforce Free's five active story-set maximum on the backend in a transaction-safe way.
- Enforce storage size/count caps and image upload rules.
- Enforce paid feature/usage quotas before enqueue and with idempotent accounting after execution.
- Add audit log for admin and security-sensitive operations.
- Add account, plan, usage, upgrade-required, and deletion UI.

**Exit criteria:** API behavior follows the approved plan matrix; concurrent requests cannot create more than the allowed active story sets or exceed a quota due to race conditions.

### Phase 4 — payOS payments and subscriptions

- Add plan catalog prices/intervals and pending payment records.
- Create checkout/payment links server-side with server-controlled amount and order mapping.
- Implement webhook signature validation, idempotency, event persistence, amount checks, and subscription activation/extension.
- Implement paid-through cancellation and expiry-to-Free behavior.
- Add payment history/status UI and admin reconciliation view.
- Test with payOS sandbox/test configuration and then verify production webhook before enabling live checkout.

**Exit criteria:** A verified successful payment grants exactly the chosen plan/period once; duplicate, invalid, delayed, or mismatched webhooks do not grant duplicate or incorrect access.

### Phase 5 — Public launch readiness

- Add monitoring/alerts for auth, OTP delivery, webhook failures, queue failures, storage, and AI costs.
- Verify backup/restore and account/content deletion handling.
- Add service terms/privacy/refund/support content appropriate to commercial operation.
- Add abuse controls (CAPTCHA, progressive throttling, suspicious usage alerts) when launch signals justify them; not a prerequisite to initial registration per current decision.
- Prepare test accounts and a production smoke-check checklist.
- Launch public registration; enable paid checkout after operational and pricing criteria pass.

**Exit criteria:** Public accounts can be supported, user data is isolated, account recovery works, payments reconcile, and operational owners know how to respond to incidents.

### Later phase — Google OAuth and collaboration

- Add Google OAuth account linking after email/password flows are stable.
- Add organizations/workspaces only if product demand requires collaboration; model workspace membership and roles separately from current personal ownership rather than retrofitting ad hoc sharing.

## 13. Security, privacy, and reliability requirements

- Enforce TLS in production; secrets stored only in deployment secret management.
- Hash passwords and OTPs/reset credentials; protect sessions against theft and CSRF.
- Rate-limit registration, login, OTP send/verify, reset, upload, generation, and checkout creation.
- Avoid account enumeration in public auth responses.
- Verify payOS signatures and validate amount/order/currency against local pending records.
- Make webhooks and job consumption idempotent.
- Apply owner filters to database and object storage operations; test IDOR cases.
- Audit admin access to user content, privilege changes, account suspension, and manual subscription corrections.
- Preserve user content on plan downgrade; block new over-limit actions with clear recovery guidance.
- Establish retention, account export/deletion, and backup deletion behavior before full commercial launch.
- Keep admin secrets, social tokens, provider keys, OTPs, and password data out of logs and client payloads.

## 14. Acceptance checklist

### Accounts

- [ ] User can register with email/password and must verify email by OTP.
- [ ] OTP expiry, resend throttling, attempt limits, and single-use behavior are enforced.
- [ ] User can log in/out, request password reset, reset password, and revoke prior sessions.
- [ ] Public auth responses do not reveal whether a given email is registered.

### Isolation and data

- [ ] Every user-owned story, storyboard, image, export, and workflow is scoped to its owner.
- [ ] A user cannot read or mutate another user's resource by guessing its ID or URL.
- [ ] Background jobs and private image links preserve the same ownership boundary.
- [ ] Existing data is backfilled to the bootstrap account; no private records are accidentally public.

### Free and paid plans

- [ ] Free can save manually authored story/storyboard content and images.
- [ ] Free can hold no more than five active story sets.
- [ ] Deleting a story set allows creation of a replacement according to the chosen deletion policy.
- [ ] Storage limits are enforced for Free and paid users.
- [ ] Paid feature and usage limits are enforced server-side and are race-safe/idempotent.
- [ ] Downgrade preserves existing content and prevents only disallowed new usage.

### Admin

- [ ] Only provisioned admins receive admin capabilities.
- [ ] Admin can inspect story/storyboard as authorized; inspection is auditable.
- [ ] Admin APIs do not expose password hashes, OTPs, session secrets, or provider keys.

### Payments

- [ ] Checkout amounts are determined server-side from the selected plan/interval.
- [ ] Only a valid, matching, verified payOS webhook activates or extends a subscription.
- [ ] Duplicate webhooks do not grant duplicate time or entitlements.
- [ ] Cancellation preserves access through the paid-through date.
- [ ] Expiry returns the user to Free without deleting their stories or images.

## 15. Open decisions before implementation

1. Does Free have **zero AI generation**, or a small trial allowance? The current plan assumes zero because Free is intended for manual operations.
2. What exactly is a “story set” in user-facing wording, and does a story in recycle-bin retention occupy one of the five slots?
3. Should deletion be immediate (slot returns immediately, with no restore) or soft-delete with a retention window? If soft-delete, should the slot return immediately?
4. What is the Free image storage allowance and file-size/type limit?
5. What are Creator/Studio's AI, storage, active-story, concurrency, and export quotas after cost analysis?
6. What are monthly/yearly prices and yearly discount after provider and infrastructure costs are known?
7. Which transactional email service will send OTP and password-reset messages?
8. Confirm payOS billing is an explicit payment by the user each month/year, not automatic recurring debit; set renewal reminders and grace behavior.
9. How long do login sessions last, and should admin accounts require MFA before launch?
10. What are retention duration, account deletion, and refund/support policies?

## 16. Recommended execution order

The safest dependency sequence is:

```text
Product/plan definitions
        ↓
User identity + email OTP + sessions
        ↓
Data ownership + migration + private storage
        ↓
RBAC + entitlements + Free limit + usage measurement
        ↓
Admin console + audit trail
        ↓
Cost-based plan quotas/prices
        ↓
payOS checkout + verified webhooks + subscriptions
        ↓
Public launch operations and support
        ↓
Google OAuth (later)
```

Do not enable open registration against the current ownerless API. Public registration should open after the ownership/migration phase has been deployed and all user-data paths are scoped.
