# Atlas Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All Firestore paths are denied by default unless explicitly permitted.
2. **Owner-Only PII Isolation**: `/users/{userId}` stores personal Google account email, display name, and permissions. Only the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may `get`, `create`, `update`, or `delete` their own document. No `list` query is allowed.
3. **Immutable Ownership & Timestamps**: `uid` and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Schema Enforcement**: Incoming documents must have exact required and allowlisted keys (`hasAll` + `hasOnly`), bounded string lengths, and a strictly typed 5-key `permissions` map (`apps`, `files`, `systemSettings`, `terminal`, `screenCapture`).
5. **No Client Privilege Escalation**: No `role` or `isAdmin` field is accepted on `/users/{userId}`.

## 2. The Dirty Dozen Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/alice`.
2. Authenticated user `bob` reading `/users/alice` (cross-user PII read).
3. Authenticated user `alice` executing a `list` query on `/users`.
4. User `alice` creating `/users/alice` with `email_verified == false`.
5. User `alice` creating `/users/alice` with spoofed `uid: "bob"`.
6. User `alice` creating `/users/alice` with shadow field `isAdmin: true`.
7. User `alice` creating `/users/alice` with client-forged `createdAt` timestamp != `request.time`.
8. User `alice` creating `/users/alice` with a 10KB `displayName`.
9. User `alice` creating `/users/alice` with an extra key in `permissions` (`root: true`).
10. User `alice` updating `/users/alice` to mutate `uid` or `createdAt`.
11. User `alice` updating `/users/alice` with `permissions.terminal = "yes"` (wrong type).
12. User `alice` writing to an invalid document ID containing invalid characters or length > 128.
