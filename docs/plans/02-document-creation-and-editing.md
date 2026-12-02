# 02 — Document Creation & Rich-Text Editing Plan (FR-1)

## 1. Objective

Implement end-to-end document lifecycle management (Create, Rename, Edit, Save, and Reopen) and basic rich-text formatting (**Bold**, **Italic**, **Underline**, **Headings H1–H3 / Normal**, **Bulleted & Numbered Lists**), powered by a performance-first **Yjs CRDT + WebSocket** architecture.

---

## 2. Architecture & Design Decisions

1. **Dual-Layer Persistence (`ydoc_state` + `content_html`):**
   - Store the authoritative CRDT state in `ydoc_state` (`bytea`) for lossless real-time collaboration and reload fidelity, alongside a `content_html` (`text`) snapshot updated on debounced store events.
   - Maintain active `Y.Doc` rooms in memory inside `@hocuspocus/server` for sub-10ms keystroke broadcast, flushing updates to PostgreSQL asynchronously on a debounce interval and on disconnect.
2. **Lightweight List vs. Detail Queries:**
   - `GET /api/documents` selects metadata only (`id`, `title`, `created_at`, `updated_at`), excluding `ydoc_state` and `content_html` so dashboard queries remain fast regardless of document size.
3. **Coexisting HTTP & WebSocket Server:**
   - Run Fastify REST endpoints (`/api/health`, `/api/documents/*`) and Hocuspocus WebSocket sync (`/ws`) on the same Node.js server process and port (`8000`) for single-container Render deployment.
4. **Usable & Coherent Editing Flow:**
   - **Create:** Clicking **New Document** creates a blank `"Untitled Document"` via REST and navigates straight to the editor.
   - **Rename:** Inline title input in the editor header updates via `PATCH /api/documents/:id` with non-empty validation on both client and server.
   - **Edit & Save:** Tiptap (`StarterKit` + `Underline` + `Collaboration`) syncs edits automatically in real time via `HocuspocusProvider`, displays live connection/sync status (`Syncing...` / `Saved`), and provides an explicit **Save** trigger to confirm/flush changes before reopening.
   - **Typography Styling:** Define explicit `.tiptap` CSS rules for `h1`–`h3`, `ul`, and `ol` elements so Tailwind's CSS reset does not strip visual formatting.
5. **Incremental Schema Scope:**
   - Plan 02 introduces the `documents` table via Drizzle migration `0001`. User accounts and sharing tables (`users`, `document_shares`) will be added cleanly via subsequent migrations when implementing access control.

---

## 3. Execution Steps

### Step 1: Backend Core, Config & Health Check
1. Implement typed environment configuration (`PORT`, `DATABASE_URL`, `CORS_ORIGINS`) with validation via Zod.
2. Set up the PostgreSQL connection pool (`pg`) and Drizzle client, running programmatic migrations on startup.
3. Expose `GET /api/health` verifying database connectivity (`SELECT 1`).

### Step 2: Database Schema & Migration (`documents`)
1. Define the `documents` schema in Drizzle (`id`, `title`, `ydoc_state`, `content_html`, `created_at`, `updated_at` with an index on `updated_at`).
2. Generate the initial Drizzle migration under `backend/drizzle/`.

### Step 3: Document REST API & Hocuspocus WebSocket Server
1. Implement document service and Fastify routes under `/api/documents`:
   - `GET /api/documents` — list documents ordered by `updated_at` descending.
   - `POST /api/documents` — create a new blank document (`201`).
   - `GET /api/documents/:id` — fetch document metadata (`404` if missing).
   - `PATCH /api/documents/:id` — rename document with empty-title validation (`400`/`422`).
   - `DELETE /api/documents/:id` — delete document (`204`/`404`).
2. Configure `@hocuspocus/server` with debounced `onLoadDocument` and `onStoreDocument` hooks reading/writing `ydoc_state` (and `content_html`) in PostgreSQL, mounted onto Fastify at `/ws`.

### Step 4: Backend Automated Tests
1. Add Vitest integration tests covering `/api/health`, document creation, listing, renaming (including empty-title rejection), `404` handling, and persistence.
2. Verify with `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.

### Step 5: Frontend Dashboard & Collaborative Rich-Text Editor
1. Implement typed API client (`VITE_API_BASE_URL`) and WebSocket URL resolver (`VITE_WS_URL`).
2. Add lightweight client-side routing (`/` Dashboard and `/docs/:id` Editor) without heavy routing overhead.
3. Build the **Dashboard** page:
   - Header with **New Document** button.
   - Document list displaying title, updated timestamp, and actions to open or delete.
4. Build the **Editor** page:
   - Header with back navigation, inline editable title, sync/save status indicator, and explicit **Save** button.
   - Formatting toolbar: `Normal / H1 / H2 / H3` selector, **Bold**, **Italic**, **Underline**, **Bulleted List**, and **Numbered List** with active state highlights.
   - Tiptap editor bound to `Y.Doc` + `HocuspocusProvider` with clean paper-canvas styling and `.tiptap` typography CSS.

---

## 4. Verification

- `cd backend && npm run typecheck && npm run lint && npm test && npm run build` passes.
- `cd frontend && npm run build` succeeds.
- `docker compose up --build -d` runs migrations cleanly and passes `/api/health`.
- End-to-end manual check:
  - Create a document, rename it, apply Bold, Italic, Underline, Headings (H1–H3), Bulleted List, and Numbered List.
  - Refresh the browser and reopen from the dashboard; verify title and all formatting persist accurately.
  - Open the same document in two browser tabs simultaneously; verify real-time collaborative edits sync smoothly without overwriting each other.
