# CityPulse Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User documents in `/users/{userId}` contain `email` and personal preferences; only the owning user (`request.auth.uid == userId`) or an administrator may read or list them.
2. **No Self-Assigned Admin/Organizer Escalation**: Non-admin users creating a `/users/{userId}` profile MUST have `role == 'citizen'`, and cannot change their `role` field during profile updates. Only an administrator may promote users to `organizer` or `admin` or write to `/admins/{userId}`.
3. **Report Ownership & Workflow Integrity**: Citizens may only create `/reports/{reportId}` with `userId == request.auth.uid`, `status == 'Reported'`, `verified == false`, and `isPublic == true`. Only admins can verify, reject, assign, or change workflow status (`Reported` -> `Assigned` -> `In Progress` -> `Resolved` / `Rejected`).
4. **Terminal State Protection**: Once a report reaches `Resolved` or `Rejected`, non-admin edits are blocked; only admins can make corrective updates.
5. **Event Ownership**: Only users whose `/users/{uid}.role == 'organizer'` or admins may create `/events/{eventId}` with `organizerId == request.auth.uid`. Organizers can only edit/delete their own events.
6. **User-Scoped Notifications**: Notifications in `/notifications/{notificationId}` are strictly readable and updatable (`status: 'unread' -> 'read'`) only by `resource.data.userId == request.auth.uid` or admins.
7. **Immutable Audit Fields & Server Timestamps**: `createdAt`, `userId`, `reportId`, `organizerId`, `createdBy` cannot be altered after creation. `createdAt == request.time` on create and `updatedAt == request.time` on update.
8. **Strict Document Size & ID Guards**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string enforces explicit `.size()` bounds, and every write verifies exact keys via `hasAll` + `hasOnly`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Profile Escalation**: Citizen creates `/users/uid1` with `{ role: 'admin' }`.
2. **Role Tampering on Update**: Citizen updates `/users/uid1` changing `role: 'citizen'` -> `role: 'organizer'`.
3. **PII Scraping**: Signed-in citizen `uid2` attempts `get(/users/uid1)` or `list(/users)`.
4. **Unverified Email Spoof**: User with `email: 'mnimiss08@gmail.com'` and `email_verified: false` attempts admin write.
5. **Report Status Forgery on Create**: Citizen creates `/reports/CP9999` with `status: 'Resolved'`, `verified: true`.
6. **Report Shadow Field Injection**: Citizen creates `/reports/CP9999` with extra ghost field `priorityOverride: 999`.
7. **Report Ownership Spoofing**: Citizen `uid1` creates `/reports/CP9999` with `userId: 'uid2'`.
8. **Citizen Closing Own Report**: Citizen `uid1` updates `/reports/CP9999` status from `'Reported'` to `'Resolved'`.
9. **Unauthorized Event Creation**: Standard citizen (non-organizer, non-admin) attempts to create `/events/ev1`.
10. **Cross-Organizer Event Hijack**: Organizer `org1` updates `/events/ev2` owned by `org2`.
11. **Notification Tampering**: Citizen `uid1` reads or marks as read `/notifications/n2` belonging to `uid2`.
12. **ID Poisoning / Payload Exhaustion**: Attacker creates `/reports/<2000-char-id>` or submits a 50KB `description` string.
