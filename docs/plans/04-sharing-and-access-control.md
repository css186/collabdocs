# 04 — Sharing & Access Control Plan (FR-3)

## 1. Objective

Introduce user ownership, document sharing, strict access control across both REST and WebSocket layers, clear UI distinction between **Owned by me** and **Shared with me** documents, and frictionless demo user switching with live collaboration cursors.

See [domain-model.md](../domain-model.md) for the entity-relationship diagram, schema definitions, and access-control invariants.

---

## 2. Design & Technical Choices

1. **Seeded Demo Users & Switcher:**
   - Seed three fixed demo accounts (`Alice Chen`, `Bob Lin`, `Carol Wang`) idempotently on startup so reviewers can immediately test multi-user sharing and real-time collaboration without signup friction.
   - Persist the active user ID in `localStorage` (defaulting to Alice), expose a top-bar **User Switcher**, send `X-User-Id` on REST requests, and pass the user ID as `token` to `HocuspocusProvider`.
2. **Database Schema & Migration (`0001`):**
   - Add `users` and `document_shares` tables plus `documents.owner_id` (foreign key to `users.id`, indexed, `NOT NULL`), as specified in [domain-model.md](../domain-model.md).
   - Seed demo users and backfill any existing `documents` rows to the default demo owner before enforcing `NOT NULL`.
3. **Authorization Policy (REST & WebSocket):**
   - **Owner (`owner_id`):** Full access—view, real-time edit, rename, delete, and manage sharing (`GET/POST/DELETE /api/documents/:id/shares`).
   - **Shared Collaborator (`document_shares`):** Allowed to view, real-time edit via Yjs WebSocket, and **rename** (`PATCH /api/documents/:id`). Forbidden (`403`) from deleting the document or managing shares.
   - **Non-Owner / Non-Collaborator:** Rejected with `403 Forbidden` on REST endpoints and denied during Hocuspocus `onAuthenticate` before any `Y.Doc` state is synced. Missing or unknown `X-User-Id` returns `401 Unauthorized`.
   - **Revocation:** Removing a share immediately prevents future access and closes active WebSocket connections for the revoked user on that document.
4. **Dashboard & Collaborative Editor UX:**
   - `GET /api/documents` returns `{ owned, shared }` with owner metadata so the Dashboard displays **Owned by me** and **Shared with me** cleanly.
   - Owner-only **Share** modal supports inviting by email or one-click selection of seeded teammates, plus revoking existing collaborators.
   - Enable `@tiptap/extension-collaboration-cursor` in the editor so concurrent users see each other's live cursor and name.

---

## 3. Execution Steps

### Step 1: Domain Model & Database Migration
1. Document the `users`, `documents`, and `document_shares` domain model in [domain-model.md](../domain-model.md).
2. Update `backend/src/db/schema.ts` with `users`, `documents.ownerId`, and `documentShares`.
3. Generate Drizzle SQL migration `0001` (including deterministic demo user seeding and `owner_id` backfill) and verify `runMigrations()` seeds demo users idempotently.

### Step 2: Backend Auth, User Listing & Access-Controlled Document Service
1. Add `UnauthorizedError` (`401`), `ForbiddenError` (`403`), and `ConflictError` (`409` if duplicate share, or idempotent return) in `backend/src/utils/errors.ts` and a request helper extracting/verifying `X-User-Id`.
2. Add `GET /api/users` to expose available demo users for the User Switcher and Share Picker.
3. Update `DocumentService` and `/api/documents` routes:
   - Scope `createDocument` and `createImportedDocument` to the authenticated `ownerId`.
   - Return `{ owned, shared }` from `GET /api/documents`.
   - Enforce read/edit/rename access (`owner` or `shared collaborator`) on `GET /api/documents/:id` and `PATCH /api/documents/:id` (shared collaborators are explicitly permitted to rename).
   - Enforce `owner`-only access on `DELETE /api/documents/:id` and `GET/POST/DELETE /api/documents/:id/shares` (`400` self-share, `404` unknown target email).

### Step 3: Hocuspocus WebSocket Authentication
1. Update `createHocuspocusServer()` in `backend/src/collab/hocuspocus.ts` with `onAuthenticate` verifying the connection `token` against `users` and checking document read/edit permission (`owner` or `document_shares`).
2. Disconnect revoked collaborators from active document rooms when a share is deleted.

### Step 4: Backend Automated Tests
1. Update `backend/tests/documents.test.ts` and `backend/tests/upload.test.ts` to pass `X-User-Id` and assert ownership assignment.
2. Add `backend/tests/sharing.test.ts` covering:
   - `401` on missing/unknown `X-User-Id`.
   - `GET /api/documents` separation of `owned` vs `shared`.
   - Owner sharing by email, self-share `400`, unknown-email `404`.
   - Shared collaborator allowed to read & rename (`PATCH`), forbidden (`403`) from deleting or managing shares.
   - Uninvited third user receiving `403` on read, rename, delete, and share endpoints.

### Step 5: Frontend User Switcher, Dashboard Sections, Share Modal & Cursors
1. Update `frontend/src/api/documents.ts` (and add `users` / `shares` types & endpoints) to attach `X-User-Id` and support `{ owned, shared }` plus share management.
2. Create an active-user context/store (`localStorage`) and top-bar **UserSwitcher** component.
3. Update `DashboardPage.tsx` with **Owned by me** and **Shared with me** sections, owner attribution badges on shared docs, and owner-only **Share** / **Delete** actions.
4. Build `ShareModal.tsx` for inviting collaborators (email input + quick-pick seeded users) and removing collaborators.
5. Update `DocumentEditorPage.tsx` to pass active user `token` to `HocuspocusProvider`, enable `CollaborationCursor`, show the **Share** button for owners, and handle account switches / `403` access denials cleanly.

---

## 4. Verification

- `cd backend && npm run typecheck && npm run lint && npm test && npm run build` passes.
- `cd frontend && npm run build` passes.
