# AeroDesk Pro Firestore Security Spec

## Data Invariants
1. **Default Deny**: All paths are denied unless explicitly matched under `/users/{userId}` or `/users/{userId}/devices/{deviceId}`.
2. **Verified Owner Only**: All reads and writes require `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
3. **PII Isolation**: User email lives strictly in `/users/{userId}` and is never readable or listable by any other user.
4. **Master Gate**: Accessing `/users/{userId}/devices/{deviceId}` requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid`.
5. **Strict Schema & Immutability**: Both `create` and `update` validate exact keys, types, size limits, regex patterns, and server `request.time` timestamps. `uid`, `ownerId`, `deviceId`, `email`, and `createdAt` are immutable after creation.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/user_a` -> `PERMISSION_DENIED`.
2. Unverified email user (`email_verified: false`) create on `/users/user_a` -> `PERMISSION_DENIED`.
3. Cross-user read of `/users/user_b` by `user_a` -> `PERMISSION_DENIED` (PII isolation).
4. Blanket list query on `/users` collection -> `PERMISSION_DENIED`.
5. Spoofed `uid` on create (`/users/user_a` with `uid: "user_b"`) -> `PERMISSION_DENIED`.
6. Ghost/shadow field on create (`/users/user_a` with `isAdmin: true`) -> `PERMISSION_DENIED`.
7. Client-forged `createdAt` timestamp on create -> `PERMISSION_DENIED`.
8. Oversized `displayName` (>64 chars) or invalid `defaultDeviceId` (lowercase/symbols) -> `PERMISSION_DENIED`.
9. Cross-user `list` on `/users/user_b/devices` by `user_a` -> `PERMISSION_DENIED`.
10. Orphaned device create under `/users/user_a/devices/PC-12345` when parent `/users/user_a` does not exist -> `PERMISSION_DENIED`.
11. Poisoned document ID on `/users/user_a/devices/bad$id!payload` -> `PERMISSION_DENIED`.
12. Value poisoning / immutable mutation on device update (changing `ownerId` or setting `name` to a number/500-char string) -> `PERMISSION_DENIED`.
