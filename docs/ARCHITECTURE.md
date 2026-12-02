# CollabDocs Architecture Note

## 1. Architectural Priorities

Within a 4–6 hour product scope, I prioritized depth and reliability in the areas that matter most for a collaborative document editor:

1. **Conflict-Free Real-Time Collaboration:** Sub-10ms character-level synchronization across concurrent clients without overwrite races.
2. **Lossless Persistence:** Rich-text structure and document state survive full browser refreshes and server restarts.
3. **Strict Access Control Across Every Transport:** Ownership and sharing permissions are enforced consistently on both REST endpoints and WebSocket connections.
4. **Simple, Free-Tier-Compatible Deployment:** Zero external message brokers or paid services required to run locally or deploy publicly.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    ClientA["Browser A (React + Tiptap + Yjs)"]
    ClientB["Browser B (React + Tiptap + Yjs)"]
    Proxy["Nginx / Vercel Static Host"]
    Fastify["Fastify REST API (/api/*)"]
    Hocuspocus["Hocuspocus WS Server (/ws)"]
    PG[("PostgreSQL 16 (Drizzle ORM)")]

    ClientA -->|"HTTPS REST (X-User-Id)"| Proxy
    ClientB -->|"HTTPS REST (X-User-Id)"| Proxy
    Proxy --> Fastify
    ClientA <-->|"WSS Yjs Binary + Awareness (token)"| Hocuspocus
    ClientB <-->|"WSS Yjs Binary + Awareness (token)"| Hocuspocus
    Fastify <-->|"Users, Metadata, Shares, Import"| PG
    Hocuspocus <-->|"Debounced ydoc_state (bytea)"| PG
```

- **Coexisting HTTP & WebSocket Server:** Fastify (`/api/health`, `/api/users`, `/api/documents/*`) and `@hocuspocus/server` (`/ws`) run inside the same Node.js process on port `8000`, simplifying Docker and Render deployment.
- **Data Model:** See [domain-model.md](domain-model.md) for the full entity-relationship diagram (`users`, `documents`, `document_shares`) and permission invariants.

---

## 3. Key Technical Decisions & Tradeoffs

### 3.1 Yjs CRDT (`@hocuspocus/server`) vs. REST `PATCH` Polling
- **Choice:** Maintain active `Y.Doc` rooms in memory inside Hocuspocus, broadcast binary CRDT updates over WebSockets, and persist `ydoc_state` (`bytea`) to PostgreSQL on a `600 ms` debounce (`3000 ms` max debounce) plus an explicit `"flush"` stateless message on **Save** (`Cmd/Ctrl+S`).
- **Why:** Full-HTML `PATCH` requests overwrite concurrent edits and lag under simultaneous typing. CRDTs merge edits deterministically and keep PostgreSQL write amplification low.
- **Tradeoff:** Room state lives in a single Node.js process; horizontal multi-instance scaling would require a Redis pub/sub adapter.

### 3.2 Full-Stack TypeScript vs. Python/FastAPI
- **Choice:** Standardized backend and frontend on TypeScript (`Fastify` + `Drizzle` + `Tiptap` + `Yjs`).
- **Why:** File import (`.txt`, `.md`, `.docx`) converts HTML into an initial `Y.Doc` binary on the server using `@tiptap/html/server` and `@hocuspocus/transformer` so new documents load immediately in collaborative sessions without client-side seeding races. Sharing the Tiptap schema ecosystem in Node.js guarantees zero formatting drift between imported documents and browser edits.

### 3.3 Lightweight List Queries vs. Payload Fetching
- **Choice:** `GET /api/documents` queries metadata (`id`, `title`, `owner`, `accessRole`, `timestamps`) partitioned into `{ owned, shared }`, excluding `ydoc_state` and `content_html`.
- **Why:** Keeps dashboard loads fast regardless of document size.

### 3.4 Demo Authentication vs. Full Login Flow
- **Choice:** Seed three deterministic demo users (`Alice Chen`, `Bob Lin`, `Carol Wang`) and provide a persistent **User Switcher** sending `X-User-Id` on REST calls and `token` on WebSocket connections (`onAuthenticate`).
- **Why:** Reviewers can immediately evaluate `Owned by me` vs. `Shared with me`, multi-user cursor presence, `403` access denial, and live revocation without creating accounts or managing passwords. The relational schema (`users`, `owner_id`, `document_shares`) is ready for drop-in JWT or OAuth middleware without structural changes.

### 3.5 File Upload Security & Proxy Alignment
- **Choice:** Strict server-side extension allowlist (`.txt`, `.md`, `.docx`), `2 MB` cap (`413`), UTF-8 / null-byte checks, HTML tag sanitization (`sanitize-html`), and aligned Nginx `client_max_body_size 3m` in Docker Compose so valid 1–2 MB multipart uploads reach Fastify rather than failing at the proxy.

### 3.6 Intentional Scope Cuts
To protect core reliability inside the timebox, I intentionally deferred:
- **Commenting / suggestion mode** and **document version history** (require dedicated CRDT anchoring/snapshot schemas).
- **Read-only (`viewer`) sharing roles** (all shared collaborators currently receive `editor` access, including renaming, while deletion and share management remain strictly owner-only).
- **Redis-backed multi-node WebSocket scaling** and **real-time DB-backed automated E2E browser tests** (automated tests currently validate Fastify HTTP routes, file parsing, and access control against an in-memory service double).

Instead, I added a low-risk **Markdown (`.md`) & Print-to-PDF Export** feature in the editor toolbar, completing a clean round-trip workflow alongside `.md` import.
