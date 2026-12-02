# CollabDocs

A lightweight, real-time collaborative document editor. Built with **React**, **TypeScript**, **Tiptap**, **Yjs / Hocuspocus**, **Fastify**, **Drizzle ORM**, and **PostgreSQL**.

- **Live App:** https://collabdocs-ashy.vercel.app
- **Backend Health Check:** https://collabdocs-backend-vbk4.onrender.com/api/health
- **Walkthrough Video:** https://www.loom.com/share/3b7f985a321e483f9ce364a15e5e341c

---

## Features

- **Document Lifecycle & Rich-Text Editing:**
  - Create blank documents, rename inline with empty-title validation, save/flush (`Cmd/Ctrl+S` or **Save**), and reopen with full persistence across browser refreshes.
  - Formatting toolbar: **Normal / H1–H3**, **Bold**, **Italic**, **Underline**, **Bulleted Lists**, and **Numbered Lists**.
- **Real-Time Multi-User Collaboration:**
  - Supports simultaneous editing over WebSockets using Yjs CRDTs and Hocuspocus, showing live collaborator cursors with name labels and real-time sync status (`Connecting...`, `Syncing...`, `Saved`, `Reconnecting...`).
- **File Import (`.txt`, `.md`, `.docx`):**
  - Convert uploaded files into sanitized, editable collaborative documents stored in both Yjs binary state (`ydoc_state`) and HTML (`content_html`).
  - **Supported Formats & Limits:** `.txt` (UTF-8), `.md` (Markdown), and `.docx` (Word), up to **2 MB** (`2,097,152` bytes) per upload (1 file per request). Unsupported types, empty files, non-UTF-8/binary text files, corrupted `.docx` files, and oversized payloads (> 2 MB) are rejected with clear error messages (`400` / `413`).
- **Ownership, Sharing & Access Control:**
  - Dashboard clearly separates **Owned by me** and **Shared with me** documents.
  - Owners can share documents by email (or quick-pick teammates) and revoke access at any time.
  - Shared collaborators can view, co-edit in real time, and rename shared documents; deleting documents and managing sharing remain restricted to the owner.
  - Access permissions are enforced on both REST API endpoints (`401` / `403`) and WebSocket handshakes (`onAuthenticate`), and active WebSocket sessions are closed immediately if access is revoked.
- **Document Export (Optional Stretch):**
  - Export any document to **Markdown (`.md`)** or **PDF** (clean print layout without chrome or remote cursors).

---

## Seeded Demo Accounts

To make multi-user sharing and real-time collaboration effortless to evaluate without a signup flow, the backend automatically seeds three demo users on startup and exposes a **User Switcher** in the top navigation bar (persisted in `localStorage` per browser window/incognito session):

| Name | Email | Default Role |
| :--- | :--- | :--- |
| **Alice Chen** | `alice@collabdocs.demo` | Default active user |
| **Bob Lin** | `bob@collabdocs.demo` | Demo collaborator |
| **Carol Wang** | `carol@collabdocs.demo` | Demo collaborator |

**Quick Multi-User Test:**
1. As **Alice Chen**, create or import a document and click **Share** to invite `bob@collabdocs.demo`.
2. Open a second browser tab or incognito window, switch to **Bob Lin**, and open the document under **Shared with me** to co-edit in real time.
3. Switch to **Carol Wang** and open the same document URL to verify `403 Access Denied` enforcement.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Tiptap (`StarterKit`, `Underline`, `Collaboration`, `CollaborationCursor`), `@hocuspocus/provider`, `lucide-react`
- **Backend:** Node.js 22+, TypeScript, Fastify 5, `@hocuspocus/server`, `yjs`, Drizzle ORM, Zod, `@fastify/multipart`, `marked`, `mammoth`, `sanitize-html`, `@tiptap/html`
- **Database:** PostgreSQL 16 (with programmatic Drizzle migrations on startup)
- **Testing & Quality:** Vitest, ESLint, TypeScript (`tsc`)

---

## Local Setup & Run Instructions

### Option 1: Docker Compose (Recommended)

Requires **Docker** and **Docker Compose**. No manual `.env` file is required for local defaults.

```bash
docker compose up --build -d
```

- **Web App:** http://localhost:3000
- **Backend Health Check:** http://localhost:8000/api/health

Stop containers (preserving database data):
```bash
docker compose down
```

Stop containers and reset the database volume:
```bash
docker compose down -v
```

### Option 2: Local Node.js Development

Requires **Node.js 22+**, **npm**, and a running **PostgreSQL 16** instance.

1. Start PostgreSQL (for example, using the Compose `db` service):
   ```bash
   docker compose up -d db
   ```
2. Install dependencies and start the backend (migrations and demo user seeding run automatically on startup):
   ```bash
   cd backend
   npm install
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/collab_docs npm run dev
   ```
3. In a second terminal, install dependencies and start the frontend dev server (proxies `/api` and `/ws` to `localhost:8000`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. Open **http://localhost:5173** in your browser.

---

## Automated Tests & Verification

Run all backend automated tests with a single command:

```bash
cd backend && npm test
```

Full typecheck, lint, test, and build verification across backend and frontend:

```bash
cd backend && npm run typecheck && npm run lint && npm test && npm run build && cd ../frontend && npm run build
```

---

## Environment Variables

See `.env.example` for all configuration options:

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`) | `production` |
| `PORT` | Backend HTTP + WebSocket port | `8000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@db:5432/collab_docs` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173,http://localhost:3000` |
| `VITE_API_BASE_URL` | Optional frontend API origin (blank for same-origin proxy) | `""` |
| `VITE_WS_URL` | Optional frontend WebSocket URL (blank for same-origin `/ws`) | `""` |

---

## Project Structure

```text
.
├── backend/
│   ├── drizzle/             # Drizzle SQL migrations & snapshots
│   ├── src/
│   │   ├── collab/          # Hocuspocus Yjs WebSocket server & auth
│   │   ├── db/              # Drizzle schema, connection pool, migrations & seed
│   │   ├── routes/          # Fastify REST endpoints (/api/health, /users, /documents)
│   │   ├── services/        # Document access control & file importer services
│   │   └── utils/           # Typed errors & standard API response envelope
│   └── tests/               # Vitest API, upload, and sharing/access tests
├── frontend/
│   ├── src/
│   │   ├── api/             # Typed REST client & active user storage
│   │   ├── components/      # EditorToolbar, UploadModal, ShareModal, UserSwitcher
│   │   ├── pages/           # DashboardPage & DocumentEditorPage
│   │   └── utils/           # Markdown & print-to-PDF exporters
│   ├── nginx.conf           # Production container reverse proxy (/api & /ws)
│   └── vercel.json          # SPA rewrite rules for Vercel
├── docs/
│   ├── ARCHITECTURE.md      # Architecture & tradeoff summary
│   ├── AI_WORKFLOW.md       # AI-native engineering workflow note
│   ├── domain-model.md      # Entity-relationship diagram & access invariants
│   └── plans/               # Step-by-step design & execution plans (01–06)
├── docker-compose.yml       # PostgreSQL + Backend + Nginx Frontend stack
├── SUBMISSION.md            # Final deliverables & evaluation summary
└── VIDEO_URL.txt            # Walkthrough video link
```

---

## Additional Documentation

- [Architecture Note](docs/ARCHITECTURE.md)
- [AI-Native Workflow Note](docs/AI_WORKFLOW.md)
- [Domain Model](docs/domain-model.md)
- [Submission Summary](SUBMISSION.md)
