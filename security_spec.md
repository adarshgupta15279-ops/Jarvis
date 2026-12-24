# Jarvis Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unlisted path denies all reads and writes.
2. **PII Isolation**: Customer `phone` and `utr` live strictly in `/orders/{orderId}`, readable only by verified admins (`isAdmin()`). Customers listen solely to `/orderStatus/{orderId}` (no PII, unguessable 24-hex-char random ID, no `list` access).
3. **Unique UTR Guarantee**: Creating `/orders/{orderId}` requires atomically creating `/utrs/{utr}` and `/orderStatus/{orderId}` in the same batch (`!exists(/utrs/{utr})` + `existsAfter` + `getAfter`).
4. **Immutable Order Economics**: Once created, `id`, `plan`, `amount`, `utr`, and `createdAt` cannot be modified. Public callers can only create orders with `status: 'pending'`, `code: ''`, `note: ''`, `sheetSynced: false`.
5. **Admin Verification**: `isAdmin()` requires `request.auth != null` AND either a verified bootstrapped owner email (`adarshgupta15279@gmail.com` with `email_verified == true`) OR a UID present in `/admins/{uid}`.
6. **Secret Protection**: `/config/settings` (APK URL, Sheet ID) and `/codes/{codeId}` (unused activation codes) are strictly admin-only.

## 2. "Dirty Dozen" Attack Payloads
1. **Fake Approved Order**: `POST /orders/{id}` with `{ status: "approved", code: "FREE-CODE" }` -> DENIED.
2. **Shadow Field Injection**: `POST /orders/{id}` with extra field `{ isAdmin: true }` -> DENIED.
3. **Tampered Price**: `POST /orders/{id}` with `{ plan: "perm", amount: 1 }` -> DENIED.
4. **Duplicate UTR Replay**: `POST /orders/{id2}` reusing existing `utr` -> DENIED (`!exists(/utrs/{utr})`).
5. **Orphan Order Without Lock**: `POST /orders/{id}` without creating `/utrs/{utr}` in batch -> DENIED (`existsAfter`).
6. **Orphan Order Without Status**: `POST /orders/{id}` without creating `/orderStatus/{id}` -> DENIED (`existsAfter`).
7. **Invalid UTR Format**: `POST /orders/{id}` with `{ utr: "12345" }` -> DENIED.
8. **ID Poisoning**: `POST /orders/bad..id..with..1500chars` -> DENIED (`isValidId`).
9. **Public Read of Customer PII**: `GET /orders/{id}` or `LIST /orders` by non-admin -> DENIED.
10. **Public Scrape of Order Statuses**: `LIST /orderStatus` by non-admin -> DENIED.
11. **Public Read of Unused Codes / APK URL**: `LIST /codes` or `GET /config/settings` by non-admin -> DENIED.
12. **Unverified Email Spoof**: Signed-in user with `email: "adarshgupta15279@gmail.com"` and `email_verified: false` -> DENIED.
