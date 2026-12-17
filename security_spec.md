# Security Specification & Hardened Rules Audit

## 1. Data Invariants
1. Every document under `/workspaces/{workspaceId}/...` belongs to a valid existing `/workspaces/{workspaceId}` parent document, and `resource.data.workspaceId == workspaceId`.
2. Access to any workspace subcollection requires the caller to be authenticated with a verified email (`request.auth.token.email_verified == true`) and either be the workspace owner (`workspace.ownerId == request.auth.uid`), an active member in `/workspaces/{workspaceId}/members/{request.auth.uid}`, or a verified bootstrapped admin.
3. User profile documents `/users/{userId}` contain PII (`email`) and are strictly readable/writable only by `request.auth.uid == userId` or verified admin.
4. All `createdBy` / `editedBy` / `ownerId` fields must match `request.auth.uid` on creation and remain immutable on updates.
5. All `createdAt` / `updatedAt` timestamps must strictly equal `request.time`, and `createdAt` is immutable on update.
6. Every document ID path variable is validated via `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
7. Quotations with `status == 'converted'` cannot have pricing, items, or status altered by non-admins (terminal state locking).
8. Revision snapshots (`revisions` subcollections) are append-only immutable audit records (no client update/delete except admin).

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read/List**: `getDocs(/workspaces/ws_1/customers)` with `auth = null`.
2. **Unverified Email Spoof**: `create` on `/workspaces/ws_1/customers/c1` with `email = 's01279424716@gmail.com'` and `email_verified = false`.
3. **Cross-Workspace Horizontal Access**: User B reading `/workspaces/ws_userA/customers/c1` when User B is not a member of `ws_userA`.
4. **PII Leak Attempt**: User B calling `getDoc(/users/userA)` to read User A's email.
5. **Shadow / Ghost Field Injection**: `create` customer with extra field `isAdminOverride: true` (blocked by `hasOnly`).
6. **ID Poisoning**: `create` customer with `customerId = "a".repeat(200)` or `"bad/id$!"` (blocked by `isValidId`).
7. **Timestamp Forgery**: `create` quotation with `createdAt = new Date('2020-01-01')` instead of `request.time`.
8. **Identity Spoofing on Create**: `create` salesOrder with `createdBy = "other_uid"`.
9. **Immutability Breach on Update**: `update` customer changing `createdBy` or `workspaceId` or `createdAt`.
10. **Terminal State Bypass**: `update` quotation whose existing `status == 'converted'` attempting to change `totalAmount` or `status` back to `'draft'`.
11. **Unbounded Array / Type Poisoning**: `create` quotation with `items = ["not-a-map"]` or `items.length > 100`.
12. **Blanket Query Scraping**: `list` on `/workspaces/ws_1/salesOrders` by non-member or mismatched `workspaceId`.
