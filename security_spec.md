# dcustranger Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **PII Isolation**: Private account records (`/users/{uid}` containing `email`, `birthYear`, `preferences`) are readable and writable ONLY by the account owner (`request.auth.uid == uid`) or a verified administrator. Public profile links (`/profiles/{uid}`) NEVER contain email addresses or private settings.
2. **No Self-Assigned Roles**: A user creating `/users/{uid}` must have `role == 'member'` and `accountStatus == 'active'`. Only verified administrators can modify `role`, `accountStatus`, or `/admins/{uid}`.
3. **Profile Privacy Enforcement**: Private profiles (`isPublic == false`) cannot be fetched or listed by other users.
4. **Authenticated Writer Mandate**: All authenticated mutations require `request.auth != null`, and email-string bootstrap admin matching strictly requires `request.auth.token.email_verified == true`.
5. **Suspended Account Lockout**: Suspended users cannot post messages, join rooms, or alter moderation records.
6. **Message & Membership Integrity**: A message in `/chatRooms/{roomId}/messages/{messageId}` must have `senderId == request.auth.uid`, match the parent `roomId`, and the sender must be an active member of `/chatRooms/{roomId}/members/{uid}`.
7. **Private Reports**: Reports in `/reports/{reportId}` can be created by signed-in users (or hidden guests) with `status == 'pending'` and `reporterId == request.auth.uid`, and can only be read by the original reporter or a verified administrator/moderator.
8. **Block Isolation**: Block records in `/blocks/{blockId}` can only be read, created, or deleted by `blockerId == request.auth.uid` (or admin).
9. **Immutable Timestamps & Keys**: `createdAt` must equal `request.time` on creation and never change on update. Every write checks `keys().hasAll(...)` and `keys().hasOnly(...)` or `affectedKeys().hasOnly(...)` to block shadow fields.
10. **Room Bookmark Isolation**: Bookmarks in `/users/{uid}/bookmarks/{roomId}` can only be read, created, or deleted by the authenticated owner (`request.auth.uid == uid`), must reference an existing `/chatRooms/{roomId}`, and are immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Privilege Escalation on Signup**: `POST /users/{uid}` with `{ role: "admin", accountStatus: "active", ... }` -> Denied.
2. **Shadow Field Injection on Profile**: `PATCH /profiles/{uid}` adding `{ isVerifiedBadge: true }` -> Denied.
3. **Cross-User Account Hijack**: User A updates `/users/{userB}` -> Denied.
4. **Unverified Email Spoof Admin**: User with `email: "sohel901190@gmail.com"` and `email_verified: false` reads `/reports` -> Denied.
5. **PII Blanket Read**: Signed-in non-admin User A calls `get` or `list` on `/users` -> Denied.
6. **Private Profile Scraping**: Signed-in User A calls `get` or `list` on `/profiles/{userB}` where `isPublic == false` -> Denied.
7. **Message Impersonation**: User A creates `/chatRooms/dhaka/messages/m1` with `senderId: userB` -> Denied.
8. **Non-Member Room Posting**: User A posts to `/chatRooms/dhaka/messages/m1` without a `/chatRooms/dhaka/members/{userA}` doc -> Denied.
9. **Suspended User Chat Bypass**: Suspended User A attempts to create a message in `/chatRooms/dhaka/messages/m1` -> Denied.
10. **Report Tampering**: Regular User A attempts to update `/reports/{reportId}` to `status: "dismissed"` -> Denied.
11. **Admin Settings Takeover**: Regular User A writes to `/siteSettings/global` or `/announcements/a1` -> Denied.
12. **Resource Exhaustion ID Poisoning**: User creates document with 500-char ID or 100KB `displayName` -> Denied.
13. **Cross-User / Orphan Bookmark Injection**: User A creates `/users/{userB}/bookmarks/{roomId}` or bookmarks a nonexistent `roomId` -> Denied.
