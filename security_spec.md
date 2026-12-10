# FINDORA Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII & Secret Isolation**: Reporter contact details (`reporterName`, `contactInfo`) and private verification secrets (`hiddenDetails`) live exclusively under `/items/{itemId}/private/{docId}` and are never stored on public `/items/{itemId}` documents.
2. **Identity Integrity**: Every created `ItemReport`, `ItemPrivateData`, and `NotificationItem` must bind `ownerId` or `userId` to `request.auth.uid`, and `ownerId`/`userId` are immutable after creation.
3. **Referential & Master Gate Integrity**: `/items/{itemId}/private/{docId}` requires the parent `/items/{itemId}` document to exist and belong to `request.auth.uid`.
4. **Match Referential Integrity**: Every `/matches/{matchId}` creation requires both referenced `/items/{lostItemId}` and `/items/{foundItemId}` documents to exist, and `lostOwnerId` / `foundOwnerId` must match the respective item owners.
5. **Terminal State Locking**: Once a match reaches `recoveryStatus == 'successfully_returned'` (or an item reaches `status == 'recovered'`), non-admin writes are permanently rejected.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` is immutable on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Item Create**: Creating `/items/item1` with an extra undocumented key `{ isVerified: true }` -> rejected by `keys().hasOnly(...)`.
2. **Owner Spoofing on Item Create**: Creating `/items/item1` with `ownerId: "victim-uid"` -> rejected by `ownerId == request.auth.uid`.
3. **Unverified Email Write**: Signed-in user with `email_verified: false` attempting `create` on `/items/item1` -> rejected by `isVerified()`.
4. **Path ID Poisoning**: Creating `/items/bad$id..withSpaces` or 1.5KB ID -> rejected by `isValidId(itemId)`.
5. **Client Timestamp Forgery**: Creating `/items/item1` with a backdated `createdAt` not equal to `request.time` -> rejected.
6. **PII Read by Non-Owner**: Authenticated user `uid_B` calling `get` on `/items/item1/private/contact` owned by `uid_A` -> rejected by parent `get()` Master Gate.
7. **PII Subcollection List Scraping**: Any user calling `list` on `/items/item1/private` -> rejected (`allow list: if false;`).
8. **Orphaned Private Document**: Creating `/items/nonexistent/private/contact` -> rejected by parent `exists()`/`get()`.
9. **Closed Item Scraping via List**: Calling `list` on `/items` without scoping to `ownerId == request.auth.uid` or open/matched public items -> rejected when `status == 'recovered'` for non-owners.
10. **Match Terminal State Tampering**: Attempting to update `/matches/m1` after `recoveryStatus == 'successfully_returned'` -> rejected by terminal state lock.
11. **Match Status Shortcutting / Illegal Field Mutation**: Non-admin attempting to mutate `lostItemId` or `confidenceScore` on update -> rejected by `affectedKeys().hasOnly(...)`.
12. **Admin Email Spoofing**: User with `email: "dadisujanteja@gmail.com"` and `email_verified: false` attempting admin override -> rejected by `email_verified == true`.
