# Security Specification — House of Vuyo April (HVA) Ledger & Stock System

## 1. Data Invariants
1. **Identity Isolation**: A `UserProfile` (`/users/{userId}`) can only be read or modified by the authenticated verified user whose `request.auth.uid == userId`.
2. **Workspace Ownership & Membership**: Only the workspace `ownerUid` or an explicitly invited/verified `WorkspaceMember` whose UID is in `authorizedUids` can access workspace records.
3. **No Orphaned Sub-records**: No `SaleOrder`, `InventoryItem`, `ExpenseEntry`, `ServiceCatalogItem`, or `WorkspaceMember` can be created unless the parent `/workspaces/{workspaceId}` exists and the caller is authorized on that workspace.
4. **Immutable Ownership**: `ownerUid` and `createdAt` can never be changed after creation.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal server `request.time`.
6. **Terminal Invite Locking**: Once a `WorkspaceInvite` reaches `status == 'accepted'`, no further mutations are permitted on it.
7. **Zero Client Query Trust**: Every `allow list` rule evaluates `resource.data` directly (`resource.data.ownerUid == request.auth.uid || request.auth.uid in resource.data.authorizedUids` or `resource.data.invitedEmail == request.auth.token.email`) without `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/workspaces/ws1/sales/s1` with `request.auth == null` -> MUST return `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Create `/workspaces/ws1/sales/s1` with `email_verified: false` -> MUST return `PERMISSION_DENIED`.
3. **Cross-Tenant Read**: Read `/workspaces/ws1/sales/s1` as a user whose UID is not `ownerUid` and not in `authorizedUids` -> MUST return `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Create `SaleOrder` containing extra field `isAdminApproved: true` -> MUST return `PERMISSION_DENIED` (`hasOnly` rejection).
5. **Identity Spoofing on Create**: Create `Workspace` with `ownerUid: "victim_uid"` while authenticated as `"attacker_uid"` -> MUST return `PERMISSION_DENIED`.
6. **Immortal Field Tampering**: Update `SaleOrder` changing `ownerUid` or `createdAt` -> MUST return `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Create `ExpenseEntry` with client-supplied timestamp instead of `request.time` -> MUST return `PERMISSION_DENIED`.
8. **ID Poisoning / Denial of Wallet**: Create `SaleOrder` with 500-char document ID or invalid characters (`$foo/bar`) -> MUST return `PERMISSION_DENIED`.
9. **Negative Financial Value**: Create `SaleOrder` with `price: -500` or `InventoryItem` with `quantity: -10` -> MUST return `PERMISSION_DENIED`.
10. **Unbounded Array Attack**: Create `SaleOrder` with `authorizedUids` length > 10 or `serviceTags` length > 8 -> MUST return `PERMISSION_DENIED`.
11. **Accepted Invite Replay**: Update a `WorkspaceInvite` whose existing `status` is `'accepted'` -> MUST return `PERMISSION_DENIED`.
12. **Blanket List Scraping**: Run `list` query on `/workspaces/ws1/sales` without matching `authorizedUids` -> MUST return `PERMISSION_DENIED`.
