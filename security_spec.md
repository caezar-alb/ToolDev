# Security Specification - TemperDevWorks Authentication & User Storage

## 1. Data Invariants
1. A user document at `/users/{userId}` can only be accessed or modified by the authenticated user whose `request.auth.uid == userId`.
2. Unauthenticated reads or writes are strictly rejected by the default-deny rule.
3. The `uid` in the document payload must always match `request.auth.uid` to prevent identity spoofing.
4. User profiles cannot be deleted from the client SDK.
5. All document IDs must conform to `isValidId` (`^[a-zA-Z0-9_\-]+$`) and cannot exceed 128 characters.

## 2. The Dirty Dozen Attack Payloads
1. **Unauthenticated Read**: Attempting to read `/users/user_abc` without auth token -> REJECTED.
2. **Unauthenticated Write**: Attempting to create `/users/user_abc` without auth token -> REJECTED.
3. **Cross-User Read**: User `alice` attempting to read `/users/bob` -> REJECTED.
4. **Cross-User Write**: User `alice` attempting to overwrite `/users/bob` -> REJECTED.
5. **ID Spoofing on Create**: User `alice` setting `uid: "bob"` inside document body -> REJECTED.
6. **UID Tampering on Update**: User `alice` attempting to change `uid` to `bob` -> REJECTED.
7. **Path Poisoning with Junk Characters**: Creating `/users/user@@@###$$$` -> REJECTED.
8. **Denial of Wallet Payload**: Sending a 10MB payload with oversized strings -> REJECTED by `size() <= 256` rules.
9. **Missing Required Fields**: Attempting to write a user document without `email` or `uid` -> REJECTED.
10. **Client-side Delete Attempt**: User attempting to delete their own `/users/{userId}` document -> REJECTED.
11. **Random Collection Pollution**: Attempting to write to `/orders` or `/admin` or `/config` -> REJECTED by default deny.
12. **Ghost Field Injection**: Adding arbitrary admin elevation keys like `isAdmin: true` -> REJECTED by strict key checks.
