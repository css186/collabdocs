# CollabDocs — Submission Summary

## 1. Included Materials

| Deliverable | Location | Description |
| :--- | :--- | :--- |
| **Source Code** | `backend/`, `frontend/`, `docker-compose.yml` | Full-stack TypeScript application (Fastify + Hocuspocus + Drizzle/PostgreSQL + React/Tiptap) |
| **Setup & Run Guide** | [README.md](README.md) | Local Docker & Node.js setup, single test command, upload limits, and demo accounts |
| **Architecture Note** | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technical priorities, CRDT/WebSocket rationale, tradeoffs, and scope decisions |
| **Domain Model** | [docs/domain-model.md](docs/domain-model.md) | Entity-relationship diagram (`users`, `documents`, `document_shares`) and access invariants |
| **AI Workflow Note** | [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) | AI tools used, interactive approval workflow, rejected/modified outputs, and QA strategy |
| **Execution Plans** | [docs/plans/](docs/plans/) | Numbered feature plans (`01` through `06`) |
| **Walkthrough Video** | [VIDEO_URL.txt](VIDEO_URL.txt) | Loom walkthrough video link (`https://www.loom.com/share/3b7f985a321e483f9ce364a15e5e341c`) |
| **Live Deployment** | [https://collabdocs-ashy.vercel.app](https://collabdocs-ashy.vercel.app) | Public Vercel frontend + Render/Neon backend |

---

## 2. Live Links & Test Accounts

- **Live Product URL:** https://collabdocs-ashy.vercel.app
- **Backend Health Endpoint:** https://collabdocs-backend-vbk4.onrender.com/api/health
- **Walkthrough Video URL:** https://www.loom.com/share/3b7f985a321e483f9ce364a15e5e341c (also saved in `VIDEO_URL.txt`)

### Seeded Demo Accounts (No Password Required)

Use the **User Switcher** dropdown in the top navigation bar (persisted per window/tab in `localStorage`) to evaluate multi-user sharing and access control:

| User | Email | Role / Purpose |
| :--- | :--- | :--- |
| **Alice Chen** | `alice@collabdocs.demo` | Default user |
| **Bob Lin** | `bob@collabdocs.demo` | Collaborator test account |
| **Carol Wang** | `carol@collabdocs.demo` | Access-denial (`403`) test account |

> **Note for Free-Tier Hosting:** If the backend is hosted on Render's free tier, the first request after ~15 minutes of inactivity may take 30–50 seconds while the container wakes up. The frontend displays a wake-up notice and automatically retries until the server responds.

---

## 3. Product Status & Intentional Tradeoffs

### What Is Working
- **Document Lifecycle & Rich-Text Editing:** Create, inline rename (with empty-title validation), format (`Normal`, `H1`–`H3`, `Bold`, `Italic`, `Underline`, `Bulleted List`, `Numbered List`), save/flush (`Cmd/Ctrl+S` or **Save**), and reopen with full PostgreSQL + Yjs persistence across refreshes.
- **Real-Time Multi-User Collaboration:** Live Yjs CRDT synchronization over WebSockets with colored collaborator cursors, author labels, and connection/sync indicators.
- **File Upload Integration:** Upload `.txt`, `.md`, or `.docx` files (up to `2 MB`) into sanitized, editable collaborative documents with explicit UI limits and `400`/`413` error handling.
- **Sharing & Access Control:** Separate **Owned by me** and **Shared with me** lists; owner-only deletion and sharing (`POST/DELETE /shares`); shared collaborators can view, co-edit, and rename; uninvited users receive `403 Forbidden` across REST and WebSocket `onAuthenticate`; revoked users are disconnected immediately.
- **Document Export (Stretch):** Export to Markdown (`.md`) and clean print-to-PDF.
- **Cold-Start Recovery UX:** Bounded automatic retry loop with clear user notice when the free-tier backend wakes from sleep.
- **Automated Tests:** Single-command Vitest suite (`cd backend && npm test`) covering document CRUD, file parsing/limits, and multi-user access control.

### What Is Partial or Intentionally Scoped
- **Authentication:** Uses seeded demo users + `X-User-Id` header / WS `token` rather than password login, OAuth, or signed JWT cookies so reviewers can test sharing frictionlessly.
- **Sharing Roles:** Single collaborator role (`editor`, including rename); no read-only `viewer` role or public share links.
- **Horizontal Scaling:** Hocuspocus rooms are stored in single-instance Node.js memory without a Redis pub/sub adapter.
- **Test Coverage Scope:** Backend tests run against an in-memory `DocumentService` test double for fast, zero-dependency execution (`npm test`); live PostgreSQL persistence and browser interactions are verified via Docker Compose and live deployment end-to-end checks.

### What I Would Build Next (With Another 2–4 Hours)
1. **Document Version History:** Periodic named snapshots of `ydoc_state` with visual diff and one-click restore.
2. **Real Authentication & Granular Roles:** JWT session cookies, registration/login, and `viewer` vs. `editor` sharing permissions.
3. **Commenting & Suggestion Mode:** Yjs-anchored inline comment threads on text selections.
4. **Redis Hocuspocus Adapter & Playwright E2E Suite:** Multi-instance WebSocket scaling plus automated two-browser collaboration tests against PostgreSQL.
